import type { FundingPoint, PoolTrade, Position, SectorId, Side, UserFill } from "./types";

/**
 * Venue-agnostic Interface <-> Program contract mirroring
 * `openspec/changes/program-interface-contract/design.md`.
 */

export const PRICE_SCALE = 10_000n; // 1 pp = 10_000 (1e-4 pp)
export const SIZE_SCALE = 1_000_000n; // 1.00 contract = 1_000_000 (1e-6)
export const USDC_SCALE = 1_000_000n; // $1.00 = 1_000_000 (SPL USDC 6 decimals)
export const BPS_SCALE = 10_000n; // 100% = 10_000 bps
export const MIN_LOT_UNITS = 10_000n; // 0.01 contracts
export const SECTOR_SUM_UNITS = 1_000_000n; // 100.0000 pp
/** What a wallet holds after a faucet claim, in USDC; `CAP` of the `test-faucet` program. */
export const TEST_USDC_CAP = 10_000;

export type OracleErrorCode =
  | "Unauthorized"
  | "SameAdminAndPublisher"
  | "InvalidIndexSum"
  | "NonIncreasingDay"
  | "DailyMoveGuardExceeded"
  | "InvalidSectorIndex"
  | "DataDayNotFinished";

export type PerpErrorCode =
  | "SectorNotGuarded"
  | "BelowMinLot"
  | "PositionFlipRejected"
  | "ReduceOnlyViolation"
  | "SlippageExceeded"
  | "PriceBandExceeded"
  | "OiCapExceeded"
  | "InsufficientCollateral"
  | "WithdrawalLimitExceeded"
  | "MarketPaused"
  | "MarketCloseOnly"
  | "StaleOraclePrint"
  | "NotLiquidatable"
  | "FundingAlreadySettled"
  | "VenueLiquidityExhausted"
  | "InvalidQuote"
  | "QuoteCrossesBook"
  | "BookFull"
  | "QuoteNotFound"
  | "QuoteStillBacked"
  | "WrongMaker"
  | "InvalidParams"
  | "Unauthorized";

export type FaucetErrorCode = "AlreadyFunded";

export type ClientValidationErrorCode =
  | "InvalidAmount"
  | "InsufficientWalletBalance"
  | "InsufficientSol"
  | "WalletRejected"
  | "NetworkError"
  | "OutcomeUnknown";

export type ProgramErrorCode = OracleErrorCode | PerpErrorCode | FaucetErrorCode | ClientValidationErrorCode;

export const ALL_PROGRAM_ERROR_CODES: readonly ProgramErrorCode[] = [
  "Unauthorized",
  "SameAdminAndPublisher",
  "InvalidIndexSum",
  "NonIncreasingDay",
  "DailyMoveGuardExceeded",
  "InvalidSectorIndex",
  "DataDayNotFinished",
  "SectorNotGuarded",
  "BelowMinLot",
  "PositionFlipRejected",
  "ReduceOnlyViolation",
  "SlippageExceeded",
  "PriceBandExceeded",
  "OiCapExceeded",
  "InsufficientCollateral",
  "WithdrawalLimitExceeded",
  "MarketPaused",
  "MarketCloseOnly",
  "StaleOraclePrint",
  "NotLiquidatable",
  "FundingAlreadySettled",
  "VenueLiquidityExhausted",
  "InvalidQuote",
  "QuoteCrossesBook",
  "BookFull",
  "QuoteNotFound",
  "QuoteStillBacked",
  "WrongMaker",
  "InvalidParams",
  "AlreadyFunded",
  "InvalidAmount",
  "InsufficientWalletBalance",
  "InsufficientSol",
  "WalletRejected",
  "NetworkError",
  "OutcomeUnknown",
] as const;

export type TradeAction = "Open" | "Increase" | "Reduce" | "Close";

export type PrintPublishedEvent = {
  kind: "PrintPublished";
  dataDay: string;
  publishedAt: number;
  indexes: Record<string, number>;
  merkleRoot: string;
  isOverride: boolean;
};

