use crate::state::*;
use anchor_lang::prelude::*;
use oracle_print::OracleConfig;

pub const MIN_LOT: u64 = 10_000;
pub const SIZE_UNIT: i128 = 1_000_000;
pub const BPS: i128 = 10_000;
pub const PRICE_UNITS_PER_USDC_UNIT: i128 = 10;
pub const USDC_UNITS_PER_CONTRACT_PRICE_UNIT: i128 = 100_000;
pub const LIQUIDATION_REWARD_BPS: i128 = 100;

fn ceil_div(a: i128, b: i128) -> i128 {
    -((-a).div_euclid(b))
}

pub fn narrow(value: i128) -> u64 {
    u64::try_from(value).expect("value out of range")
}

pub fn notional(size: u64, price: u64) -> u64 {
    narrow(size as i128 * price as i128 / PRICE_UNITS_PER_USDC_UNIT)
}

pub fn impact_bps(price: u64, mark: u64) -> i32 {
    if mark == 0 {
        return 0;
    }
    ((price as i128 - mark as i128) * BPS / mark as i128) as i32
}

pub fn signed(side: OrderSide, size: u64) -> i128 {
    match side {
        OrderSide::Buy => size as i128,
        OrderSide::Sell => -(size as i128),
    }
}

#[derive(Clone, Copy, Default)]
pub struct Position {
    pub size: i128,
    pub entry: u64,
}

impl Position {
    pub fn of(trader: &TraderAccount) -> Self {
        let size = match trader.side {
            Side::Flat => 0,
            Side::Long => trader.size as i128,
            Side::Short => -(trader.size as i128),
        };
        Position {
            size,
            entry: trader.entry_price,
        }
    }

    pub fn store(self, trader: &mut TraderAccount, now: i64) {
        let side = match self.size.signum() {
            1 => Side::Long,
            -1 => Side::Short,
            _ => Side::Flat,
        };
        if side != trader.side {
            trader.opened_at = if side == Side::Flat { 0 } else { now };
        }
        trader.side = side;
        trader.size = narrow(self.size.abs());
        trader.entry_price = self.entry;
    }

    pub fn long_size(self) -> i128 {
        self.size.max(0)
    }

    pub fn notional(self, price: u64) -> i128 {
        self.size.abs() * price as i128 / PRICE_UNITS_PER_USDC_UNIT
    }

    pub fn pnl(self, price: u64) -> i128 {
        (self.size * (price as i128 - self.entry as i128)).div_euclid(PRICE_UNITS_PER_USDC_UNIT)
    }

    pub fn initial_margin(self, max_leverage: u8) -> i128 {
        ceil_div(self.notional(self.entry), max_leverage as i128)
    }

    pub fn fill(self, delta: i128, price: u64) -> (Position, i128) {
        let size = self.size + delta;
        if self.size == 0 || (self.size > 0) == (delta > 0) {
            let cost = self.size.abs() * self.entry as i128 + delta.abs() * price as i128;
            let entry = if size > 0 {
                ceil_div(cost, size.abs())
            } else {
                cost / size.abs()
            };
            return (
                Position {
                    size,
                    entry: entry as u64,
                },
                0,
            );
        }
        let closed = Position {
            size: delta.abs().min(self.size.abs()) * self.size.signum(),
            entry: self.entry,
        };
        let entry = if size == 0 {
            0
        } else if (size > 0) == (self.size > 0) {
            self.entry
        } else {
            price
        };
        (Position { size, entry }, closed.pnl(price))
    }

    pub fn grows_from(self, old: Position) -> bool {
        self.size != 0
            && (old.size == 0
                || (self.size > 0) != (old.size > 0)
                || self.size.abs() > old.size.abs())
    }

    pub fn action(self, delta: i128) -> Option<TradeAction> {
        if self.size == 0 {
            Some(TradeAction::Open)
        } else if (self.size > 0) == (delta > 0) {
            Some(TradeAction::Increase)
        } else if delta.abs() < self.size.abs() {
            Some(TradeAction::Reduce)
        } else if delta.abs() == self.size.abs() {
            Some(TradeAction::Close)
        } else {
            None
        }
    }
}

pub fn free_collateral(
    collateral: i128,
    position: Position,
    index: u64,
    max_leverage: u8,
) -> i128 {
    collateral + position.pnl(index).min(0) - position.initial_margin(max_leverage)
}

