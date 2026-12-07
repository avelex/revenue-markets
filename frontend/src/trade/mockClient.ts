import type { Print } from "../lib/data";
import type {
  CanonicalEvent,
  DepthLevel,
  DepthSnapshot,
  MarketView,
  OrderExecutionResult,
  OrderQuoteResult,
  OrderRequest,
  PoolCurveData,
  ProgramErrorCode,
  TradeActionResult,
  TradeClient,
  TradeFilledEvent,
  TradeHistoryView,
  TraderAccountView,
  TraderSnapshot,
} from "./contract";
import {
  buildPoolLadder,
  depositCollateral as engineDeposit,
  executeOrder as engineExecute,
  fundingRateOf,
  initialMarginOf,
  isBandViolation,
  liquidationIndex,
  maxOrderContracts,
  notionalOf,
  openInterestUsd,
  poolPriceOf,
  simulateSwap,
  unrealizedPnl,
  withdrawCollateral as engineWithdraw,
  withdrawableCollateral,
} from "./engine";
import { formatProgramError } from "./errors";
import { CONTRACT_USD, createInitialStore, initialTrader, MARKET_CONFIGS, MIN_LOT } from "./markets";
import type { MarketState, Position, SectorId, Side, TradeStore, UserFill } from "./types";

export type MockTradeClientOptions = {
  /** Exposes optional vAMM `getPoolCurve` capability when true (default true). */
  enablePoolCurve?: boolean;
};

function toMarketView(market: MarketState): MarketView {
  const markPrice = poolPriceOf(market);
  return {
    config: {
      id: market.config.id,
      name: market.config.name,
      description: market.config.description,
      maxLeverage: market.config.maxLeverage,
      maintMarginRatio: market.config.maintMarginRatio,
      takerFeeRate: market.config.takerFeeRate,
      priceBand: market.config.priceBand,
      fundingCap: market.config.fundingCap,
      oiCapUsd: market.config.oiCapUsd,
      ladderSteps: market.config.ladderSteps,
    },
    dailyIndex: market.dailyIndex,
    prevDailyIndex: market.prevDailyIndex,
    dataDay: market.dataDay,
    markPrice,
    twapMarkPrice: market.twapPoolPrice,
    fundingRate: fundingRateOf(market),
    longOiContracts: market.longOiContracts,
    shortOiContracts: market.shortOiContracts,
    openInterestUsd: openInterestUsd(market),
    insuranceFundUsd: market.insuranceFundUsd,
    paused: false,
    closeOnly: false,
    markHistory: market.poolHistory.map(p => ({ day: p.day, mark: p.pool })),
    fundingHistory: market.fundingHistory,
    recentTrades: market.recentTrades,
  };
}

function toTraderAccountView(
  market: MarketState,
  position: Position | undefined,
  collateral: number
): TraderAccountView {
  const unrealizedPnlIndex = position ? unrealizedPnl(position, market.dailyIndex) : 0;
  const equity = collateral + unrealizedPnlIndex;
  const initialMargin = position
    ? initialMarginOf(position.size, position.entryPrice, market.config.maxLeverage)
    : 0;
  const withdrawable = withdrawableCollateral(market, position, collateral);
  const liq = liquidationIndex(market, position, collateral);
  return {
    market: market.config.id,
    collateral,
    position,
    unrealizedPnlIndex,
    equity,
    initialMargin,
    withdrawable,
    liquidationIndex: liq,
  };
}