export type TradeFilledEvent = {
  kind: "TradeFilled";
  id: string;
  market: SectorId;
  trader: string;
  side: Side;
  action: TradeAction;
  size: number;
  fillPrice: number;
  postMarkPrice: number;
  notional: number;
  fee: number;
  realizedPnl: number | null;
  ts: string;
};

export type FundingSettledEvent = {
  kind: "FundingSettled";
  market: SectorId;
  dataDay: string;
  twapMark: number;
  indexPrice: number;
  longRateBps: number;
  shortRateBps: number;
  insuranceDelta: number;
  ts: string;
};

export type PositionLiquidatedEvent = {
  kind: "PositionLiquidated";
  market: SectorId;
  trader: string;
  liquidator: string;
  side: Side;
  size: number;
  indexPrice: number;
  exitPrice: number;
  reward: number;
  shortfall: number;
  closeOnlyTriggered: boolean;
  ts: string;
};

export type CollateralChangedEvent = {
  kind: "CollateralChanged";
  market: SectorId;
  trader: string;
  isDeposit: boolean;
  amount: number;
  newCollateral: number;
  ts: string;
};

export type CanonicalEvent =
  | PrintPublishedEvent
  | TradeFilledEvent
  | FundingSettledEvent
  | PositionLiquidatedEvent
  | CollateralChangedEvent;

export type MarketSpec = {
  id: SectorId;
  name: string;
  description: string;
  maxLeverage: 1 | 2;
  maintMarginRatio: number;
  takerFeeRate: number;
  priceBand: number;
  fundingCap: number;
  oiCapUsd: number;
  ladderSteps: readonly number[];
};

/** Venue-agnostic market state snapshot exposed to UI components. */
export type MarketView = {
  config: MarketSpec;
  dailyIndex: number; // pp
  prevDailyIndex: number; // pp
  dataDay: string;
  markPrice: number | null; // pp (venue expectation price); null while no two-sided quote is live
  twapMarkPrice: number | null; // pp
  fundingRate: number | null; // signed decimal, capped at ±fundingCap; null without a time-weighted mark
  longOiContracts: number;
  shortOiContracts: number;
  openInterestUsd: { longUsd: number; shortUsd: number; totalUsd: number };
  insuranceFundUsd: number;
  paused: boolean;
  closeOnly: boolean;
  markHistory: readonly { day: string; mark: number }[];
  fundingHistory: readonly FundingPoint[];
  recentTrades: readonly PoolTrade[];
};

export type TraderAccountView = {
  market: SectorId;
  collateral: number;
  position: Position | undefined;
  unrealizedPnlIndex: number;
  equity: number;
  initialMargin: number;
  withdrawable: number;
  liquidationIndex: number | null;
};

export type DepthLevel = {
  side: Side;
  size: number; // cumulative contracts
  fillPrice: number; // pp
  postPrice: number; // pp
  notional: number; // USD
  impactPct: number; // signed %
  outsideBand: boolean;
};

export type DepthSnapshot = {
  markPrice: number | null; // pp; null while no two-sided quote is live
  indexPrice: number; // pp
  bandLo: number; // pp
  bandHi: number; // pp
  asks: readonly DepthLevel[];
  bids: readonly DepthLevel[];
};

export type OrderRequest = {
  side: Side;
  size: number;
  leverage: number;
  maxSlippagePct: number;
  reduceOnly: boolean;
  bypassBand?: boolean;
};

export type OrderQuoteResult = {
  /** The answer is not known yet; `valid` is false until it arrives. */
  pending: boolean;
  valid: boolean;
  errorCode: ProgramErrorCode | null;
  error: string | null;
  fillPrice: number; // pp
  postMarkPrice: number; // pp
  impactPct: number; // signed % from current mark price
  limitPrice: number; // pp
  notional: number; // USD
  fee: number; // USD
  requiredMargin: number; // USD
  estLiqIndex: number | null; // pp
  action: TradeAction;
  realizedPnl: number | null;
  resultingSize: number;
  resultingEntry: number;
};