pub fn free_with_quote(
    trader: &TraderAccount,
    venue: &VenueState,
    index: u64,
    day: u32,
    max_leverage: u8,
) -> i128 {
    let position = Position::of(trader);
    let collateral = trader.collateral_usdc as i128;
    let mut free = free_collateral(collateral, position, index, max_leverage);
    if let Some(quote) = venue.quote_of(&trader.owner, day) {
        for (delta, price) in [
            (quote.bid_size as i128, quote.bid_price),
            (-(quote.ask_size as i128), quote.ask_price),
        ] {
            if delta != 0 {
                let (after, realized) = position.fill(delta, price);
                free = free.min(free_collateral(
                    collateral + realized,
                    after,
                    index,
                    max_leverage,
                ));
            }
        }
    }
    free
}

pub fn liquidation_index(collateral: u64, position: Position, maint_margin_bps: u16) -> u64 {
    let size = position.size.abs();
    let cost = size * position.entry as i128;
    let cushion = PRICE_UNITS_PER_USDC_UNIT * collateral as i128;
    let (numerator, denominator) = if position.size > 0 {
        ((cost - cushion) * BPS, size * (BPS - maint_margin_bps as i128))
    } else {
        ((cost + cushion) * BPS, size * (BPS + maint_margin_bps as i128))
    };
    if numerator <= 0 || denominator <= 0 {
        return 0;
    }
    (numerator / denominator) as u64
}

pub struct Fill {
    pub slot: usize,
    pub maker: Pubkey,
    pub action: TradeAction,
    pub price: u64,
    pub notional: u64,
    pub fee: u64,
    pub position: Position,
    pub realized_pnl: i128,
    pub collateral: u64,
}

#[allow(clippy::too_many_arguments)]
pub fn compute_order(
    market: &Market,
    venue: &VenueState,
    index: u64,
    day: u32,
    fresh: bool,
    taker: &TraderAccount,
    side: OrderSide,
    size: u64,
    limit_price: u64,
    reduce_only: bool,
) -> Result<Fill> {
    require!(size > 0, PerpError::BelowMinLot);
    let delta = signed(side, size);
    let old = Position::of(taker);
    let action = old.action(delta).ok_or(PerpError::PositionFlipRejected)?;
    require!(
        size >= MIN_LOT || action == TradeAction::Close,
        PerpError::BelowMinLot
    );
    let opening = matches!(action, TradeAction::Open | TradeAction::Increase);
    require!(!(reduce_only && opening), PerpError::ReduceOnlyViolation);
    if opening {
        require!(!market.paused, PerpError::MarketPaused);
        require!(!market.close_only, PerpError::MarketCloseOnly);
        require!(fresh, PerpError::StaleOraclePrint);
    }

    let slot = venue
        .best(side, size, day, &taker.owner)
        .ok_or(PerpError::VenueLiquidityExhausted)?;
    let quote = venue.quotes[slot];
    let (price, _) = quote.hit_by(side);
    let within_limit = match side {
        OrderSide::Buy => price <= limit_price,
        OrderSide::Sell => price >= limit_price,
    };
    require!(within_limit, PerpError::SlippageExceeded);
    require!(market.in_band(price, index), PerpError::PriceBandExceeded);

    let notional = notional(size, price);
    let fee = (notional as u128 * market.params.taker_fee_bps as u128).div_ceil(BPS as u128) as u64;
    let (position, realized_pnl) = old.fill(delta, price);
    let collateral = taker.collateral_usdc as i128 + realized_pnl - fee as i128;
    require!(collateral >= 0, PerpError::InsufficientCollateral);
    require!(
        !opening || free_collateral(collateral, position, index, market.params.max_leverage) >= 0,
        PerpError::InsufficientCollateral
    );

    Ok(Fill {
        slot,
        maker: quote.owner,
        action,
        price,
        notional,
        fee,
        position,
        realized_pnl,
        collateral: narrow(collateral),
    })
}

impl RiskParams {
    pub fn quote_floor(&self) -> u64 {
        self.min_quote_size.max(MIN_LOT)
    }

