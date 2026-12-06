export type SectorId = "APPS" | "LAUNCH" | "DEX" | "MINING" | "CARDS" | "YIELD" | "MEV";

export type Side = "long" | "short";

export type Timeframe = "14D" | "30D" | "90D" | "1Y";

export type ChartTab = "price" | "curve" | "funding";

export type PoolTab = "ladder" | "trades";

export type PortfolioTab = "positions" | "trades" | "funding" | "collateral" | "specs";

export type MarketConfig = {
  id: SectorId;
  name: string;
  description: string;
  maxLeverage: 1 | 2;
  maintMarginRatio: number; // 0.05 (5%)
  takerFeeRate: number; // 0.001 (0.10%)
  priceBand: number; // 0.10 (±10%)
  fundingCap: number; // 0.02 (±2%)
  oiCapUsd: number;
  baseReserve: number; // virtual pool depth in contracts
  ladderSteps: readonly number[];
  initialBasisPct: number;
  initialLongOiContracts: number;
  initialShortOiContracts: number;
  initialInsuranceFundUsd: number;
};

export type PoolTrade = {
  id: string;
  market: SectorId;
  time: string;
  side: Side;
  price: number; // pp
  size: number; // contracts
  notional: number; // USD
  isUser?: boolean;
};

export type FundingPoint = {
  day: string;
  twapPool: number; // pp
  dailyIndex: number; // pp
  rate: number; // signed decimal, capped at ±0.02 (positive = longs pay shorts)
};

export type MarketState = {
  config: MarketConfig;
  dailyIndex: number; // pp (e.g. 31.35)
  prevDailyIndex: number; // pp (previous data day)
  dataDay: string;
  baseReserve: number;
  quoteReserve: number; // poolPrice = quoteReserve / baseReserve
  twapPoolPrice: number; // pp
  longOiContracts: number;
  shortOiContracts: number;
  insuranceFundUsd: number;
  poolHistory: { day: string; pool: number }[];
  fundingHistory: FundingPoint[];
  recentTrades: PoolTrade[];
};

export type Position = {
  market: SectorId;
  side: Side;
  size: number; // contracts (> 0)
  entryPrice: number; // pp
  openedAt: string;
};

export type UserFill = {
  id: string;
  time: string;
  market: SectorId;
  side: Side;
  action: "Open" | "Increase" | "Reduce" | "Close";
  size: number;
  price: number; // pp
  notional: number;
  fee: number;
  realizedPnl: number | null;
};

export type LadderTier = {
  side: Side;
  size: number; // cumulative contracts
  fillPrice: number; // average fill price in pp
  postPrice: number; // spot price after fill in pp
  notional: number; // USD
  impactPct: number; // signed %
  outsideBand: boolean;
};

export type OrderQuote = {
  valid: boolean;
  error: string | null;
  fillPrice: number; // pp
  postPoolPrice: number; // pp
  impactPct: number; // signed % from current pool price
  limitPrice: number; // pp
  notional: number; // USD
  fee: number; // USD
  requiredMargin: number; // USD
  estLiqIndex: number | null; // pp
  action: "Open" | "Increase" | "Reduce" | "Close";
  realizedPnl: number | null;
  resultingSize: number;
  resultingEntry: number;
};

export type TradeStore = {
  connected: boolean;
  /** Last connected address; kept while disconnected so the same address resumes its state. */
  walletAddress: string | null;
  walletUsdc: number;
  collateral: Record<SectorId, number>;
  positions: Partial<Record<SectorId, Position>>;
  markets: Record<SectorId, MarketState>;
  userFills: UserFill[];
};
