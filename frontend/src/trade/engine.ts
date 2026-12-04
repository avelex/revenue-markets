import { CONTRACT_USD, MIN_LOT } from "./markets";
import type { LadderTier, MarketState, OrderQuote, PoolTrade, Position, SectorId, Side, TradeStore, UserFill } from "./types";

export type OrderParams = {
  side: Side;
  size: number;
  leverage: number;
  maxSlippagePct: number;
  reduceOnly: boolean;
  bypassBand?: boolean;
};

export function poolPriceOf(market: MarketState): number {
  return market.quoteReserve / market.baseReserve;
}

export function notionalOf(size: number, price: number): number {
  return size * CONTRACT_USD * price;
}

export function unrealizedPnl(position: Position, markPrice: number): number {
  const dir = position.side === "long" ? 1 : -1;
  return dir * position.size * CONTRACT_USD * (markPrice - position.entryPrice);
}

export function initialMarginOf(size: number, price: number, leverage: number): number {
  return notionalOf(size, price) / leverage;
}

export function fundingRateOf(market: MarketState): number {
  if (market.dailyIndex <= 0) return 0;
  const raw = (market.twapPoolPrice - market.dailyIndex) / market.dailyIndex;
  return Math.max(-market.config.fundingCap, Math.min(market.config.fundingCap, raw));
}

export function openInterestUsd(market: MarketState): { longUsd: number; shortUsd: number; totalUsd: number } {
  const price = poolPriceOf(market);
  const longUsd = notionalOf(market.longOiContracts, price);
  const shortUsd = notionalOf(market.shortOiContracts, price);
  return { longUsd, shortUsd, totalUsd: longUsd + shortUsd };
}

/** Per perp-market spec: collateral + min(0, unrealizedPnlAtIndex) - initialMarginAtMaxLeverage. */
export function withdrawableCollateral(market: MarketState, position: Position | undefined, collateral: number): number {
  if (!position || position.size <= 0) return Math.max(0, collateral);
  const upnlAtIndex = unrealizedPnl(position, market.dailyIndex);
  const initMargin = initialMarginOf(position.size, position.entryPrice, market.config.maxLeverage);
  return Math.max(0, collateral + Math.min(0, upnlAtIndex) - initMargin);
}

/** Daily index (in pp) where equity equals maintenance margin ratio * notional at index. */
export function liquidationIndex(market: MarketState, position: Position | undefined, collateral: number): number | null {
  if (!position || position.size <= 0) return null;
  const m = market.config.maintMarginRatio;
  const perContract = collateral / (position.size * CONTRACT_USD);
  const liq = position.side === "long"
    ? (position.entryPrice - perContract) / (1 - m)
    : (position.entryPrice + perContract) / (1 + m);
  return liq > 0 ? liq : null;
}

export function simulateSwap(baseReserve: number, quoteReserve: number, side: Side, size: number) {
  const k = baseReserve * quoteReserve;
  if (side === "long") {
    if (size >= baseReserve * 0.95) return null;
    const newBase = baseReserve - size;
    const newQuote = k / newBase;
    return {
      newBase,
      newQuote,
      fillPrice: (newQuote - quoteReserve) / size,
      postPrice: newQuote / newBase,
    };
  }
  const newBase = baseReserve + size;
  const newQuote = k / newBase;
  return {
    newBase,
    newQuote,
    fillPrice: (quoteReserve - newQuote) / size,
    postPrice: newQuote / newBase,
  };
}

/** Rejects moving further outside ±priceBand from dailyIndex; allows returning toward dailyIndex. */
export function isBandViolation(dailyIndex: number, currentPool: number, postPool: number, priceBand: number): boolean {
  const limit = dailyIndex * priceBand;
  const afterDist = Math.abs(postPool - dailyIndex);
  const beforeDist = Math.abs(currentPool - dailyIndex);
  return afterDist > limit + 1e-9 && afterDist > beforeDist + 1e-9;
}

