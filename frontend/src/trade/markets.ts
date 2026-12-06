import type { Print } from "../lib/data";
import type { FundingPoint, MarketConfig, MarketState, PoolTrade, SectorId, TradeStore } from "./types";

export const CONTRACT_USD = 1000;
export const MIN_LOT = 0.01;
export const INITIAL_WALLET_USDC = 50000;

export const MARKET_CONFIGS: readonly MarketConfig[] = [
  {
    id: "APPS",
    name: "Trading Apps",
    description: "Trading terminals, bots and wallets",
    maxLeverage: 2,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 500000,
    baseReserve: 180,
    ladderSteps: [0.25, 0.5, 1, 2, 4, 8],
    initialBasisPct: 0.0022,
    initialLongOiContracts: 4.8,
    initialShortOiContracts: 3.9,
    initialInsuranceFundUsd: 48200,
  },
  {
    id: "LAUNCH",
    name: "Token Launches",
    description: "Launchpads and bonding curve venues",
    maxLeverage: 2,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 600000,
    baseReserve: 200,
    ladderSteps: [0.25, 0.5, 1, 2.5, 5, 9],
    initialBasisPct: -0.0018,
    initialLongOiContracts: 5.1,
    initialShortOiContracts: 5.6,
    initialInsuranceFundUsd: 54600,
  },
  {
    id: "DEX",
    name: "Exchanges",
    description: "Decentralized exchanges and aggregators",
    maxLeverage: 2,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 300000,
    baseReserve: 260,
    ladderSteps: [0.5, 1, 2, 4, 8, 13],
    initialBasisPct: 0.0031,
    initialLongOiContracts: 8.4,
    initialShortOiContracts: 7.2,
    initialInsuranceFundUsd: 29400,
  },
  {
    id: "MINING",
    name: "Mining Games",
    description: "On-chain proof-of-work and mining games",
    maxLeverage: 2,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 180000,
    baseReserve: 340,
    ladderSteps: [1, 2, 5, 10, 15, 20],
    initialBasisPct: -0.0042,
    initialLongOiContracts: 11.5,
    initialShortOiContracts: 14.0,
    initialInsuranceFundUsd: 19800,
  },
  {
    id: "CARDS",
    name: "Collectible Cards",
    description: "Digital pack and collectible card venues",
    maxLeverage: 1,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 220000,
    baseReserve: 220,
    ladderSteps: [0.5, 1, 2, 4, 7, 11],
    initialBasisPct: 0.0048,
    initialLongOiContracts: 6.2,
    initialShortOiContracts: 5.1,
    initialInsuranceFundUsd: 24100,
  },
  {
    id: "YIELD",
    name: "Staking & Yield",
    description: "Liquid staking, lending and yield protocols",
    maxLeverage: 1,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 120000,
    baseReserve: 500,
    ladderSteps: [2, 5, 10, 15, 22, 30],
    initialBasisPct: 0.0015,
    initialLongOiContracts: 18.0,
    initialShortOiContracts: 15.5,
    initialInsuranceFundUsd: 14200,
  },
  {
    id: "MEV",
    name: "MEV",
    description: "Block engine and tip routing protocols",
    maxLeverage: 1,
    maintMarginRatio: 0.05,
    takerFeeRate: 0.001,
    priceBand: 0.10,
    fundingCap: 0.02,
    oiCapUsd: 80000,
    baseReserve: 650,
    ladderSteps: [2, 5, 10, 20, 30, 40],
    initialBasisPct: -0.0025,
    initialLongOiContracts: 22.0,
    initialShortOiContracts: 26.0,
    initialInsuranceFundUsd: 11500,
  },
];

export const MARKET_BY_ID: Record<SectorId, MarketConfig> = Object.fromEntries(
  MARKET_CONFIGS.map(c => [c.id, c])
) as Record<SectorId, MarketConfig>;

export function isSectorId(value: string | null | undefined): value is SectorId {
  return Boolean(value && value in MARKET_BY_ID);
}

/** Deterministic pseudo-noise in [-1, 1] for reproducible mock pool series and trades. */
function wave(seed: number, step: number) {
  const x = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
}

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

