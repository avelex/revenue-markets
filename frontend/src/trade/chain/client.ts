import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase58Decoder,
  getBase64EncodedWireTransaction,
  getBase64Encoder,
  getTransactionEncoder,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
  type Blockhash,
  type Instruction,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import { findAssociatedTokenPda, getTokenDecoder, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import type { Print } from "../../lib/data";
import {
  ppToUnits,
  sizeToUnits,
  unitsToPp,
  unitsToSize,
  unitsToUsdc,
  usdcToUnits,
  type CanonicalEvent,
  type ClientStatus,
  type DepthLevel,
  type DepthSnapshot,
  type MarketView,
  type OrderExecutionResult,
  type OrderQuoteResult,
  type OrderRequest,
  type ProgramErrorCode,
  type TradeActionResult,
  type TradeClient,
  type TradeFilledEvent,
  type TradeHistoryView,
  type TraderAccountView,
  type TraderSnapshot,
  type TransactionSender,
} from "../contract";
import { formatProgramError, type ErrorContext } from "../errors";
import { MARKET_CONFIGS, MIN_LOT } from "../markets";
import type { PoolTrade, SectorId, Side, UserFill } from "../types";
import { FAUCET_ERRORS, PERP_ERRORS } from "./errors";
import { getClaimInstructionAsync } from "./generated/testFaucet";
import { findConfigPda as findOraclePda, getOracleConfigDecoder, type OracleConfig } from "./generated/oraclePrint";
import {
  findMarketPda,
  findTraderPda,
  getCollateralChangedEventDecoder,
  getCollateralChangedEventDiscriminatorBytes,
  getDepositCollateralInstructionAsync,
  getDepthSnapshotDecoder,
  getGetDepthInstructionAsync,
  getMarketDecoder,
  getOrderQuoteDecoder,
  getPlaceOrderInstructionAsync,
  getQuoteOrderInstructionAsync,
  getTradeFilledEventDecoder,
  getTradeFilledEventDiscriminatorBytes,
  getTraderAccountDecoder,
  getWithdrawCollateralInstructionAsync,
  OrderSide,
  TradeAction,
  type Market,
  type OrderQuote,
  type TraderAccount,
} from "./generated/perpMarket";
import { toMarketView, toTraderAccountView, toTraderSnapshot } from "./snapshot";

export type ChainClientOptions = {
  rpc: Rpc<SolanaRpcApi>;
  print: Print;
  /** On-chain `market_id` of each sector market. */
  marketIds: Record<SectorId, number>;
  usdcMint: Address;
  /** Existing account that pays for view simulations; nothing is signed. */
  viewPayer: Address;
  refreshMs?: number;
  quoteDelayMs?: number;
  pollMs?: number;
  confirmTimeoutMs?: number;
};

type Snapshot = {
  oracle: OracleConfig;
  markets: Record<SectorId, Market>;
  traders: Partial<Record<SectorId, TraderAccount>>;
  usdc: bigint | null;
  now: number;
};

type SendOutcome = TradeActionResult & { logs?: readonly string[] };

const IDS = MARKET_CONFIGS.map(c => c.id);
// Simulations replace the blockhash; this only has to have the right shape.
const SIM_LIFETIME = { blockhash: "11111111111111111111111111111111" as Blockhash, lastValidBlockHeight: 0n };
const ACTIONS = { [TradeAction.Open]: "Open", [TradeAction.Increase]: "Increase", [TradeAction.Reduce]: "Reduce", [TradeAction.Close]: "Close" } as const;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const FEE_LAMPORTS = 5_000n; // one signature
const TOKEN_ACCOUNT_RENT_LAMPORTS = 2_039_280n; // rent exemption of a 165-byte token account
const hidden = () => typeof document !== "undefined" && document.visibilityState === "hidden";
const b64 = getBase64Encoder();

function fail(errorCode: ProgramErrorCode | null, error: string, signature?: string): SendOutcome {
  return { ok: false, errorCode, error, ...(signature ? { signature } : {}) };
}

function programFailure(code: number | null, ctx: ErrorContext = {}, signature?: string, errors = PERP_ERRORS): SendOutcome {
  const name = code === null ? undefined : errors.get(code);
  if (name) return fail(name, formatProgramError(name, ctx), signature);
  return fail(null, `The transaction failed${code === null ? "" : ` (error ${code})`}. Nothing changed.`, signature);
}

/** `{ InstructionError: [0, { Custom: 6004 }] }` -> 6004 */
function customCode(err: unknown): number | null {
  const ie = (err as { InstructionError?: [number, unknown] } | null)?.InstructionError?.[1];
  const custom = (ie as { Custom?: number | bigint } | undefined)?.Custom;
  return custom === undefined ? null : Number(custom);
}

/** Anchor events in the logs: `Program data: <base64>`. */
function events(logs: readonly string[]): Uint8Array[] {
  return logs
    .filter(l => l.startsWith("Program data: "))
    .map(l => new Uint8Array(b64.encode(l.slice("Program data: ".length))));
}

function startsWith(data: Uint8Array, prefix: ArrayLike<number>) {
  return prefix.length <= data.length && Array.from(prefix).every((b, i) => data[i] === b);
}

class SimulationError extends Error {
  constructor(readonly err: unknown) {
    super("simulation failed");
  }
}

/** `TradeClient` over the `oracle-print` and `perp-market` programs (design decisions 1, 3-7). */
export class ChainTradeClient implements TradeClient {
  private listeners = new Set<() => void>();
  private version = 0;
  private status: ClientStatus = { loading: true, stale: false, unreachable: false };
  private snap: Snapshot | null = null;
  private address: string | null = null;
  private sender: TransactionSender | undefined;
  private depthId: SectorId = "APPS";
  private depth: { id: SectorId; at: Snapshot; value: DepthSnapshot } | null = null;
  private quotes = new Map<string, OrderQuoteResult>();
  private wanted = new Map<string, { key: string; id: SectorId; params: OrderRequest }>();
  private inflight = new Set<string>();
  private quoteTimer: ReturnType<typeof setTimeout> | undefined;
  private loop: ReturnType<typeof setInterval> | undefined;
  private refreshing: Promise<void> | null = null;
  /** A trader change arrived while a refresh was settling: run one more. */
  private again = false;
  private writing = false;
  private fills: UserFill[] = [];
  private trades: Partial<Record<SectorId, PoolTrade[]>> = {};
  private marks: Partial<Record<SectorId, { day: string; mark: number }[]>> = {};
  private log: CanonicalEvent[] = [];
  private pdas: Promise<{ oracle: Address; markets: Record<SectorId, Address> }>;
  private o: Required<ChainClientOptions>;

  constructor(options: ChainClientOptions) {
    this.o = { refreshMs: 5000, quoteDelayMs: 250, pollMs: 1000, confirmTimeoutMs: 60_000, ...options };
    const ids = options.marketIds;
    this.pdas = (async () => {
      const [oracle] = await findOraclePda();
      const markets = {} as Record<SectorId, Address>;
      for (const id of IDS) [markets[id]] = await findMarketPda({ marketId: ids[id] });
      return { oracle, markets };
    })();
    this.pdas.catch(() => {});
  }

  // --- subscription and refresh loop -------------------------------------------------------

  private bump() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  private onVisible = () => {
    if (!hidden()) void this.refresh();
  };

  private start() {
    void this.refresh();
    this.loop = setInterval(() => {
      if (!hidden()) void this.refresh();
    }, this.o.refreshMs);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisible);
  }

  private stop() {
    clearInterval(this.loop);
    clearTimeout(this.quoteTimer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisible);
  }

  getVersion(): number {
    return this.version;
  }

  getStatus(): ClientStatus {
    return this.status;
  }

  /** One refresh: `getMultipleAccounts`, then `get_depth` of the active market. */
  refresh(): Promise<void> {
    this.refreshing ??= this.load().finally(() => {
      this.refreshing = null;
      if (this.again) {
        this.again = false;
        void this.refresh();
      }
    });
    return this.refreshing;
  }

  private async load() {
    try {
      // The trader can change while a load is in flight: load again until the result is for the current one.
      let address: string | null;
      let loaded: { snap: Snapshot; depthId: SectorId; depth: DepthSnapshot };
      do {
        address = this.address;
        loaded = await this.fetchSnapshot(address);
      } while (address !== this.address);
      const { snap, depthId, depth } = loaded;
      this.snap = snap;
      this.depth = { id: depthId, at: snap, value: depth };
      for (const id of IDS) {
        const view = this.marketView(id);
        if (view.markPrice !== null) {
          const list = (this.marks[id] ??= []);
          if (list.at(-1)?.mark !== view.markPrice) list.push({ day: view.dataDay, mark: view.markPrice });
        }
      }
      this.status = { loading: false, stale: false, unreachable: false };
      this.quotes.clear();
    } catch {
      this.status = this.snap
        ? { loading: false, stale: true, unreachable: false }
        : { loading: false, stale: false, unreachable: true };
    }
    this.bump();
  }

  private async fetchSnapshot(address: string | null) {
    const pdas = await this.pdas;
    const owner = address as Address | null;
    const traderKeys = owner
      ? await Promise.all(IDS.map(async id => (await findTraderPda({ market: pdas.markets[id], owner }))[0]))
      : [];
    const ata = owner ? (await findAssociatedTokenPda({ mint: this.o.usdcMint, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS }))[0] : null;
    const keys = [pdas.oracle, ...IDS.map(id => pdas.markets[id]), ...traderKeys, ...(ata ? [ata] : [])];
    const { value } = await this.o.rpc.getMultipleAccounts(keys, { encoding: "base64" }).send();
    const bytes = value.map(a => (a ? new Uint8Array(b64.encode(a.data[0])) : null));
    if (bytes.slice(0, 1 + IDS.length).some(b => b === null)) throw new Error("program accounts not found");
    const oracle = getOracleConfigDecoder().decode(bytes[0]!);
    const markets = {} as Record<SectorId, Market>;
    const traders: Partial<Record<SectorId, TraderAccount>> = {};
    IDS.forEach((id, i) => {
      markets[id] = getMarketDecoder().decode(bytes[1 + i]!);
      const t = owner ? bytes[1 + IDS.length + i] : null;
      if (t) traders[id] = getTraderAccountDecoder().decode(t);
    });
    const usdcBytes = ata ? bytes[1 + 2 * IDS.length] : null;
    const usdc = !owner ? null : usdcBytes ? getTokenDecoder().decode(usdcBytes).amount : 0n;
    const snap: Snapshot = { oracle, markets, traders, usdc, now: Math.floor(Date.now() / 1000) };
    const depthId = this.depthId;
    return { snap, depthId, depth: await this.fetchDepth(snap, depthId, pdas) };
  }

  private async simulate(ix: Instruction): Promise<Uint8Array> {
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      m => setTransactionMessageFeePayer(this.o.viewPayer, m),
      m => setTransactionMessageLifetimeUsingBlockhash(SIM_LIFETIME, m),
      m => appendTransactionMessageInstructions([ix], m)
    );
    const wire = getBase64EncodedWireTransaction(compileTransaction(message));
    const { value } = await this.o.rpc
      .simulateTransaction(wire, { encoding: "base64", sigVerify: false, replaceRecentBlockhash: true })
      .send();
    if (value.err) throw new SimulationError(value.err);
    const data = value.returnData?.data[0];
    if (!data) throw new SimulationError(null);
    return new Uint8Array(b64.encode(data));
  }

  private async traderAddress(snap: Snapshot, id: SectorId, market: Address): Promise<Address | undefined> {
    if (!this.address || !snap.traders[id]) return undefined;
    return (await findTraderPda({ market, owner: this.address as Address }))[0];
  }

  private async fetchDepth(snap: Snapshot, id: SectorId, pdas: { markets: Record<SectorId, Address> }): Promise<DepthSnapshot> {
    const market = snap.markets[id];
    const sizes = MARKET_CONFIGS.find(c => c.id === id)!.ladderSteps.slice(0, 8).map(sizeToUnits);
    const ix = await getGetDepthInstructionAsync({ market: pdas.markets[id], sizes });
    const raw = getDepthSnapshotDecoder().decode(await this.simulate(ix));
    const view = toMarketView(id, snap.oracle, market, this.o.print, snap.now);
    const tier = (side: Side) => (l: (typeof raw.asks)[number]): DepthLevel => ({
      side,
      size: unitsToSize(l.size),
      fillPrice: unitsToPp(l.fillPrice),
      postPrice: unitsToPp(l.postPrice),
      notional: unitsToUsdc(l.notional),
      impactPct: l.impactBps / 100,
      outsideBand: l.outsideBand,
    });
    return {
      markPrice: view.markPrice,
      indexPrice: unitsToPp(raw.indexPrice),
      bandLo: view.dailyIndex * (1 - view.config.priceBand),
      bandHi: view.dailyIndex * (1 + view.config.priceBand),
      asks: raw.asks.map(tier("long")).reverse(),
      bids: raw.bids.map(tier("short")),
    };
  }

  // --- reads from the snapshot -------------------------------------------------------------

  private loaded(): Snapshot {
    if (!this.snap) throw new Error("ChainTradeClient: no snapshot yet; check getStatus().loading");
    return this.snap;
  }

  getTrader(): TraderSnapshot {
    return toTraderSnapshot(this.address, this.snap?.usdc ?? null);
  }

  setTrader(address: string | null, sender?: TransactionSender): void {
    this.sender = sender;
    if (address === this.address) return;
    this.address = address;
    this.fills = [];
    this.quotes.clear();
    if (this.snap) this.snap = { ...this.snap, traders: {}, usdc: null };
    this.bump();
    // load() notifies before its promise settles, so a refresh asked for now could be the finished one.
    if (this.refreshing) this.again = true;
    else if (this.listeners.size) void this.refresh();
  }

  private marketView(id: SectorId): MarketView {
    const s = this.loaded();
    return toMarketView(id, s.oracle, s.markets[id], this.o.print, s.now, {
      markHistory: this.marks[id] ?? [],
      recentTrades: this.trades[id] ?? [],
    });
  }

  getMarkets(): Record<SectorId, MarketView> {
    return Object.fromEntries(IDS.map(id => [id, this.marketView(id)])) as Record<SectorId, MarketView>;
  }

  getMarket(id: SectorId): MarketView {
    return this.marketView(id);
  }

  getTraderAccount(id: SectorId): TraderAccountView {
    const s = this.loaded();
    return toTraderAccountView(id, s.oracle, s.markets[id], s.traders[id]);
  }

  getAllTraderAccounts(): Record<SectorId, TraderAccountView> {
    return Object.fromEntries(IDS.map(id => [id, this.getTraderAccount(id)])) as Record<SectorId, TraderAccountView>;
  }

  getUserFills(): readonly UserFill[] {
    return this.fills;
  }

  getHistory(id: SectorId): TradeHistoryView {
    return {
      recentTrades: this.trades[id] ?? [],
      userFills: this.fills,
      fundingHistory: [],
      events: this.log.filter(e => "market" in e && e.market === id),
    };
  }

  /** Depth of the active market; asking for another market moves the depth request there. */
  getDepth(id: SectorId): DepthSnapshot {
    if (this.depth?.id === id) return this.depth.value;
    if (this.depthId !== id) {
      this.depthId = id;
      if (this.snap) void this.refresh();
    }
    const m = this.marketView(id);
    return {
      markPrice: m.markPrice,
      indexPrice: m.dailyIndex,
      bandLo: m.dailyIndex * (1 - m.config.priceBand),
      bandHi: m.dailyIndex * (1 + m.config.priceBand),
      asks: [],
      bids: [],
    };
  }

  maxOrderSize(id: SectorId, side: Side, _leverage: number, reduceOnly: boolean, previewCollateral?: number): number {
    const acc = this.getTraderAccount(id);
    const pos = acc.position;
    if (pos && pos.side !== side) return pos.size;
    if (reduceOnly) return 0;
    const m = this.marketView(id);
    const tiers = this.depth?.id === id ? (side === "long" ? this.depth.value.asks : this.depth.value.bids) : [];
    if (!tiers.length) return 0;
    const best = tiers.reduce((a, b) => (a.size <= b.size ? a : b));
    const largest = Math.max(...tiers.map(t => t.size));
    const collateral = previewCollateral ?? acc.collateral;
    const free = collateral + Math.min(0, acc.unrealizedPnlIndex) - acc.initialMargin;
    const contracts = (free * m.config.maxLeverage) / (best.fillPrice * 1000);
    return Math.max(0, Math.min(contracts, largest));
  }

  // --- quotes ------------------------------------------------------------------------------

  private limitUnits(mark: number, params: OrderRequest): bigint {
    const f = params.side === "long" ? 1 + params.maxSlippagePct / 100 : 1 - params.maxSlippagePct / 100;
    return ppToUnits(mark * f);
  }

  private emptyQuote(params: OrderRequest, limit: number, over: Partial<OrderQuoteResult>): OrderQuoteResult {
    const pos = this.snap ? this.getTraderAccount(this.depthId).position : undefined;
    return {
      pending: false,
      valid: false,
      errorCode: null,
      error: null,
      fillPrice: 0,
      postMarkPrice: 0,
      impactPct: 0,
      limitPrice: limit,
      notional: 0,
      fee: 0,
      requiredMargin: 0,
      estLiqIndex: null,
      action: "Open",
      realizedPnl: null,
      resultingSize: pos?.size ?? 0,
      resultingEntry: pos?.entryPrice ?? 0,
      ...over,
    };
  }

  private errorContext(id: SectorId, params: OrderRequest): ErrorContext {
    const m = this.marketView(id);
    return {
      minLot: MIN_LOT,
      positionSize: this.getTraderAccount(id).position?.size,
      priceBandPct: Math.round(m.config.priceBand * 100),
      maxSlippagePct: params.maxSlippagePct,
    };
  }

  private mapQuote(id: SectorId, params: OrderRequest, limit: number, q: OrderQuote): OrderQuoteResult {
    if (!q.valid) {
      const name = PERP_ERRORS.get(q.errorCode);
      return this.emptyQuote(params, limit, {
        errorCode: name ?? null,
        error: name ? formatProgramError(name, this.errorContext(id, params)) : "The order cannot be quoted right now.",
      });
    }
    const action = ACTIONS[q.action];
    const opening = action === "Open" || action === "Increase";
    return {
      pending: false,
      valid: true,
      errorCode: null,
      error: null,
      fillPrice: unitsToPp(q.fillPrice),
      postMarkPrice: unitsToPp(q.postMarkPrice),
      impactPct: q.impactBps / 100,
      limitPrice: limit,
      notional: unitsToUsdc(q.notional),
      fee: unitsToUsdc(q.fee),
      requiredMargin: unitsToUsdc(q.requiredMargin),
      estLiqIndex: q.estLiqIndex > 0n ? unitsToPp(q.estLiqIndex) : null,
      action,
      realizedPnl: opening ? null : unitsToUsdc(q.realizedPnl),
      resultingSize: unitsToSize(q.resultingSize),
      resultingEntry: unitsToPp(q.resultingEntry),
    };
  }

  /** Simulates `quote_order` now; resolves with the program's answer and the maker it names. */
  private async fetchQuote(id: SectorId, params: OrderRequest): Promise<{ quote: OrderQuoteResult; maker: Address }> {
    const snap = this.loaded();
    const mark = this.marketView(id).markPrice!;
    const limitUnits = this.limitUnits(mark, params);
    const pdas = await this.pdas;
    const ix = await getQuoteOrderInstructionAsync({
      market: pdas.markets[id],
      trader: await this.traderAddress(snap, id, pdas.markets[id]),
      side: params.side === "long" ? OrderSide.Buy : OrderSide.Sell,
      size: sizeToUnits(params.size),
      limitPrice: limitUnits,
      reduceOnly: params.reduceOnly,
    });
    const q = getOrderQuoteDecoder().decode(await this.simulate(ix));
    return { quote: this.mapQuote(id, params, unitsToPp(limitUnits), q), maker: q.maker };
  }

  /**
   * Answers from the cache; a miss answers `pending` and asks the program once the input has been still
   * for `quoteDelayMs`. The cache is cleared by every refresh.
   */
  quoteOrder(id: SectorId, params: OrderRequest): OrderQuoteResult {
    const mark = this.marketView(id).markPrice;
    if (mark === null) {
      return this.emptyQuote(params, 0, {
        errorCode: "VenueLiquidityExhausted",
        error: "No quotes in this market. No order can fill until a maker posts a quote.",
      });
    }
    const limit = unitsToPp(this.limitUnits(mark, params));
    const key = [id, params.side, params.size, limit, params.reduceOnly, this.address].join("|");
    const hit = this.quotes.get(key);
    if (hit) return hit;
    if (this.inflight.has(key)) return this.emptyQuote(params, limit, { pending: true });
    // ponytail: one pending request per market, side and reduce-only flag; the latest input wins.
    const slot = `${id}|${params.side}|${params.reduceOnly}`;
    if (this.wanted.get(slot)?.key !== key) {
      this.wanted.set(slot, { key, id, params });
      clearTimeout(this.quoteTimer);
      this.quoteTimer = setTimeout(() => this.flushQuotes(), this.o.quoteDelayMs);
    }
    return this.emptyQuote(params, limit, { pending: true });
  }

  private flushQuotes() {
    const jobs = [...this.wanted.values()];
    this.wanted.clear();
    for (const { key, id, params } of jobs) {
      this.inflight.add(key);
      this.fetchQuote(id, params)
        .then(({ quote: q }) => {
          this.quotes.set(key, q);
          this.bump();
        })
        .catch(() => {
          this.quotes.set(key, this.emptyQuote(params, 0, { errorCode: "NetworkError", error: formatProgramError("NetworkError") }));
          this.bump();
        })
        .finally(() => this.inflight.delete(key));
    }
  }

  // --- writes ------------------------------------------------------------------------------

  /** Sends one transaction through the frontend's sender and waits for its outcome. `errors` is the table of the program it calls. */
  private async send(ixs: Instruction[], errors = PERP_ERRORS): Promise<SendOutcome> {
    const owner = this.address as Address;
    let wire: Uint8Array;
    try {
      const { value: lifetime } = await this.o.rpc.getLatestBlockhash().send();
      const message = pipe(
        createTransactionMessage({ version: 0 }),
        m => setTransactionMessageFeePayer(owner, m),
        m => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
        m => appendTransactionMessageInstructions(ixs, m)
      );
      wire = new Uint8Array(getTransactionEncoder().encode(compileTransaction(message)));
    } catch {
      return fail("NetworkError", formatProgramError("NetworkError"));
    }

    let signature: string;
    try {
      signature = getBase58Decoder().decode(await this.sender!(wire));
    } catch (e) {
      // A wallet that simulates before sending refuses a failing transaction with the program's error.
      const hex = /custom program error: (0x[0-9a-f]+)/i.exec(String((e as Error)?.message ?? e))?.[1];
      if (hex) return programFailure(Number(hex), {}, undefined, errors);
      return fail("WalletRejected", formatProgramError("WalletRejected"));
    }

    const deadline = Date.now() + this.o.confirmTimeoutMs;
    while (Date.now() < deadline) {
      await sleep(this.o.pollMs);
      try {
        const { value } = await this.o.rpc.getSignatureStatuses([signature as never]).send();
        const status = value[0];
        if (status?.err) return programFailure(customCode(status.err), {}, signature, errors);
        if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
          const tx = await this.o.rpc
            .getTransaction(signature as never, { commitment: "confirmed", encoding: "json", maxSupportedTransactionVersion: 0 })
            .send();
          return { ok: true, errorCode: null, error: null, signature, logs: tx?.meta?.logMessages ?? [] };
        }
      } catch {
        // keep asking until the deadline
      }
    }
    return fail("OutcomeUnknown", formatProgramError("OutcomeUnknown"), signature);
  }

  /** Runs one write at a time; a second call while one is in flight answers at once. */
  private async exclusive<T extends TradeActionResult>(busy: () => T, run: () => Promise<T>): Promise<T> {
    if (this.writing) return busy();
    this.writing = true;
    try {
      return await run();
    } finally {
      this.writing = false;
    }
  }

  private notReady(): SendOutcome | null {
    if (!this.address || !this.sender) return fail(null, "Connect a wallet that can sign devnet transactions.");
    if (!this.snap || this.status.stale) return fail("NetworkError", formatProgramError("NetworkError"));
    return null;
  }

  async placeOrder(id: SectorId, params: OrderRequest, timestamp: string): Promise<OrderExecutionResult> {
    const blank = (r: TradeActionResult): OrderExecutionResult => ({ ...r, quote: this.emptyQuote(params, 0, {}), event: null });
    return this.exclusive(() => blank(fail(null, "Another transaction is still pending.")), async () => {
      const early = this.notReady();
      if (early) return blank(early);
      const mark = this.marketView(id).markPrice;
      if (mark === null) {
        const quote = this.quoteOrder(id, params);
        return { ok: false, errorCode: quote.errorCode, error: quote.error, quote, event: null };
      }
      // A fresh quote, not the cached one: it names the maker the order must be matched with.
      let fresh: { quote: OrderQuoteResult; maker: Address };
      try {
        fresh = await this.fetchQuote(id, params);
      } catch {
        return blank(fail("NetworkError", formatProgramError("NetworkError")));
      }
      const { quote, maker } = fresh;
      if (!quote.valid) return { ok: false, errorCode: quote.errorCode, error: quote.error, quote, event: null };

      const pdas = await this.pdas;
      const owner = this.address as Address;
      const ix = await getPlaceOrderInstructionAsync({
        owner: createNoopSigner(owner),
        market: pdas.markets[id],
        maker: (await findTraderPda({ market: pdas.markets[id], owner: maker }))[0],
        side: params.side === "long" ? OrderSide.Buy : OrderSide.Sell,
        size: sizeToUnits(params.size),
        limitPrice: this.limitUnits(mark, params),
        reduceOnly: params.reduceOnly,
      });
      const { logs, ...out } = await this.send([ix]);
      if (!out.ok) {
        if (out.errorCode && out.errorCode !== "WalletRejected" && out.errorCode !== "NetworkError" && out.errorCode !== "OutcomeUnknown") {
          out.error = formatProgramError(out.errorCode, { ...this.errorContext(id, params), estimatedFillPp: quote.fillPrice });
        }
        if (out.errorCode === "OutcomeUnknown") await this.refresh();
        return { ...out, quote, event: null };
      }
      const event = this.recordFill(id, owner, logs ?? [], out.signature!, timestamp);
      await this.refresh();
      return { ...out, quote, event };
    });
  }

  private recordFill(id: SectorId, owner: Address, logs: readonly string[], signature: string, time: string): TradeFilledEvent | null {
    const disc = getTradeFilledEventDiscriminatorBytes();
    const raw = events(logs)
      .filter(d => startsWith(d, disc))
      .map(d => getTradeFilledEventDecoder().decode(d))
      .find(e => e.trader === owner);
    if (!raw) return null;
    const side: Side = raw.side === OrderSide.Buy ? "long" : "short";
    const action = ACTIONS[raw.action];
    const size = unitsToSize(raw.size);
    const price = unitsToPp(raw.fillPrice);
    const notional = unitsToUsdc(raw.notional);
    const fee = unitsToUsdc(raw.fee);
    const realizedPnl = action === "Open" || action === "Increase" ? null : unitsToUsdc(raw.realizedPnl);
    const event: TradeFilledEvent = {
      kind: "TradeFilled",
      id: signature,
      market: id,
      trader: owner,
      side,
      action,
      size,
      fillPrice: price,
      postMarkPrice: unitsToPp(raw.postMarkPrice),
      notional,
      fee,
      realizedPnl,
      ts: time,
    };
    this.fills = [{ id: signature, time, market: id, side, action, size, price, notional, fee, realizedPnl }, ...this.fills];
    this.trades[id] = [{ id: signature, market: id, time, side, price, size, notional, isUser: true }, ...(this.trades[id] ?? [])];
    this.log = [event, ...this.log].slice(0, 100);
    return event;
  }

  private async collateral(kind: "deposit" | "withdraw", id: SectorId, amount: number, time: string): Promise<TradeActionResult> {
    return this.exclusive(() => fail(null, "Another transaction is still pending."), async () => {
      const early = this.notReady();
      if (early) return early;
      if (!Number.isFinite(amount) || amount <= 0) return fail("InvalidAmount", formatProgramError("InvalidAmount"));
      if (kind === "deposit" && amount > this.getTrader().usdcBalance + 1e-9) {
        return fail("InsufficientWalletBalance", formatProgramError("InsufficientWalletBalance"));
      }
      const pdas = await this.pdas;
      const owner = this.address as Address;
      const snap = this.loaded();
      const [ownerToken] = await findAssociatedTokenPda({ mint: this.o.usdcMint, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS });
      const input = {
        owner: createNoopSigner(owner),
        market: pdas.markets[id],
        vault: snap.markets[id].usdcVault,
        ownerToken,
        amount: usdcToUnits(amount),
      };
      const ix = kind === "deposit"
        ? await getDepositCollateralInstructionAsync(input)
        : await getWithdrawCollateralInstructionAsync(input);
      const out = await this.send([ix]);
      if (!out.ok) {
        if (out.errorCode === "WithdrawalLimitExceeded") {
          out.error = formatProgramError(out.errorCode, { maxWithdrawableUsd: this.getTraderAccount(id).withdrawable });
        }
        if (out.errorCode === "OutcomeUnknown") await this.refresh();
        return { ok: false, errorCode: out.errorCode, error: out.error, signature: out.signature };
      }
      const disc = getCollateralChangedEventDiscriminatorBytes();
      const raw = events(out.logs ?? [])
        .filter(d => startsWith(d, disc))
        .map(d => getCollateralChangedEventDecoder().decode(d))[0];
      if (raw) {
        this.log = [
          {
            kind: "CollateralChanged" as const,
            market: id,
            trader: owner,
            isDeposit: raw.isDeposit,
            amount: unitsToUsdc(raw.amount),
            newCollateral: unitsToUsdc(raw.newCollateral),
            ts: time,
          },
          ...this.log,
        ].slice(0, 100);
      }
      await this.refresh();
      return { ok: true, errorCode: null, error: null, signature: out.signature };
    });
  }

  depositCollateral(id: SectorId, amount: number, timestamp = ""): Promise<TradeActionResult> {
    return this.collateral("deposit", id, amount, timestamp);
  }

  withdrawCollateral(id: SectorId, amount: number, timestamp = ""): Promise<TradeActionResult> {
    return this.collateral("withdraw", id, amount, timestamp);
  }

  claimTestUsdc(): Promise<TradeActionResult> {
    return this.exclusive(() => fail(null, "Another transaction is still pending."), async () => {
      const early = this.notReady();
      if (early) return early;
      const owner = this.address as Address;
      // Asked before the wallet is: a wallet words an unfunded account as a failed simulation.
      // ponytail: a balance of zero is read as "no token account yet" and asks for its rent as well; a wallet with an
      // empty token account and under 0.0021 SOL is turned away wrongly. Keep whether the account exists in the snapshot if that matters.
      const needed = this.getTrader().usdcBalance > 0 ? FEE_LAMPORTS : TOKEN_ACCOUNT_RENT_LAMPORTS + FEE_LAMPORTS;
      let lamports: bigint;
      try {
        lamports = (await this.o.rpc.getBalance(owner).send()).value;
      } catch {
        return fail("NetworkError", formatProgramError("NetworkError"));
      }
      if (lamports < needed) return fail("InsufficientSol", formatProgramError("InsufficientSol"));
      const ix = await getClaimInstructionAsync({ owner: createNoopSigner(owner), mint: this.o.usdcMint });
      const out = await this.send([ix], FAUCET_ERRORS);
      if (out.ok || out.errorCode === "OutcomeUnknown") await this.refresh();
      return { ok: out.ok, errorCode: out.errorCode, error: out.error, signature: out.signature };
    });
  }
}
