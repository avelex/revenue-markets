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

pub fn fee(size: u64, price: u64, fee_bps: u16) -> u64 {
    narrow(ceil_div(
        size as i128 * price as i128 * fee_bps as i128,
        PRICE_UNITS_PER_USDC_UNIT * BPS,
    ))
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

#[derive(Clone, Copy)]
pub struct Print {
    pub index: u64,
    pub day: u32,
    pub fresh: bool,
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
        ceil_div(
            self.size.abs() * self.entry as i128,
            PRICE_UNITS_PER_USDC_UNIT * max_leverage as i128,
        )
    }

    pub fn maintenance(self, index: u64, maint_margin_bps: u16) -> i128 {
        ceil_div(
            self.size.abs() * index as i128 * maint_margin_bps as i128,
            PRICE_UNITS_PER_USDC_UNIT * BPS,
        )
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

pub fn worth(trader: &TraderAccount) -> i128 {
    trader.collateral_usdc as i128 + trader.pending_usdc as i128
}

pub fn equity(worth: i128, position: Position, index: u64) -> i128 {
    worth + position.pnl(index)
}

pub fn free_collateral(
    trader: &TraderAccount,
    realized: i128,
    position: Position,
    index: u64,
    max_leverage: u8,
) -> i128 {
    let offset = trader.pending_usdc as i128 + realized + position.pnl(index);
    trader.collateral_usdc as i128 + offset.min(0) - position.initial_margin(max_leverage)
}

pub fn free_with_quote(
    trader: &TraderAccount,
    venue: &VenueState,
    print: Print,
    max_leverage: u8,
) -> i128 {
    let position = Position::of(trader);
    let mut free = free_collateral(trader, 0, position, print.index, max_leverage);
    if let Some(quote) = venue.quote_of(&trader.owner, print.day) {
        for (delta, price) in [
            (quote.bid_size as i128, quote.bid_price),
            (-(quote.ask_size as i128), quote.ask_price),
        ] {
            if delta != 0 {
                let (after, realized) = position.fill(delta, price);
                free = free.min(free_collateral(
                    trader,
                    realized,
                    after,
                    print.index,
                    max_leverage,
                ));
            }
        }
    }
    free
}

fn drop_unbacked_quote(
    venue: &mut VenueState,
    trader: &TraderAccount,
    print: Print,
    max_leverage: u8,
) {
    if free_with_quote(trader, venue, print, max_leverage) < 0 {
        venue.remove(&trader.owner);
    }
}

fn check_leg(
    params: &RiskParams,
    index: u64,
    (old_worth, old): (i128, Position),
    trader: &TraderAccount,
) -> Result<()> {
    let position = Position::of(trader);
    let surplus = |worth: i128, position: Position| {
        equity(worth, position, index) - position.maintenance(index, params.maint_margin_bps)
    };
    let sound = if position.grows_from(old) {
        free_collateral(trader, 0, position, index, params.max_leverage) >= 0
    } else {
        surplus(worth(trader), position) >= 0
            || (equity(worth(trader), position, index) >= 0
                && surplus(worth(trader), position) >= surplus(old_worth, old))
    };
    require!(sound, PerpError::InsufficientCollateral);
    Ok(())
}

pub fn liquidation_index(collateral: u64, position: Position, maint_margin_bps: u16) -> u64 {
    let size = position.size.abs();
    let cost = size * position.entry as i128;
    let cushion = PRICE_UNITS_PER_USDC_UNIT * collateral as i128;
    let (numerator, denominator) = if position.size > 0 {
        (
            (cost - cushion) * BPS,
            size * (BPS - maint_margin_bps as i128),
        )
    } else {
        (
            (cost + cushion) * BPS,
            size * (BPS + maint_margin_bps as i128),
        )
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
}

#[allow(clippy::too_many_arguments)]
pub fn compute_order(
    market: &Market,
    venue: &VenueState,
    print: Print,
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
        require!(print.fresh, PerpError::StaleOraclePrint);
    }

    let slot = venue
        .best(side, size, print.day, &taker.owner)
        .ok_or(PerpError::VenueLiquidityExhausted)?;
    let quote = venue.quotes[slot];
    let (price, _) = quote.hit_by(side);
    let within_limit = match side {
        OrderSide::Buy => price <= limit_price,
        OrderSide::Sell => price >= limit_price,
    };
    require!(within_limit, PerpError::SlippageExceeded);
    require!(
        market.in_band(price, print.index),
        PerpError::PriceBandExceeded
    );

    let (position, realized_pnl) = old.fill(delta, price);
    Ok(Fill {
        slot,
        maker: quote.owner,
        action,
        price,
        notional: notional(size, price),
        fee: fee(size, price, market.params.taker_fee_bps),
        position,
        realized_pnl,
    })
}

impl RiskParams {
    pub fn quote_floor(&self) -> u64 {
        self.min_quote_size.max(MIN_LOT)
    }

    pub fn validate(&self) -> Result<()> {
        let maintenance = self.maint_margin_bps as i128;
        require!(
            self.max_leverage >= 1
                && self.funding_divisor >= 1
                && self.max_print_age_secs > 0
                && (self.price_band_bps as i128) < BPS
                && maintenance * (self.max_leverage as i128) < BPS
                && self.taker_fee_bps as i128 + LIQUIDATION_REWARD_BPS <= maintenance
                && self.funding_cap_bps as i128 <= maintenance,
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

    pub fn print(&self, oracle: &OracleConfig, now: i64) -> Print {
        Print {
            index: self.index(oracle),
            day: oracle.latest_day,
            fresh: now - oracle.latest_published_at <= self.params.max_print_age_secs,
        }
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
        let per_contract = ((twap - index) / self.params.funding_divisor as i128).clamp(-cap, cap);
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

    pub fn sync(&mut self, oracle: &OracleConfig, now: i64) -> Print {
        if let Some(settled) = self.roll(oracle, now) {
            emit!(settled);
        }
        self.print(oracle, now)
    }

    pub fn book(&mut self, trader: &mut TraderAccount, pnl: i128, index: u64) -> u64 {
        let open_loss = (-Position::of(trader).pnl(index)).max(0);
        let pending = trader.pending_usdc as i128 + pnl;
        let paid =
            (open_loss - pending).clamp(-(self.pnl_pool as i128), trader.collateral_usdc as i128);
        trader.collateral_usdc = narrow(trader.collateral_usdc as i128 - paid);
        trader.pending_usdc = narrow((pending + paid).max(0));
        self.pnl_pool = narrow(self.pnl_pool as i128 + paid);
        narrow((-(pending + paid)).max(0))
    }

    pub fn settle(&mut self, trader: &mut TraderAccount, index: u64) {
        let owed = ceil_div(
            Position::of(trader).size * (self.cum_funding - trader.last_cum_funding),
            SIZE_UNIT,
        );
        trader.last_cum_funding = self.cum_funding;
        let unpaid = self.book(trader, -owed, index);
        self.absorb(unpaid);
    }

    pub fn collect(&mut self, amount: u64) {
        let repaid = amount.min(self.deficit);
        self.deficit -= repaid;
        self.pnl_pool += repaid;
        self.insurance_balance += amount - repaid;
        self.close_only = self.deficit > 0;
    }

    pub fn absorb(&mut self, shortfall: u64) -> bool {
        let covered = shortfall.min(self.insurance_balance);
        self.insurance_balance -= covered;
        self.pnl_pool += covered;
        self.deficit += shortfall - covered;
        let exhausted = self.deficit > 0 && !self.close_only;
        self.close_only = self.deficit > 0;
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

    fn apply_open_interest(&mut self, delta: i128, index: u64) -> Result<()> {
        self.open_interest = narrow(self.open_interest as i128 + delta);
        require!(
            delta <= 0 || notional(self.open_interest, index) <= self.params.oi_cap_usdc,
            PerpError::OiCapExceeded
        );
        Ok(())
    }

    pub fn set_params(
        &mut self,
        venue: &mut VenueState,
        oracle: &OracleConfig,
        now: i64,
        params: RiskParams,
    ) -> Result<()> {
        params.validate()?;
        let print = self.sync(oracle, now);
        self.params = params;
        venue.quotes = Default::default();
        self.refresh_mark(venue, print.day);
        Ok(())
    }

    pub fn deposit(
        &mut self,
        oracle: &OracleConfig,
        now: i64,
        trader: &mut TraderAccount,
        amount: u64,
    ) {
        let print = self.sync(oracle, now);
        self.settle(trader, print.index);
        trader.collateral_usdc += amount;
        emit!(CollateralChanged {
            market_id: self.market_id,
            trader: trader.owner,
            is_deposit: true,
            amount,
            new_collateral: trader.collateral_usdc,
            ts: now,
        });
    }

    pub fn withdraw(
        &mut self,
        venue: &VenueState,
        oracle: &OracleConfig,
        now: i64,
        trader: &mut TraderAccount,
        amount: u64,
    ) -> Result<()> {
        let print = self.sync(oracle, now);
        self.settle(trader, print.index);
        let exposed =
            trader.side != Side::Flat || venue.quote_of(&trader.owner, print.day).is_some();
        require!(print.fresh || !exposed, PerpError::StaleOraclePrint);
        let free = free_with_quote(trader, venue, print, self.params.max_leverage);
        require!(
            amount > 0 && amount as i128 <= free,
            PerpError::WithdrawalLimitExceeded
        );
        trader.collateral_usdc -= amount;
        emit!(CollateralChanged {
            market_id: self.market_id,
            trader: trader.owner,
            is_deposit: false,
            amount,
            new_collateral: trader.collateral_usdc,
            ts: now,
        });
        Ok(())
    }

    pub fn post_quote(
        &mut self,
        venue: &mut VenueState,
        oracle: &OracleConfig,
        now: i64,
        trader: &mut TraderAccount,
        (bid_price, bid_size): (u64, u64),
        (ask_price, ask_size): (u64, u64),
    ) -> Result<()> {
        let print = self.sync(oracle, now);
        self.settle(trader, print.index);
        require!(bid_size > 0 || ask_size > 0, PerpError::InvalidQuote);
        require!(
            bid_size == 0 || ask_size == 0 || bid_price < ask_price,
            PerpError::InvalidQuote
        );
        for (price, size) in [(bid_price, bid_size), (ask_price, ask_size)] {
            if size == 0 {
                continue;
            }
            require!(size >= self.params.quote_floor(), PerpError::InvalidQuote);
            require!(
                self.in_band(price, print.index),
                PerpError::PriceBandExceeded
            );
        }
        venue.post(Quote {
            owner: trader.owner,
            bid_price,
            bid_size,
            ask_price,
            ask_size,
            day: print.day,
            seq: 0,
        })?;
        require!(
            free_with_quote(trader, venue, print, self.params.max_leverage) >= 0,
            PerpError::InsufficientCollateral
        );
        self.refresh_mark(venue, print.day);
        Ok(())
    }

    pub fn cancel_quote(
        &mut self,
        venue: &mut VenueState,
        oracle: &OracleConfig,
        now: i64,
        trader: &mut TraderAccount,
        signer: &Pubkey,
    ) -> Result<()> {
        let print = self.sync(oracle, now);
        self.settle(trader, print.index);
        let removable = *signer == trader.owner
            || venue.quote_of(&trader.owner, print.day).is_none()
            || free_with_quote(trader, venue, print, self.params.max_leverage) < 0;
        require!(removable, PerpError::QuoteStillBacked);
        require!(venue.remove(&trader.owner), PerpError::QuoteNotFound);
        self.refresh_mark(venue, print.day);
        Ok(())
    }

    pub fn fill_taker(
        &mut self,
        taker: &mut TraderAccount,
        fill: &Fill,
        index: u64,
        now: i64,
    ) -> Result<()> {
        let before = (worth(taker), Position::of(taker));
        fill.position.store(taker, now);
        let unpaid = self.book(taker, fill.realized_pnl, index);
        require!(
            unpaid == 0 && taker.collateral_usdc >= fill.fee,
            PerpError::InsufficientCollateral
        );
        taker.collateral_usdc -= fill.fee;
        self.collect(fill.fee);
        check_leg(&self.params, index, before, taker)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn place_order(
        &mut self,
        venue: &mut VenueState,
        oracle: &OracleConfig,
        now: i64,
        taker: &mut TraderAccount,
        maker: &mut TraderAccount,
        side: OrderSide,
        size: u64,
        limit_price: u64,
        reduce_only: bool,
    ) -> Result<Fill> {
        let print = self.sync(oracle, now);
        self.settle(taker, print.index);
        self.settle(maker, print.index);
        let params = self.params;
        let fill = compute_order(
            self,
            venue,
            print,
            taker,
            side,
            size,
            limit_price,
            reduce_only,
        )?;
        require_keys_eq!(maker.owner, fill.maker, PerpError::WrongMaker);
        require!(
            free_with_quote(maker, venue, print, params.max_leverage) >= 0,
            PerpError::InsufficientCollateral
        );

        let delta = signed(side, size);
        let (taker_old, maker_old) = (Position::of(taker), Position::of(maker));
        let (maker_position, maker_pnl) = maker_old.fill(-delta, fill.price);
        maker_position.store(maker, now);
        require!(
            self.book(maker, maker_pnl, print.index) == 0,
            PerpError::InsufficientCollateral
        );
        self.fill_taker(taker, &fill, print.index, now)?;
        self.book(maker, 0, print.index);
        venue.consume(fill.slot, side, size, params.quote_floor());
        drop_unbacked_quote(venue, taker, print, params.max_leverage);
        drop_unbacked_quote(venue, maker, print, params.max_leverage);
        self.apply_open_interest(
            fill.position.long_size() + maker_position.long_size()
                - taker_old.long_size()
                - maker_old.long_size(),
            print.index,
        )?;
        self.refresh_mark(venue, print.day);

        emit!(TradeFilled {
            market_id: self.market_id,
            trader: taker.owner,
            side,
            action: fill.action,
            size,
            fill_price: fill.price,
            post_mark_price: self.mark_price,
            notional: fill.notional,
            fee: fill.fee,
            realized_pnl: fill.realized_pnl as i64,
            ts: now,
        });
        emit!(TradeFilled {
            market_id: self.market_id,
            trader: maker.owner,
            side: match side {
                OrderSide::Buy => OrderSide::Sell,
                OrderSide::Sell => OrderSide::Buy,
            },
            action: maker_old.action(-delta).unwrap_or_default(),
            size,
            fill_price: fill.price,
            post_mark_price: self.mark_price,
            notional: fill.notional,
            fee: 0,
            realized_pnl: maker_pnl as i64,
            ts: now,
        });
        Ok(fill)
    }

    pub fn liquidate(
        &mut self,
        venue: &mut VenueState,
        oracle: &OracleConfig,
        now: i64,
        liquidator: &mut TraderAccount,
        target: &mut TraderAccount,
    ) -> Result<()> {
        let print = self.sync(oracle, now);
        self.settle(liquidator, print.index);
        self.settle(target, print.index);
        require_keys_neq!(target.owner, liquidator.owner, PerpError::NotLiquidatable);
        let params = self.params;

        let position = Position::of(target);
        let left = equity(worth(target), position, print.index);
        require!(
            position.size != 0 && left < position.maintenance(print.index, params.maint_margin_bps),
            PerpError::NotLiquidatable
        );
        let reward =
            (position.notional(print.index) * LIQUIDATION_REWARD_BPS / BPS).min(left.max(0));
        let side = target.side;
        Position::default().store(target, now);
        let shortfall = self.book(target, position.pnl(print.index) - reward, print.index);
        let close_only_triggered = self.absorb(shortfall);

        let held = Position::of(liquidator);
        let (taken, pnl) = held.fill(position.size, print.index);
        taken.store(liquidator, now);
        require!(
            self.book(liquidator, pnl + reward, print.index) == 0
                && free_collateral(liquidator, 0, taken, print.index, params.max_leverage) >= 0,
            PerpError::InsufficientCollateral
        );
        venue.remove(&target.owner);
        drop_unbacked_quote(venue, liquidator, print, params.max_leverage);
        self.apply_open_interest(
            taken.long_size() - held.long_size() - position.long_size(),
            print.index,
        )?;
        self.refresh_mark(venue, print.day);

        emit!(PositionLiquidated {
            market_id: self.market_id,
            trader: target.owner,
            liquidator: liquidator.owner,
            side,
            size: narrow(position.size.abs()),
            index_price: print.index,
            exit_price: print.index,
            reward: narrow(reward),
            shortfall,
            close_only_triggered,
            ts: now,
        });
        Ok(())
    }
}