function quoteAgainstMarket(
  market: MarketState,
  position: Position | undefined,
  collateral: number,
  params: OrderRequest
): OrderQuoteResult {
  const currentMark = poolPriceOf(market);
  const clampedLev = Math.max(1, Math.min(market.config.maxLeverage, params.leverage));
  const limitPrice = params.side === "long"
    ? currentMark * (1 + params.maxSlippagePct / 100)
    : currentMark * (1 - params.maxSlippagePct / 100);

  const isReducing = Boolean(position && position.side !== params.side);
  const action: OrderQuoteResult["action"] = !position
    ? "Open"
    : position.side === params.side
      ? "Increase"
      : Math.abs(params.size - position.size) < 1e-9
        ? "Close"
        : "Reduce";

  const fail = (errorCode: ProgramErrorCode, error: string): OrderQuoteResult => ({
    pending: false,
    valid: false,
    errorCode,
    error,
    fillPrice: currentMark,
    postMarkPrice: currentMark,
    impactPct: 0,
    limitPrice,
    notional: 0,
    fee: 0,
    requiredMargin: 0,
    estLiqIndex: liquidationIndex(market, position, collateral),
    action,
    realizedPnl: null,
    resultingSize: position?.size ?? 0,
    resultingEntry: position?.entryPrice ?? 0,
  });

  if (!Number.isFinite(params.size) || params.size < MIN_LOT - 1e-12) {
    return fail("BelowMinLot", formatProgramError("BelowMinLot", { minLot: MIN_LOT }));
  }

  if (params.reduceOnly && !isReducing) {
    return fail("ReduceOnlyViolation", formatProgramError("ReduceOnlyViolation"));
  }

  if (position && position.side !== params.side && params.size > position.size + 1e-9) {
    return fail(
      "PositionFlipRejected",
      formatProgramError("PositionFlipRejected", { positionSize: position.size })
    );
  }

  const swap = simulateSwap(market.baseReserve, market.quoteReserve, params.side, params.size);
  if (!swap) {
    return fail("VenueLiquidityExhausted", formatProgramError("VenueLiquidityExhausted"));
  }

  const notional = notionalOf(params.size, swap.fillPrice);
  const fee = notional * market.config.takerFeeRate;
  const impactPct = ((swap.fillPrice - currentMark) / currentMark) * 100;

  let resultingSize: number;
  let resultingEntry: number;
  let realizedPnl: number | null = null;

  if (!position) {
    resultingSize = params.size;
    resultingEntry = swap.fillPrice;
  } else if (position.side === params.side) {
    resultingSize = position.size + params.size;
    resultingEntry = (position.size * position.entryPrice + params.size * swap.fillPrice) / resultingSize;
  } else {
    resultingSize = Math.max(0, position.size - params.size);
    resultingEntry = resultingSize > 1e-9 ? position.entryPrice : 0;
    const dir = position.side === "long" ? 1 : -1;
    realizedPnl = dir * params.size * CONTRACT_USD * (swap.fillPrice - position.entryPrice);
  }

  const requiredMargin = isReducing ? 0 : initialMarginOf(params.size, swap.fillPrice, clampedLev);
  const nextCollateral = Math.max(0, collateral - fee + (realizedPnl ?? 0));
  const nextPos: Position | undefined = resultingSize > 1e-9
    ? {
      market: market.config.id,
      side: position?.side ?? params.side,
      size: resultingSize,
      entryPrice: resultingEntry,
      openedAt: "",
    }
    : undefined;
  const estLiqIndex = liquidationIndex(market, nextPos, nextCollateral);

  let errorCode: ProgramErrorCode | null = null;
  let error: string | null = null;

  if (!params.bypassBand && isBandViolation(market.dailyIndex, currentMark, swap.postPrice, market.config.priceBand)) {
    errorCode = "PriceBandExceeded";
    error = formatProgramError("PriceBandExceeded", { priceBandPct: Math.round(market.config.priceBand * 100) });
  } else if (
    (params.side === "long" && swap.fillPrice > limitPrice + 1e-9) ||
    (params.side === "short" && swap.fillPrice < limitPrice - 1e-9)
  ) {
    errorCode = "SlippageExceeded";
    error = formatProgramError("SlippageExceeded", {
      estimatedFillPp: swap.fillPrice,
      maxSlippagePct: params.maxSlippagePct,
    });
  } else if (!isReducing) {
    const nextSideOiContracts = (params.side === "long" ? market.longOiContracts : market.shortOiContracts) + params.size;
    if (notionalOf(nextSideOiContracts, swap.fillPrice) > market.config.oiCapUsd) {
      errorCode = "OiCapExceeded";
      error = formatProgramError("OiCapExceeded");
    } else {
      const totalRequiredMargin = initialMarginOf(resultingSize, resultingEntry, clampedLev);
      if (collateral - fee + 1e-6 < totalRequiredMargin) {
        errorCode = "InsufficientCollateral";
        error = formatProgramError("InsufficientCollateral");
      }
    }
  }

  return {
    pending: false,
    valid: errorCode === null,
    errorCode,
    error,
    fillPrice: swap.fillPrice,
    postMarkPrice: swap.postPrice,
    impactPct,
    limitPrice,
    notional,
    fee,
    requiredMargin,
    estLiqIndex,
    action,
    realizedPnl,
    resultingSize,
    resultingEntry,
  };
}

export class MockTradeClient implements TradeClient {
  private store: TradeStore;
  private events: CanonicalEvent[] = [];
  private listeners = new Set<() => void>();
  private version = 0;

  getPoolCurve?: (id: SectorId, previewSize?: number) => PoolCurveData | null;

  constructor(print: Print, options: MockTradeClientOptions = {}) {
    this.store = createInitialStore(print);
    if (options.enablePoolCurve !== false) {
      this.getPoolCurve = (id: SectorId, previewSize = 0) => this.buildPoolCurve(id, previewSize);
    }
  }