export type PoolCurveData = {
  maxQ: number;
  spotPrice: number;
  buyPts: readonly { q: number; p: number }[];
  sellPts: readonly { q: number; p: number }[];
};

export type TradeActionResult = {
  ok: boolean;
  errorCode: ProgramErrorCode | null;
  error: string | null;
  /** Signature of the transaction that was sent, when one was. */
  signature?: string;
};

export type OrderExecutionResult = TradeActionResult & {
  quote: OrderQuoteResult;
  event: TradeFilledEvent | null;
};

/**
 * Signs and sends one transaction, given as wire bytes with empty signature slots,
 * and resolves with its 64-byte signature. Supplied by the wallet, or by a test keypair.
 */
export type TransactionSender = (wireTransaction: Uint8Array) => Promise<Uint8Array>;

/**
 * `loading`: the first snapshot is not there yet; market reads are not available.
 * `unreachable`: no snapshot could be loaded. `stale`: the last refresh failed; the snapshot is older.
 */
export type ClientStatus = { loading: boolean; stale: boolean; unreachable: boolean };

/** The trader the client acts for: no address while no wallet is connected. */
export type TraderSnapshot = {
  address: string | null;
  usdcBalance: number;
};

export type TradeHistoryView = {
  recentTrades: readonly PoolTrade[];
  userFills: readonly UserFill[];
  fundingHistory: readonly FundingPoint[];
  events: readonly CanonicalEvent[];
};

/**
 * Venue-agnostic client boundary consumed by `/trade`.
 * Implemented by `MockTradeClient` locally and by `AnchorTradeClient` on Solana devnet.
 */
export interface TradeClient {
  getTrader(): TraderSnapshot;
  /** Set by the frontend from the connected wallet account; `null` when none is connected. */
  setTrader(address: string | null, sender?: TransactionSender): void;
  getStatus(): ClientStatus;
  getMarkets(): Record<SectorId, MarketView>;
  getMarket(id: SectorId): MarketView;
  getTraderAccount(id: SectorId): TraderAccountView;
  getAllTraderAccounts(): Record<SectorId, TraderAccountView>;
  getUserFills(): readonly UserFill[];
  getHistory(id: SectorId): TradeHistoryView;
  getDepth(id: SectorId, sizes?: readonly number[]): DepthSnapshot;
  quoteOrder(
    id: SectorId,
    params: OrderRequest,
    previewOverride?: { collateral?: number; position?: Position }
  ): OrderQuoteResult;
  maxOrderSize(
    id: SectorId,
    side: Side,
    leverage: number,
    reduceOnly: boolean,
    previewCollateral?: number
  ): number;
  placeOrder(id: SectorId, params: OrderRequest, timestamp: string): Promise<OrderExecutionResult>;
  depositCollateral(id: SectorId, amount: number, timestamp?: string): Promise<TradeActionResult>;
  withdrawCollateral(id: SectorId, amount: number, timestamp?: string): Promise<TradeActionResult>;
  /** Optional: tops the wallet up to `TEST_USDC_CAP` from the faucet. Absent where USDC is simulated. */
  claimTestUsdc?(): Promise<TradeActionResult>;
  subscribe(listener: () => void): () => void;
  getVersion(): number;
  /** Optional: reload now, after a failure. */
  refresh?(): void;
  /** Optional venue-specific capability: constant-product execution curve for vAMM venues. */
  getPoolCurve?(id: SectorId, previewSize?: number): PoolCurveData | null;
}

// ---------------------------------------------------------------------------
// Fixed-point conversion & integer reference math (Rust <-> TS parity)
// ---------------------------------------------------------------------------

export function ppToUnits(pp: number): bigint {
  return BigInt(Math.round(pp * Number(PRICE_SCALE)));
}

export function unitsToPp(units: bigint): number {
  return Number(units) / Number(PRICE_SCALE);
}

export function sizeToUnits(size: number): bigint {
  return BigInt(Math.round(size * Number(SIZE_SCALE)));
}