    pub fn validate(&self) -> Result<()> {
        require!(
            self.max_leverage >= 1
                && self.funding_divisor >= 1
                && (self.maint_margin_bps as i128) < BPS
                && (self.taker_fee_bps as i128) < BPS
                && (self.price_band_bps as i128) < BPS
                && self.max_print_age_secs > 0,
            PerpError::InvalidParams
        );
        Ok(())
    }
}

impl Market {
    pub fn index(&self, oracle: &OracleConfig) -> u64 {
        self.sectors[..self.sector_count as usize]
            .iter()
            .map(|sector| oracle.latest_indexes[*sector as usize] as u64)
            .sum()
    }

    pub fn fresh(&self, oracle: &OracleConfig, now: i64) -> bool {
        now - oracle.latest_published_at <= self.params.max_print_age_secs
    }

    pub fn in_band(&self, price: u64, index: u64) -> bool {
        index > 0
            && price.abs_diff(index) as u128 * BPS as u128
                <= index as u128 * self.params.price_band_bps as u128
    }

    fn accumulate(&mut self, until: i64) {
        if self.mark_live && until > self.last_mark_ts {
            let elapsed = (until - self.last_mark_ts) as u64;
            self.twap_price_cum += self.mark_price as u128 * elapsed as u128;
            self.twap_time_cum += elapsed;
        }
        self.last_mark_ts = self.last_mark_ts.max(until);
    }

    pub fn roll(&mut self, oracle: &OracleConfig, now: i64) -> Option<FundingSettled> {
        if oracle.latest_day == self.last_funding_day {
            self.accumulate(now);
            return None;
        }
        self.accumulate(oracle.latest_published_at);
        let scale = USDC_UNITS_PER_CONTRACT_PRICE_UNIT;
        let index = self.index(oracle) as i128 * scale;
        let twap = if self.twap_time_cum > 0 {
            (self.twap_price_cum * scale as u128 / self.twap_time_cum as u128) as i128
        } else {
            index
        };
        let cap = index * self.params.funding_cap_bps as i128 / BPS;
        let per_contract =
            ((twap - index) / self.params.funding_divisor as i128).clamp(-cap, cap);
        self.cum_funding += per_contract;
        let rate_bps = if index > 0 {
            (per_contract * BPS / index) as i32
        } else {
            0
        };
        self.twap_price_cum = 0;
        self.twap_time_cum = 0;
        self.mark_live = false;
        self.last_mark_ts = now;
        self.last_funding_day = oracle.latest_day;
        Some(FundingSettled {
            market_id: self.market_id,
            data_day: oracle.latest_day,
            twap_mark: narrow(twap / scale),
            index_price: narrow(index / scale),
            long_rate_bps: rate_bps,
            short_rate_bps: -rate_bps,
            insurance_delta: 0,
            ts: now,
        })
    }

    pub fn sync(&mut self, oracle: &OracleConfig, now: i64) -> bool {
        match self.roll(oracle, now) {
            Some(settled) => {
                emit!(settled);
                true
            }
            None => false,
        }
    }

    pub fn settle(&mut self, trader: &mut TraderAccount) {
        let owed = ceil_div(
            Position::of(trader).size * (self.cum_funding - trader.last_cum_funding),
            SIZE_UNIT,
        );
        trader.last_cum_funding = self.cum_funding;
        if owed <= 0 {
            trader.collateral_usdc += narrow(-owed);
            return;
        }
        let paid = narrow(owed).min(trader.collateral_usdc);
        trader.collateral_usdc -= paid;
        self.absorb(narrow(owed) - paid);
    }

    pub fn absorb(&mut self, shortfall: u64) -> bool {
        let covered = shortfall.min(self.insurance_balance);
        self.insurance_balance -= covered;
        let exhausted = shortfall > covered && !self.close_only;
        if shortfall > covered {
            self.close_only = true;
        }
        exhausted
    }

    pub fn refresh_mark(&mut self, venue: &VenueState, day: u32) {
        match venue.mid(day) {
            Some(mid) => {
                self.mark_price = mid;
                self.mark_live = true;
            }
            None => self.mark_live = false,
        }
    }

    pub fn apply_open_interest(&mut self, delta: i128, index: u64) -> Result<()> {
        self.open_interest = (self.open_interest as i128 + delta) as u64;
        require!(
            delta <= 0 || notional(self.open_interest, index) <= self.params.oi_cap_usdc,
            PerpError::OiCapExceeded
        );
        Ok(())
    }
}