function buildMarketState(config: MarketConfig, print: Print, marketIdx: number): MarketState {
  const rawIdx = print.index[config.id] ?? 0;
  const dailyIndex = rawIdx / 1e4;
  const days = Object.keys(print.history).sort();
  const prevRaw = days.length >= 2 ? print.history[days[days.length - 2]]?.[config.id] : null;
  const prevDailyIndex = prevRaw != null ? prevRaw / 1e4 : dailyIndex;

  const poolPrice = Number((dailyIndex * (1 + config.initialBasisPct)).toFixed(4));
  const baseReserve = config.baseReserve;
  const quoteReserve = poolPrice * baseReserve;
  const twapPoolPrice = Number((dailyIndex * (1 + config.initialBasisPct * 0.88)).toFixed(4));

  // Build deterministic historical pool price overlay for recent days (last 90 days)
  const tailDays = days.slice(-90);
  const poolHistory = tailDays
    .map((day, i) => {
      const h = print.history[day]?.[config.id];
      if (h == null) return null;
      const idx = h / 1e4;
      if (i === tailDays.length - 1) return { day, pool: poolPrice };
      const basis = clamp(
        config.initialBasisPct * 1.4 + wave(marketIdx + 3, i) * 0.018 + Math.sin(i / 5 + marketIdx) * 0.01,
        -config.priceBand * 0.72,
        config.priceBand * 0.72
      );
      return { day, pool: Number((idx * (1 + basis)).toFixed(4)) };
    })
    .filter((p): p is { day: string; pool: number } => p !== null);

  // Build 14 daily funding settlements from the last 14 data days
  const recent14 = poolHistory.slice(-14);
  const fundingHistory: FundingPoint[] = recent14.map(({ day, pool }) => {
    const idx = (print.history[day]?.[config.id] ?? rawIdx) / 1e4;
    const rawRate = idx > 0 ? (pool - idx) / idx : 0;
    const rate = clamp(rawRate, -config.fundingCap, config.fundingCap);
    return { day, twapPool: pool, dailyIndex: idx, rate };
  });

  // Build 10 deterministic recent pool fills
  const times = ["23:54", "23:41", "23:18", "22:57", "22:33", "22:09", "21:44", "21:12", "20:38", "19:55"];
  const recentTrades: PoolTrade[] = times.map((time, i) => {
    const n = wave(marketIdx + 17, i);
    const side = n >= 0 ? "long" : "short";
    const stepIdx = Math.min(config.ladderSteps.length - 2, Math.floor(Math.abs(n) * 4));
    const size = Number((config.ladderSteps[stepIdx] * (0.6 + Math.abs(wave(marketIdx + 31, i)) * 0.8)).toFixed(2));
    const priceDrift = (i === 0 ? 0 : wave(marketIdx + 9, i) * 0.0045);
    const price = Number((poolPrice * (1 + priceDrift)).toFixed(4));
    return {
      id: `seed-${config.id}-${i}`,
      market: config.id,
      time,
      side,
      price,
      size: Math.max(MIN_LOT, size),
      notional: size * CONTRACT_USD * price,
    };
  });

  return {
    config,
    dailyIndex,
    prevDailyIndex,
    dataDay: print.data_day,
    baseReserve,
    quoteReserve,
    twapPoolPrice,
    longOiContracts: config.initialLongOiContracts,
    shortOiContracts: config.initialShortOiContracts,
    insuranceFundUsd: config.initialInsuranceFundUsd,
    poolHistory,
    fundingHistory,
    recentTrades,
  };
}

/** Trader part of the store: what a fresh address starts with. */
export function initialTrader(): Pick<TradeStore, "walletUsdc" | "collateral" | "positions" | "userFills"> {
  return {
    walletUsdc: INITIAL_WALLET_USDC,
    collateral: { APPS: 15000, LAUNCH: 5000, DEX: 0, MINING: 0, CARDS: 0, YIELD: 0, MEV: 0 },
    positions: {},
    userFills: [],
  };
}

export function createInitialStore(print: Print): TradeStore {
  const markets = Object.fromEntries(
    MARKET_CONFIGS.map((cfg, idx) => [cfg.id, buildMarketState(cfg, print, idx)])
  ) as Record<SectorId, MarketState>;

  return { connected: false, walletAddress: null, markets, ...initialTrader() };
}