export function unitsToSize(units: bigint): number {
  return Number(units) / Number(SIZE_SCALE);
}

export function usdcToUnits(usdc: number): bigint {
  return BigInt(Math.round(usdc * Number(USDC_SCALE)));
}

export function unitsToUsdc(units: bigint): number {
  return Number(units) / Number(USDC_SCALE);
}

/**
 * Exact integer notional in USDC base units (1e6):
 * 1 contract = $1,000 per 1 pp => (size * 1e6) * (price * 1e4) / 10 = notional * 1e6.
 */
export function notionalUnits(sizeUnits: bigint, priceUnits: bigint): bigint {
  return (sizeUnits * priceUnits) / 10n;
}

/** Signed unrealized PnL in USDC base units (1e6) at a given mark/index price (1e4 pp). */
export function unrealizedPnlUnits(
  sizeUnits: bigint,
  entryPriceUnits: bigint,
  markPriceUnits: bigint,
  side: Side
): bigint {
  const diff = side === "long" ? markPriceUnits - entryPriceUnits : entryPriceUnits - markPriceUnits;
  return (sizeUnits * diff) / 10n;
}

/** Initial margin in USDC base units (1e6) for a position at maxLeverage. */
export function initialMarginUnits(sizeUnits: bigint, priceUnits: bigint, maxLeverage: number): bigint {
  return notionalUnits(sizeUnits, priceUnits) / BigInt(maxLeverage);
}

/**
 * Exact withdrawable collateral in USDC base units (1e6):
 * max(0, collateral + min(0, pending + unrealizedPnlAtIndex) - initialMarginAtEntry).
 * `pendingUnits` is a gain the settlement pool has not paid yet: it offsets an open loss and cannot be withdrawn.
 */
export function withdrawableUnits(
  collateralUnits: bigint,
  sizeUnits: bigint,
  entryPriceUnits: bigint,
  indexPriceUnits: bigint,
  side: Side,
  maxLeverage: number,
  pendingUnits = 0n
): bigint {
  if (sizeUnits <= 0n) return collateralUnits > 0n ? collateralUnits : 0n;
  const upnl = pendingUnits + unrealizedPnlUnits(sizeUnits, entryPriceUnits, indexPriceUnits, side);
  const loss = upnl < 0n ? upnl : 0n;
  const initMargin = initialMarginUnits(sizeUnits, entryPriceUnits, maxLeverage);
  const avail = collateralUnits + loss - initMargin;
  return avail > 0n ? avail : 0n;
}

/** Funding rate in signed basis points (100% = 10_000), clamped to ±fundingCapBps. */
export function fundingRateBps(
  twapPriceUnits: bigint,
  indexPriceUnits: bigint,
  fundingCapBps: bigint = 200n
): bigint {
  if (indexPriceUnits <= 0n) return 0n;
  const raw = ((twapPriceUnits - indexPriceUnits) * BPS_SCALE) / indexPriceUnits;
  if (raw > fundingCapBps) return fundingCapBps;
  if (raw < -fundingCapBps) return -fundingCapBps;
  return raw;
}

/**
 * Daily index in `1e-4 pp` units where position equity equals `maintMarginBps * notional_at_index`.
 * Returns null if the position cannot be liquidated at any positive index.
 */
export function liquidationIndexUnits(
  collateralUnits: bigint,
  sizeUnits: bigint,
  entryPriceUnits: bigint,
  side: Side,
  maintMarginBps: bigint = 500n
): bigint | null {
  if (sizeUnits <= 0n) return null;
  if (side === "long") {
    const num = (sizeUnits * entryPriceUnits - 10n * collateralUnits) * BPS_SCALE;
    const den = sizeUnits * (BPS_SCALE - maintMarginBps);
    if (den <= 0n || num <= 0n) return null;
    return num / den;
  }
  const num = (sizeUnits * entryPriceUnits + 10n * collateralUnits) * BPS_SCALE;
  const den = sizeUnits * (BPS_SCALE + maintMarginBps);
  if (den <= 0n || num <= 0n) return null;
  return num / den;
}