  private emitChange() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getVersion(): number {
    return this.version;
  }

  getTrader(): TraderSnapshot {
    return {
      address: this.store.connected ? this.store.walletAddress : null,
      usdcBalance: this.store.walletUsdc,
    };
  }

  getStatus() {
    return { loading: false, stale: false, unreachable: false };
  }

  // ponytail: keeps only the last address; a map per address if switching back should restore state
  // The sender is ignored: the simulation never signs.
  setTrader(address: string | null): void {
    if (address === null) {
      if (!this.store.connected) return;
      this.store = { ...this.store, connected: false };
    } else if (address === this.store.walletAddress) {
      if (this.store.connected) return;
      this.store = { ...this.store, connected: true };
    } else {
      this.store = { ...this.store, ...initialTrader(), connected: true, walletAddress: address };
    }
    this.emitChange();
  }

  getMarkets(): Record<SectorId, MarketView> {
    return Object.fromEntries(
      MARKET_CONFIGS.map(cfg => [cfg.id, toMarketView(this.store.markets[cfg.id])])
    ) as Record<SectorId, MarketView>;
  }

  getMarket(id: SectorId): MarketView {
    return toMarketView(this.store.markets[id]);
  }

  getTraderAccount(id: SectorId): TraderAccountView {
    return toTraderAccountView(
      this.store.markets[id],
      this.store.positions[id],
      this.store.collateral[id]
    );
  }

  getAllTraderAccounts(): Record<SectorId, TraderAccountView> {
    return Object.fromEntries(
      MARKET_CONFIGS.map(cfg => [cfg.id, this.getTraderAccount(cfg.id)])
    ) as Record<SectorId, TraderAccountView>;
  }

  getUserFills(): readonly UserFill[] {
    return this.store.userFills;
  }

  getHistory(id: SectorId): TradeHistoryView {
    const market = this.store.markets[id];
    return {
      recentTrades: market.recentTrades,
      userFills: this.store.userFills,
      fundingHistory: market.fundingHistory,
      events: this.events.filter(ev => "market" in ev && ev.market === id),
    };
  }

  getDepth(id: SectorId, sizes?: readonly number[]): DepthSnapshot {
    const market = this.store.markets[id];
    const markPrice = poolPriceOf(market);
    const bandLo = market.dailyIndex * (1 - market.config.priceBand);
    const bandHi = market.dailyIndex * (1 + market.config.priceBand);

    if (!sizes) {
      const { asks, bids } = buildPoolLadder(market);
      return { markPrice, indexPrice: market.dailyIndex, bandLo, bandHi, asks, bids };
    }

    const makeTier = (side: Side, size: number): DepthLevel | null => {
      const swap = simulateSwap(market.baseReserve, market.quoteReserve, side, size);
      if (!swap) return null;
      return {
        side,
        size,
        fillPrice: swap.fillPrice,
        postPrice: swap.postPrice,
        notional: notionalOf(size, swap.fillPrice),
        impactPct: ((swap.fillPrice - markPrice) / markPrice) * 100,
        outsideBand: isBandViolation(market.dailyIndex, markPrice, swap.postPrice, market.config.priceBand),
      };
    };

    const asks = [...sizes]
      .reverse()
      .map(s => makeTier("long", s))
      .filter((t): t is DepthLevel => t !== null);
    const bids = sizes
      .map(s => makeTier("short", s))
      .filter((t): t is DepthLevel => t !== null);

    return { markPrice, indexPrice: market.dailyIndex, bandLo, bandHi, asks, bids };
  }

  quoteOrder(
    id: SectorId,
    params: OrderRequest,
    previewOverride?: { collateral?: number; position?: Position }
  ): OrderQuoteResult {
    const market = this.store.markets[id];
    const collateral = previewOverride?.collateral !== undefined
      ? previewOverride.collateral
      : this.store.collateral[id];
    const position = previewOverride && "position" in previewOverride
      ? previewOverride.position
      : this.store.positions[id];
    return quoteAgainstMarket(market, position, collateral, params);
  }

  maxOrderSize(
    id: SectorId,
    side: Side,
    leverage: number,
    reduceOnly: boolean,
    previewCollateral?: number
  ): number {
    const market = this.store.markets[id];
    const collateral = previewCollateral ?? this.store.collateral[id];
    const position = this.store.connected ? this.store.positions[id] : undefined;
    return maxOrderContracts(market, position, collateral, side, leverage, reduceOnly);
  }