export function quoteOrder(
  market: MarketState,
  position: Position | undefined,
  collateral: number,
  params: OrderParams
): OrderQuote {
  const currentPool = poolPriceOf(market);
  const clampedLev = Math.max(1, Math.min(market.config.maxLeverage, params.leverage));
  const limitPrice = params.side === "long"
    ? currentPool * (1 + params.maxSlippagePct / 100)
    : currentPool * (1 - params.maxSlippagePct / 100);

  const isReducing = Boolean(position && position.side !== params.side);
  const action: OrderQuote["action"] = !position
    ? "Open"
    : position.side === params.side
      ? "Increase"
      : Math.abs(params.size - position.size) < 1e-9
        ? "Close"
        : "Reduce";

  const empty = (error: string): OrderQuote => ({
    valid: false,
    error,
    fillPrice: currentPool,
    postPoolPrice: currentPool,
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
    return empty(`Minimum order size is ${MIN_LOT.toFixed(2)} contracts.`);
  }

  if (params.reduceOnly && !isReducing) {
    return empty("Reduce-only orders can only reduce an open position.");
  }

  if (position && position.side !== params.side && params.size > position.size + 1e-9) {
    return empty(`Order exceeds your ${position.size.toFixed(2)}-contract position. Close your existing position before opening the opposite side.`);
  }

  const swap = simulateSwap(market.baseReserve, market.quoteReserve, params.side, params.size);
  if (!swap) {
    return empty("Order size exceeds virtual pool depth.");
  }

  const notional = notionalOf(params.size, swap.fillPrice);
  const fee = notional * market.config.takerFeeRate;
  const impactPct = ((swap.fillPrice - currentPool) / currentPool) * 100;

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
    ? { market: market.config.id, side: position?.side ?? params.side, size: resultingSize, entryPrice: resultingEntry, openedAt: "" }
    : undefined;
  const estLiqIndex = liquidationIndex(market, nextPos, nextCollateral);

  let error: string | null = null;

  if (!params.bypassBand && isBandViolation(market.dailyIndex, currentPool, swap.postPrice, market.config.priceBand)) {
    const pct = Math.round(market.config.priceBand * 100);
    error = `Order pushes pool price beyond the ±${pct}% daily index price band. Lower order size.`;
  } else if (
    (params.side === "long" && swap.fillPrice > limitPrice + 1e-9) ||
    (params.side === "short" && swap.fillPrice < limitPrice - 1e-9)
  ) {
    error = `Estimated fill (${swap.fillPrice.toFixed(2)} pp) breaches your ${params.maxSlippagePct.toFixed(1)}% max slippage limit.`;
  } else if (!isReducing) {
    const nextSideOiContracts = (params.side === "long" ? market.longOiContracts : market.shortOiContracts) + params.size;
    if (notionalOf(nextSideOiContracts, swap.fillPrice) > market.config.oiCapUsd) {
      error = "Order exceeds the market open interest cap. Reduce order size.";
    } else {
      const totalRequiredMargin = initialMarginOf(resultingSize, resultingEntry, clampedLev);
      if (collateral - fee + 1e-6 < totalRequiredMargin) {
        error = `Insufficient isolated collateral. Deposit USDC or reduce order size.`;
      }
    }
  }

  return {
    valid: error === null,
    error,
    fillPrice: swap.fillPrice,
    postPoolPrice: swap.postPrice,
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

export function maxOrderContracts(market: MarketState, position: Position | undefined, collateral: number, side: Side, leverage: number, reduceOnly: boolean): number {
  if (reduceOnly) {
    if (!position || position.side === side) return 0;
    return Number(position.size.toFixed(2));
  }
  if (position && position.side !== side) {
    return Number(position.size.toFixed(2));
  }
  const price = poolPriceOf(market);
  const clampedLev = Math.max(1, Math.min(market.config.maxLeverage, leverage));
  const usedMargin = position ? initialMarginOf(position.size, position.entryPrice, clampedLev) : 0;
  const freeCollateral = Math.max(0, collateral - usedMargin);
  // Account for taker fee + margin simultaneously: notional * (1/L + feeRate) <= freeCollateral
  const maxNotional = freeCollateral / (1 / clampedLev + market.config.takerFeeRate);
  const maxByMargin = maxNotional / (CONTRACT_USD * price);

  // Also cap by ±10% band so 100% quick-pick stays within band if possible
  const bandHi = market.dailyIndex * (1 + market.config.priceBand);
  const bandLo = market.dailyIndex * (1 - market.config.priceBand);
  const k = market.baseReserve * market.quoteReserve;
  let maxByBand = maxByMargin;
  if (side === "long" && price < bandHi) {
    const minBase = Math.sqrt(k / bandHi);
    maxByBand = Math.max(0, market.baseReserve - minBase) * 0.98;
  } else if (side === "short" && price > bandLo) {
    const maxBase = Math.sqrt(k / bandLo);
    maxByBand = Math.max(0, maxBase - market.baseReserve) * 0.98;
  }

  return Math.max(0, Math.floor(Math.min(maxByMargin, maxByBand) * 100) / 100);
}

export function executeOrder(
  store: TradeStore,
  marketId: SectorId,
  params: OrderParams,
  timestamp: string
): { store: TradeStore; quote: OrderQuote } {
  const market = store.markets[marketId];
  const existing = store.positions[marketId];
  const marketCollateral = store.collateral[marketId];
  const quote = quoteOrder(market, existing, marketCollateral, params);
  if (!quote.valid) return { store, quote };

  const swap = simulateSwap(market.baseReserve, market.quoteReserve, params.side, params.size)!;
  const isReducing = Boolean(existing && existing.side !== params.side);

  // Settle collateral and insurance fund (losses capped at collateral; shortfall taken from insurance fund)
  const rawCollateral = marketCollateral - quote.fee + (quote.realizedPnl ?? 0);
  const shortfall = rawCollateral < 0 ? -rawCollateral : 0;
  const nextCollateral = Math.max(0, rawCollateral);
  const nextInsurance = Math.max(0, market.insuranceFundUsd + quote.fee - shortfall);

  const nextPositions = { ...store.positions };
  if (quote.resultingSize > 1e-9) {
    nextPositions[marketId] = {
      market: marketId,
      side: existing?.side ?? params.side,
      size: Number(quote.resultingSize.toFixed(4)),
      entryPrice: quote.resultingEntry,
      openedAt: existing?.openedAt || timestamp,
    };
  } else {
    delete nextPositions[marketId];
  }

  let longOi = market.longOiContracts;
  let shortOi = market.shortOiContracts;
  if (!isReducing) {
    if (params.side === "long") longOi += params.size;
    else shortOi += params.size;
  } else if (existing) {
    if (existing.side === "long") longOi = Math.max(0, longOi - params.size);
    else shortOi = Math.max(0, shortOi - params.size);
  }

  const newPoolTrade: PoolTrade = {
    id: `fill-${Date.now()}-${store.userFills.length}`,
    market: marketId,
    time: timestamp,
    side: params.side,
    price: quote.fillPrice,
    size: params.size,
    notional: quote.notional,
    isUser: true,
  };

  const newUserFill: UserFill = {
    id: newPoolTrade.id,
    time: timestamp,
    market: marketId,
    side: params.side,
    action: quote.action,
    size: params.size,
    price: quote.fillPrice,
    notional: quote.notional,
    fee: quote.fee,
    realizedPnl: quote.realizedPnl,
  };

  const nextPoolHistory = market.poolHistory.length > 0
    ? [
      ...market.poolHistory.slice(0, -1),
      { day: market.poolHistory[market.poolHistory.length - 1].day, pool: Number(swap.postPrice.toFixed(4)) },
    ]
    : [{ day: market.dataDay, pool: Number(swap.postPrice.toFixed(4)) }];

  const nextMarket: MarketState = {
    ...market,
    baseReserve: swap.newBase,
    quoteReserve: swap.newQuote,
    twapPoolPrice: Number((market.twapPoolPrice * 0.85 + swap.postPrice * 0.15).toFixed(4)),
    longOiContracts: longOi,
    shortOiContracts: shortOi,
    insuranceFundUsd: nextInsurance,
    poolHistory: nextPoolHistory,
    recentTrades: [newPoolTrade, ...market.recentTrades].slice(0, 25),
  };

  return {
    quote,
    store: {
      ...store,
      collateral: { ...store.collateral, [marketId]: nextCollateral },
      positions: nextPositions,
      markets: { ...store.markets, [marketId]: nextMarket },
      userFills: [newUserFill, ...store.userFills].slice(0, 50),
    },
  };
}

export function depositCollateral(store: TradeStore, marketId: SectorId, amount: number): { store: TradeStore; error: string | null } {
  if (!Number.isFinite(amount) || amount <= 0) return { store, error: "Enter a USDC amount greater than zero." };
  if (amount > store.walletUsdc + 1e-6) return { store, error: "Amount exceeds your mock wallet USDC balance." };
  return {
    error: null,
    store: {
      ...store,
      walletUsdc: Math.max(0, store.walletUsdc - amount),
      collateral: { ...store.collateral, [marketId]: store.collateral[marketId] + amount },
    },
  };
}

export function withdrawCollateral(store: TradeStore, marketId: SectorId, amount: number): { store: TradeStore; error: string | null } {
  if (!Number.isFinite(amount) || amount <= 0) return { store, error: "Enter a USDC amount greater than zero." };
  const max = withdrawableCollateral(store.markets[marketId], store.positions[marketId], store.collateral[marketId]);
  if (amount > max + 1e-6) {
    return {
      store,
      error: `Exceeds withdrawable limit of $${max.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}. Unrealized profit cannot be withdrawn until closed.`,
    };
  }
  return {
    error: null,
    store: {
      ...store,
      walletUsdc: store.walletUsdc + amount,
      collateral: { ...store.collateral, [marketId]: Math.max(0, store.collateral[marketId] - amount) },
    },
  };
}

/** Discrete constant-product execution impact ladder for asks (long/buy) and bids (short/sell). */
export function buildPoolLadder(market: MarketState): { asks: LadderTier[]; bids: LadderTier[] } {
  const currentPool = poolPriceOf(market);
  const makeTier = (side: Side, size: number): LadderTier | null => {
    const swap = simulateSwap(market.baseReserve, market.quoteReserve, side, size);
    if (!swap) return null;
    return {
      side,
      size,
      fillPrice: swap.fillPrice,
      postPrice: swap.postPrice,
      notional: notionalOf(size, swap.fillPrice),
      impactPct: ((swap.fillPrice - currentPool) / currentPool) * 100,
      outsideBand: isBandViolation(market.dailyIndex, currentPool, swap.postPrice, market.config.priceBand),
    };
  };

  const asks = [...market.config.ladderSteps]
    .reverse()
    .map(s => makeTier("long", s))
    .filter((t): t is LadderTier => t !== null);

  const bids = market.config.ladderSteps
    .map(s => makeTier("short", s))
    .filter((t): t is LadderTier => t !== null);

  return { asks, bids };
}