  async placeOrder(id: SectorId, params: OrderRequest, timestamp: string): Promise<OrderExecutionResult> {
    const quote = this.quoteOrder(id, params);
    const rejected = { ok: false, errorCode: quote.errorCode, error: quote.error, quote, event: null };
    if (!quote.valid) return rejected;
    const res = engineExecute(this.store, id, params, timestamp);
    if (!res.quote.valid) return rejected;
    this.store = res.store;
    const latestFill = this.store.userFills[0];
    const event: TradeFilledEvent = {
      kind: "TradeFilled",
      id: latestFill?.id ?? `fill-${Date.now()}`,
      market: id,
      trader: this.store.walletAddress ?? "",
      side: params.side,
      action: quote.action,
      size: params.size,
      fillPrice: quote.fillPrice,
      postMarkPrice: quote.postMarkPrice,
      notional: quote.notional,
      fee: quote.fee,
      realizedPnl: quote.realizedPnl,
      ts: timestamp,
    };
    this.events = [event, ...this.events].slice(0, 100);
    this.emitChange();
    return { ok: true, errorCode: null, error: null, quote, event };
  }

  async depositCollateral(id: SectorId, amount: number, timestamp = ""): Promise<TradeActionResult> {
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, errorCode: "InvalidAmount", error: formatProgramError("InvalidAmount") };
    }
    if (amount > this.store.walletUsdc + 1e-6) {
      return {
        ok: false,
        errorCode: "InsufficientWalletBalance",
        error: formatProgramError("InsufficientWalletBalance"),
      };
    }
    const res = engineDeposit(this.store, id, amount);
    if (res.error) {
      return { ok: false, errorCode: "InvalidAmount", error: res.error };
    }
    this.store = res.store;
    this.events = [
      {
        kind: "CollateralChanged" as const,
        market: id,
        trader: this.store.walletAddress ?? "",
        isDeposit: true,
        amount,
        newCollateral: this.store.collateral[id],
        ts: timestamp,
      },
      ...this.events,
    ].slice(0, 100);
    this.emitChange();
    return { ok: true, errorCode: null, error: null };
  }

  async withdrawCollateral(id: SectorId, amount: number, timestamp = ""): Promise<TradeActionResult> {
    if (!Number.isFinite(amount) || amount <= 0) {
      return { ok: false, errorCode: "InvalidAmount", error: formatProgramError("InvalidAmount") };
    }
    const max = withdrawableCollateral(
      this.store.markets[id],
      this.store.positions[id],
      this.store.collateral[id]
    );
    if (amount > max + 1e-6) {
      return {
        ok: false,
        errorCode: "WithdrawalLimitExceeded",
        error: formatProgramError("WithdrawalLimitExceeded", { maxWithdrawableUsd: max }),
      };
    }
    const res = engineWithdraw(this.store, id, amount);
    if (res.error) {
      return {
        ok: false,
        errorCode: "WithdrawalLimitExceeded",
        error: formatProgramError("WithdrawalLimitExceeded", { maxWithdrawableUsd: max }),
      };
    }
    this.store = res.store;
    this.events = [
      {
        kind: "CollateralChanged" as const,
        market: id,
        trader: this.store.walletAddress ?? "",
        isDeposit: false,
        amount,
        newCollateral: this.store.collateral[id],
        ts: timestamp,
      },
      ...this.events,
    ].slice(0, 100);
    this.emitChange();
    return { ok: true, errorCode: null, error: null };
  }

  private buildPoolCurve(id: SectorId, previewSize: number): PoolCurveData {
    const market = this.store.markets[id];
    const spotPrice = poolPriceOf(market);
    const maxStep = market.config.ladderSteps[market.config.ladderSteps.length - 1] * 1.35;
    const maxQ = Math.max(maxStep, previewSize > 0 ? previewSize * 1.15 : 0);
    const samples = 60;
    const buyPts: { q: number; p: number }[] = [];
    const sellPts: { q: number; p: number }[] = [];

    for (let i = 0; i <= samples; i++) {
      const q = (i / samples) * maxQ;
      if (q === 0) {
        buyPts.push({ q: 0, p: spotPrice });
        sellPts.push({ q: 0, p: spotPrice });
        continue;
      }
      const b = simulateSwap(market.baseReserve, market.quoteReserve, "long", q);
      if (b) buyPts.push({ q, p: b.postPrice });
      const s = simulateSwap(market.baseReserve, market.quoteReserve, "short", q);
      if (s) sellPts.push({ q: -q, p: s.postPrice });
    }

    return { maxQ, spotPrice, buyPts, sellPts };
  }
}

export function createMockTradeClient(print: Print, options?: MockTradeClientOptions): MockTradeClient {
  return new MockTradeClient(print, options);
}
