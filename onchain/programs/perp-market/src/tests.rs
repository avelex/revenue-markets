use crate::engine::*;
use crate::state::*;
use anchor_lang::prelude::*;
use oracle_print::OracleConfig;
use OrderSide::{Buy, Sell};

const USDC: u64 = 1_000_000;
const CONTRACT: u64 = 1_000_000;
const DAY: i64 = 86_400;
const START: i64 = 1_800_000_000;

fn p(hundredths: u64) -> u64 {
    hundredths * 100
}

fn params() -> RiskParams {
    RiskParams {
        max_leverage: 2,
        maint_margin_bps: 500,
        oi_cap_usdc: 1_000_000 * USDC,
        price_band_bps: 1_000,
        taker_fee_bps: 10,
        funding_cap_bps: 200,
        funding_divisor: 1,
        min_quote_size: CONTRACT,
        max_print_age_secs: 2 * DAY,
    }
}

fn leveraged() -> RiskParams {
    RiskParams {
        max_leverage: 5,
        ..params()
    }
}

#[track_caller]
fn rejected<T>(result: Result<T>, expected: PerpError) {
    match result {
        Err(Error::AnchorError(error)) => assert_eq!(
            error.error_code_number,
            u32::from(expected),
            "{}",
            error.error_msg
        ),
        Err(_) => panic!("unexpected kind of error"),
        Ok(_) => panic!("accepted"),
    }
}

#[derive(Clone)]
struct World {
    market: Market,
    venue: VenueState,
    oracle: OracleConfig,
    traders: Vec<TraderAccount>,
    vault: u64,
    now: i64,
    slack: i128,
}

impl World {
    fn new(params: RiskParams, index: u64, deposits: &[u64]) -> Self {
        params.validate().unwrap();
        let mut oracle = OracleConfig {
            latest_day: 20_000,
            latest_published_at: START,
            ..Default::default()
        };
        oracle.latest_indexes[0] = index as u32;
        let mut world = World {
            market: Market {
                sector_count: 1,
                params,
                mark_price: index,
                last_mark_ts: START,
                last_funding_day: oracle.latest_day,
                ..Default::default()
            },
            venue: VenueState::default(),
            oracle,
            traders: (0..deposits.len())
                .map(|who| TraderAccount {
                    owner: Pubkey::new_from_array([who as u8 + 1; 32]),
                    ..Default::default()
                })
                .collect(),
            vault: 0,
            now: START,
            slack: deposits.len() as i128,
        };
        for (who, amount) in deposits.iter().enumerate() {
            world.deposit(who, *amount);
        }
        world
    }

    fn attempt<T>(&mut self, op: impl FnOnce(&mut Self) -> Result<T>) -> Result<T> {
        let saved = self.clone();
        let result = op(self);
        if result.is_err() {
            *self = saved;
        }
        result
    }

    fn print(&mut self, index: u64) {
        self.oracle.latest_day += 1;
        self.oracle.latest_published_at = self.now;
        self.oracle.latest_indexes[0] = index as u32;
        self.slack += self.traders.len() as i128;
    }

    fn fund(&mut self, amount: u64) {
        self.market.collect(amount);
        self.vault += amount;
    }

    fn deposit(&mut self, who: usize, amount: u64) {
        self.market
            .deposit(&self.oracle, self.now, &mut self.traders[who], amount);
        self.vault += amount;
    }

    fn withdraw(&mut self, who: usize, amount: u64) -> Result<()> {
        self.attempt(|w| {
            w.market
                .withdraw(&w.venue, &w.oracle, w.now, &mut w.traders[who], amount)?;
            w.vault -= amount;
            Ok(())
        })
    }

    fn settle(&mut self, who: usize) {
        let print = self.market.sync(&self.oracle, self.now);
        self.market.settle(&mut self.traders[who], print.index);
    }

    fn quote(&mut self, who: usize, bid: (u64, u64), ask: (u64, u64)) -> Result<()> {
        self.attempt(|w| {
            w.market.post_quote(
                &mut w.venue,
                &w.oracle,
                w.now,
                &mut w.traders[who],
                bid,
                ask,
            )
        })
    }

    fn cancel(&mut self, who: usize, signer: usize) -> Result<()> {
        let signer = self.traders[signer].owner;
        self.attempt(|w| {
            w.market
                .cancel_quote(&mut w.venue, &w.oracle, w.now, &mut w.traders[who], &signer)
        })
    }

    fn order(
        &mut self,
        taker: usize,
        maker: usize,
        side: OrderSide,
        size: u64,
        limit: u64,
        reduce_only: bool,
    ) -> Result<Fill> {
        self.attempt(|w| {
            let [t, m] = w.traders.get_disjoint_mut([taker, maker]).unwrap();
            let fill = w.market.place_order(
                &mut w.venue,
                &w.oracle,
                w.now,
                t,
                m,
                side,
                size,
                limit,
                reduce_only,
            )?;
            w.slack += (t.size + m.size) as i128 / 10 + 4;
            Ok(fill)
        })
    }

    fn buy(&mut self, taker: usize, maker: usize, size: u64) -> Result<Fill> {
        self.order(taker, maker, Buy, size, u64::MAX, false)
    }

    fn sell(&mut self, taker: usize, maker: usize, size: u64) -> Result<Fill> {
        self.order(taker, maker, Sell, size, 0, false)
    }

    fn liquidate(&mut self, liquidator: usize, target: usize) -> Result<()> {
        self.attempt(|w| {
            let [l, t] = w.traders.get_disjoint_mut([liquidator, target]).unwrap();
            w.market.liquidate(&mut w.venue, &w.oracle, w.now, l, t)?;
            w.slack += l.size as i128 / 10 + 4;
            Ok(())
        })
    }

    fn position(&self, who: usize) -> (Side, u64, u64) {
        let trader = &self.traders[who];
        (trader.side, trader.size, trader.entry_price)
    }

    fn collateral(&self, who: usize) -> u64 {
        narrow(worth(&self.traders[who]))
    }

    fn pending(&self, who: usize) -> u64 {
        self.traders[who].pending_usdc
    }

    fn ask_left(&self, who: usize) -> Option<u64> {
        self.venue
            .quote_of(&self.traders[who].owner, self.oracle.latest_day)
            .map(|quote| quote.ask_size)
    }

    fn check(&self) {
        let mut w = self.clone();
        let print = w.market.sync(&w.oracle, w.now);
        let (mut longs, mut shorts, mut owed, mut cash) = (0, 0, 0, 0);
        for trader in w.traders.iter_mut() {
            w.market.settle(trader, print.index);
            match trader.side {
                Side::Long => longs += trader.size,
                Side::Short => shorts += trader.size,
                Side::Flat => {}
            }
            owed += equity(worth(trader), Position::of(trader), print.index);
            cash += trader.collateral_usdc;
        }
        let market = &w.market;
        assert_eq!(
            (longs, shorts),
            (market.open_interest, market.open_interest)
        );
        assert_eq!(market.close_only, market.deficit > 0);
        assert_eq!(w.vault, cash + market.insurance_balance + market.pnl_pool);
        let dust =
            w.vault as i128 + market.deficit as i128 - market.insurance_balance as i128 - owed;
        assert!(
            (0..=w.slack).contains(&dust),
            "dust {dust} outside 0..={}",
            w.slack
        );

        let (mut waiting, mut unbacked) = (0, 0);
        for trader in w.traders.iter_mut() {
            w.market.settle(trader, print.index);
            let spare = trader.pending_usdc as i128 + Position::of(trader).pnl(print.index).min(0);
            assert!(spare >= 0 || trader.collateral_usdc == 0);
            waiting += spare.max(0);
            unbacked += (-spare).max(0);
        }
        assert!(
            (waiting == 0 || w.market.pnl_pool == 0)
                && waiting <= w.market.deficit as i128 + unbacked,
            "{waiting} waits with {} in the pool and {unbacked} unbacked",
            w.market.pnl_pool
        );
    }
}

#[test]
fn order_needs_initial_margin_plus_the_loss_at_the_index() {
    let needed = 9_768_500_000;
    let mut w = World::new(params(), p(180), &[needed - 1, 100_000 * USDC]);
    w.quote(1, (0, 0), (p(185), 10 * CONTRACT)).unwrap();
    rejected(
        w.buy(0, 1, 10 * CONTRACT),
        PerpError::InsufficientCollateral,
    );
    w.deposit(0, 1);
    let fill = w.buy(0, 1, 10 * CONTRACT).unwrap();
    assert_eq!(
        (fill.price, fill.notional, fill.fee),
        (p(185), 18_500 * USDC, 18_500_000)
    );
    assert_eq!(w.position(0), (Side::Long, 10 * CONTRACT, p(185)));
    assert_eq!(w.position(1), (Side::Short, 10 * CONTRACT, p(185)));
    assert_eq!(w.collateral(0), 9_750 * USDC);
    assert_eq!(
        (w.market.open_interest, w.market.insurance_balance),
        (10 * CONTRACT, 18_500_000)
    );
    w.check();
}

#[test]
fn withdrawal_keeps_initial_margin_and_ignores_profit() {
    let mut w = World::new(
        params(),
        p(185),
        &[12_018_500_000, 100_000 * USDC, 12_000 * USDC],
    );
    w.quote(1, (0, 0), (p(185), 10 * CONTRACT)).unwrap();
    w.buy(0, 1, 10 * CONTRACT).unwrap();
    assert_eq!(w.collateral(0), 12_000 * USDC);

    let mut down = w.clone();
    down.print(p(180));
    rejected(
        down.withdraw(0, 2_250 * USDC + 1),
        PerpError::WithdrawalLimitExceeded,
    );
    down.withdraw(0, 2_250 * USDC).unwrap();
    assert_eq!(down.pending(0), 500 * USDC);
    down.check();

    let mut up = w.clone();
    up.print(p(200));
    rejected(
        up.withdraw(0, 2_750 * USDC + 1),
        PerpError::WithdrawalLimitExceeded,
    );
    up.withdraw(0, 2_750 * USDC).unwrap();

    w.quote(2, (p(185), 10 * CONTRACT), (0, 0)).unwrap();
    rejected(w.withdraw(2, 0), PerpError::WithdrawalLimitExceeded);
    rejected(
        w.withdraw(2, 2_750 * USDC + 1),
        PerpError::WithdrawalLimitExceeded,
    );
    w.withdraw(2, 2_750 * USDC).unwrap();
}

#[test]
fn quote_admission() {
    let mut w = World::new(
        params(),
        p(3_100),
        &[10_000 * USDC, 1_000_000 * USDC, 1_000_000 * USDC],
    );
    rejected(w.quote(0, (0, 0), (0, 0)), PerpError::InvalidQuote);
    rejected(
        w.quote(0, (p(3_100), CONTRACT), (p(3_100), CONTRACT)),
        PerpError::InvalidQuote,
    );
    rejected(
        w.quote(0, (p(3_100), CONTRACT / 2), (0, 0)),
        PerpError::InvalidQuote,
    );
    rejected(
        w.quote(0, (p(3_100), 10 * CONTRACT), (0, 0)),
        PerpError::InsufficientCollateral,
    );
    w.quote(1, (0, 0), (p(3_150), 5 * CONTRACT)).unwrap();
    rejected(
        w.quote(2, (p(3_150), CONTRACT), (0, 0)),
        PerpError::QuoteCrossesBook,
    );
    w.quote(2, (p(3_149), CONTRACT), (0, 0)).unwrap();
    w.quote(2, (0, 0), (p(3_151), CONTRACT)).unwrap();
    assert!(w
        .venue
        .best(Sell, CONTRACT, w.oracle.latest_day, &Pubkey::default())
        .is_none());

    let mut band = World::new(params(), p(200), &[1_000_000 * USDC]);
    rejected(
        band.quote(0, (0, 0), (p(225), CONTRACT)),
        PerpError::PriceBandExceeded,
    );
    band.quote(0, (0, 0), (p(220), CONTRACT)).unwrap();

    let mut above = World::new(params(), p(180), &[9_750 * USDC - 1]);
    rejected(
        above.quote(0, (p(185), 10 * CONTRACT), (0, 0)),
        PerpError::InsufficientCollateral,
    );
    above.deposit(0, 1);
    above.quote(0, (p(185), 10 * CONTRACT), (0, 0)).unwrap();
}

#[test]
fn book_holds_eight_quotes_until_the_print() {
    let two_sided = ((p(190), CONTRACT), (p(210), CONTRACT));
    let mut w = World::new(params(), p(200), &[100_000 * USDC; 9]);
    for who in 0..8 {
        w.quote(who, two_sided.0, two_sided.1).unwrap();
    }
    rejected(w.quote(8, two_sided.0, two_sided.1), PerpError::BookFull);
    rejected(w.cancel(0, 8), PerpError::QuoteStillBacked);
    w.traders[0].collateral_usdc = 0;
    w.cancel(0, 8).unwrap();
    w.quote(8, two_sided.0, two_sided.1).unwrap();

    w.now += DAY;
    w.print(p(200));
    rejected(w.buy(8, 1, CONTRACT), PerpError::VenueLiquidityExhausted);
    w.cancel(1, 8).unwrap();
    rejected(w.cancel(1, 1), PerpError::QuoteNotFound);
    w.quote(8, two_sided.0, two_sided.1).unwrap();
    assert_eq!(w.market.cum_funding, 0);
}

#[test]
fn quote_is_either_fillable_or_removable_by_anyone() {
    let mut w = World::new(
        params(),
        p(185),
        &[100_000 * USDC, 9_250 * USDC, 100_000 * USDC],
    );
    w.quote(1, (p(185), 10 * CONTRACT), (0, 0)).unwrap();
    rejected(w.cancel(1, 2), PerpError::QuoteStillBacked);
    w.sell(0, 1, 3 * CONTRACT).unwrap();
    w.check();

    w.traders[1].collateral_usdc -= 1;
    rejected(w.sell(0, 1, CONTRACT), PerpError::InsufficientCollateral);
    w.cancel(1, 2).unwrap();
}

#[test]
fn order_fills_one_covering_quote_in_full() {
    let mut w = World::new(params(), p(3_150), &[1_000_000 * USDC; 3]);
    w.quote(1, (0, 0), (p(3_150), 2 * CONTRACT)).unwrap();
    w.quote(2, (0, 0), (p(3_160), 5 * CONTRACT)).unwrap();
    rejected(
        w.order(0, 2, Buy, 3 * CONTRACT, p(3_155), false),
        PerpError::SlippageExceeded,
    );
    rejected(w.buy(0, 1, 3 * CONTRACT), PerpError::WrongMaker);
    rejected(
        w.buy(0, 2, 6 * CONTRACT),
        PerpError::VenueLiquidityExhausted,
    );
    rejected(
        w.buy(2, 1, 3 * CONTRACT),
        PerpError::VenueLiquidityExhausted,
    );
    rejected(w.buy(0, 2, MIN_LOT - 1), PerpError::BelowMinLot);
    rejected(
        w.order(0, 2, Buy, 3 * CONTRACT, u64::MAX, true),
        PerpError::ReduceOnlyViolation,
    );

    assert_eq!(w.buy(0, 2, 3 * CONTRACT).unwrap().price, p(3_160));
    assert_eq!(
        (w.ask_left(1), w.ask_left(2)),
        (Some(2 * CONTRACT), Some(2 * CONTRACT))
    );
    assert_eq!(w.buy(0, 1, 3 * CONTRACT / 2).unwrap().price, p(3_150));
    assert_eq!(w.ask_left(1), None);
    rejected(w.sell(0, 2, 5 * CONTRACT), PerpError::PositionFlipRejected);
    w.check();
}

#[test]
fn quote_can_flip_its_maker_and_open_interest_stays_matched() {
    let mut w = World::new(params(), p(185), &[1_000_000 * USDC; 3]);
    w.quote(2, (0, 0), (p(180), 2 * CONTRACT)).unwrap();
    w.buy(1, 2, 2 * CONTRACT).unwrap();
    w.quote(1, (0, 0), (p(200), 5 * CONTRACT)).unwrap();
    let before = w.collateral(1);
    w.buy(0, 1, 5 * CONTRACT).unwrap();
    assert_eq!(w.position(1), (Side::Short, 3 * CONTRACT, p(200)));
    assert_eq!(w.collateral(1) - before, 400 * USDC);
    assert_eq!(w.market.open_interest, 5 * CONTRACT);

    w.quote(2, (p(185), 2 * CONTRACT), (0, 0)).unwrap();
    w.sell(0, 2, 2 * CONTRACT).unwrap();
    assert_eq!(w.position(2), (Side::Flat, 0, 0));
    assert_eq!(w.market.open_interest, 3 * CONTRACT);
    w.check();
}

fn funded(divisor: u8, bid: u64, ask: u64) -> World {
    let params = RiskParams {
        funding_divisor: divisor,
        ..params()
    };
    let mut w = World::new(params, p(185), &[100_000 * USDC; 2]);
    w.quote(1, (bid, 10 * CONTRACT), (ask, 20 * CONTRACT))
        .unwrap();
    w.buy(0, 1, 10 * CONTRACT).unwrap();
    w.now += DAY;
    w.print(p(185));
    w
}

#[test]
fn funding_moves_the_capped_premium_from_longs_to_shorts() {
    for (mut w, paid) in [
        (funded(1, p(188), p(192)), 370 * USDC),
        (funded(7, p(190), p(194)), 100 * USDC),
    ] {
        let before = (w.collateral(0), w.collateral(1), w.market.insurance_balance);
        w.deposit(0, 0);
        w.deposit(1, 0);
        assert_eq!(before.0 - w.collateral(0), paid);
        assert_eq!(w.collateral(1) - before.1, paid);
        assert_eq!(w.market.insurance_balance, before.2);
        assert!(w.market.roll(&w.oracle, w.now).is_none());
        w.check();
    }
}

#[test]
fn funding_average_counts_two_sided_time_only() {
    let mut w = World::new(params(), p(185), &[100_000 * USDC; 2]);
    w.quote(1, (0, 0), (p(195), 10 * CONTRACT)).unwrap();
    w.now += DAY;
    w.print(p(185));
    w.deposit(0, 0);
    assert_eq!(w.market.cum_funding, 0);

    w.quote(1, (p(184), CONTRACT), (p(186), CONTRACT)).unwrap();
    w.now += DAY - 60;
    w.quote(1, (p(194), CONTRACT), (p(196), CONTRACT)).unwrap();
    w.now += 60;
    w.print(p(185));
    w.deposit(0, 0);
    assert!((1..100_000).contains(&w.market.cum_funding));
}

fn underwater(index: u64, insurance: u64) -> World {
    let mut w = World::new(
        leveraged(),
        p(120),
        &[2_412 * USDC, 100_000 * USDC, 100_000 * USDC, 100 * USDC],
    );
    w.quote(1, (0, 0), (p(120), 10 * CONTRACT)).unwrap();
    w.buy(0, 1, 10 * CONTRACT).unwrap();
    w.fund(insurance - 12 * USDC);
    w.now += DAY;
    w.print(index);
    w
}

#[test]
fn liquidation_hands_the_position_over_and_leaves_the_rest_to_the_trader() {
    let mut w = underwater(p(100), 12 * USDC);
    let (mut twin, mut own) = (w.traders[0].clone(), w.traders[0].clone());
    rejected(
        w.market
            .clone()
            .liquidate(&mut w.venue.clone(), &w.oracle, w.now, &mut twin, &mut own),
        PerpError::NotLiquidatable,
    );
    rejected(w.liquidate(2, 1), PerpError::NotLiquidatable);
    rejected(w.liquidate(3, 0), PerpError::InsufficientCollateral);

    let mut opposite = w.clone();
    opposite.liquidate(1, 0).unwrap();
    assert_eq!(opposite.position(1), (Side::Flat, 0, 0));
    assert_eq!(opposite.collateral(1), 102_100 * USDC);
    assert_eq!(opposite.market.open_interest, 0);
    opposite.check();

    w.liquidate(2, 0).unwrap();
    assert_eq!(w.position(2), (Side::Long, 10 * CONTRACT, p(100)));
    assert_eq!(w.position(0), (Side::Flat, 0, 0));
    assert_eq!(
        (w.collateral(2), w.collateral(0)),
        (100_100 * USDC, 300 * USDC)
    );
    assert_eq!(
        (w.market.open_interest, w.market.insurance_balance),
        (10 * CONTRACT, 12 * USDC)
    );
    w.withdraw(0, 300 * USDC).unwrap();
    w.check();
}

#[test]
fn shortfall_is_recorded_and_repaid_before_the_market_reopens() {
    let mut covered = underwater(p(94), 1_000 * USDC);
    covered.liquidate(2, 0).unwrap();
    assert_eq!(
        (covered.collateral(0), covered.collateral(2)),
        (0, 100_000 * USDC)
    );
    assert_eq!(
        (covered.market.insurance_balance, covered.market.deficit),
        (800 * USDC, 0)
    );
    covered.check();

    let mut w = underwater(p(94), 50 * USDC);
    w.liquidate(2, 0).unwrap();
    assert_eq!(
        (
            w.market.insurance_balance,
            w.market.deficit,
            w.market.close_only
        ),
        (0, 150 * USDC, true)
    );
    w.fund(USDC);
    assert_eq!((w.market.deficit, w.market.close_only), (149 * USDC, true));

    w.quote(1, (p(93), 5 * CONTRACT), (p(95), 5 * CONTRACT))
        .unwrap();
    rejected(w.buy(3, 1, CONTRACT / 10), PerpError::MarketCloseOnly);
    w.sell(2, 1, 5 * CONTRACT).unwrap();
    assert_eq!(w.market.deficit, 149 * USDC - 4_650_000);

    w.fund(200 * USDC);
    assert_eq!(
        (
            w.market.insurance_balance,
            w.market.deficit,
            w.market.close_only
        ),
        (55_650_000, 0, false)
    );
    w.buy(3, 1, CONTRACT / 10).unwrap();
    w.check();
}

#[test]
fn gain_is_paid_only_from_collected_losses() {
    let mut w = World::new(
        leveraged(),
        p(100),
        &[
            201 * USDC,
            200 * USDC,
            10_000 * USDC,
            500 * USDC,
            10_000 * USDC,
        ],
    );
    w.quote(1, (0, 0), (p(100), CONTRACT)).unwrap();
    w.buy(0, 1, CONTRACT).unwrap();
    w.now += DAY;
    w.print(p(125));
    w.quote(2, (p(125), CONTRACT), (0, 0)).unwrap();
    w.sell(0, 2, CONTRACT).unwrap();
    assert_eq!((w.collateral(0), w.pending(0)), (448_750_000, 250 * USDC));
    rejected(
        w.withdraw(0, 198_750_001),
        PerpError::WithdrawalLimitExceeded,
    );
    w.withdraw(3, 500 * USDC).unwrap();
    w.check();

    w.settle(1);
    w.settle(0);
    assert_eq!((w.pending(0), w.market.pnl_pool), (50 * USDC, 0));
    w.liquidate(4, 1).unwrap();
    w.settle(0);
    assert_eq!((w.pending(0), w.market.deficit), (47_750_000, 47_750_000));
    w.check();

    w.fund(47_750_000);
    w.settle(0);
    assert_eq!(w.pending(0), 0);
    w.withdraw(0, 448_750_000).unwrap();
    w.check();
}

fn holder(collateral: u64, entry: u64) -> World {
    let mut w = World::new(leveraged(), p(100), &[0, 100_000 * USDC, 100_000 * USDC]);
    let long = &mut w.traders[0];
    (long.collateral_usdc, long.side, long.size, long.entry_price) =
        (collateral, Side::Long, CONTRACT, entry);
    let short = &mut w.traders[1];
    (short.side, short.size, short.entry_price) = (Side::Short, CONTRACT, entry);
    w.market.open_interest = CONTRACT;
    w.vault += collateral;
    w
}

#[test]
fn reducing_fill_must_not_endanger_what_remains() {
    let mut healthy = holder(60 * USDC, p(100));
    healthy.quote(2, (p(90), CONTRACT), (0, 0)).unwrap();
    rejected(
        healthy.sell(0, 2, CONTRACT / 2),
        PerpError::InsufficientCollateral,
    );

    let mut below = holder(40 * USDC, p(100));
    below.quote(2, (p(100), CONTRACT), (0, 0)).unwrap();
    below.sell(0, 2, CONTRACT / 2).unwrap();
    below.check();

    let mut failing = holder(110 * USDC, p(110));
    failing.quote(2, (p(96), CONTRACT), (0, 0)).unwrap();
    rejected(
        failing.sell(0, 2, CONTRACT / 2),
        PerpError::InsufficientCollateral,
    );
    failing.quote(2, (p(100), CONTRACT), (0, 0)).unwrap();
    failing.sell(0, 2, CONTRACT / 2).unwrap();
    failing.check();
}

#[test]
fn stale_print_and_pause_block_openings_only() {
    let mut w = World::new(params(), p(185), &[100_000 * USDC; 4]);
    w.quote(1, (p(184), 10 * CONTRACT), (p(186), 10 * CONTRACT))
        .unwrap();
    w.quote(3, (p(183), CONTRACT), (0, 0)).unwrap();
    w.buy(0, 1, 2 * CONTRACT).unwrap();

    w.market.paused = true;
    rejected(w.buy(2, 1, CONTRACT), PerpError::MarketPaused);
    w.sell(0, 1, CONTRACT).unwrap();
    w.market.paused = false;

    w.now += 2 * DAY + 1;
    rejected(w.buy(2, 1, CONTRACT), PerpError::StaleOraclePrint);
    rejected(w.withdraw(0, USDC), PerpError::StaleOraclePrint);
    rejected(w.withdraw(3, USDC), PerpError::StaleOraclePrint);
    w.withdraw(2, 100_000 * USDC).unwrap();
    w.sell(0, 1, CONTRACT).unwrap();
    w.withdraw(0, USDC).unwrap();
    w.print(p(185));
    w.withdraw(3, USDC).unwrap();
    w.check();
}

#[test]
fn parameters_are_bounded_and_a_change_clears_the_book() {
    let ok = params();
    for bad in [
        RiskParams {
            max_leverage: 0,
            ..ok
        },
        RiskParams {
            max_leverage: 10,
            maint_margin_bps: 2_000,
            ..ok
        },
        RiskParams {
            max_leverage: 20,
            ..ok
        },
        RiskParams {
            funding_cap_bps: 600,
            ..ok
        },
        RiskParams {
            taker_fee_bps: 401,
            ..ok
        },
        RiskParams {
            funding_divisor: 0,
            ..ok
        },
        RiskParams {
            price_band_bps: 10_000,
            ..ok
        },
        RiskParams {
            max_print_age_secs: 0,
            ..ok
        },
    ] {
        rejected(bad.validate(), PerpError::InvalidParams);
    }
    RiskParams {
        taker_fee_bps: 400,
        ..ok
    }
    .validate()
    .unwrap();

    let mut w = World::new(ok, p(200), &[100_000 * USDC; 3]);
    w.quote(1, (0, 0), (p(188), CONTRACT)).unwrap();
    w.quote(2, (0, 0), (p(198), CONTRACT)).unwrap();
    let tight = RiskParams {
        price_band_bps: 500,
        ..ok
    };
    w.market
        .set_params(&mut w.venue, &w.oracle, w.now, tight)
        .unwrap();
    rejected(w.buy(0, 1, CONTRACT), PerpError::VenueLiquidityExhausted);
    rejected(
        w.quote(1, (0, 0), (p(188), CONTRACT)),
        PerpError::PriceBandExceeded,
    );
    w.quote(2, (0, 0), (p(198), CONTRACT)).unwrap();
    w.buy(0, 2, CONTRACT).unwrap();
}

#[test]
fn open_interest_stops_at_the_cap() {
    let capped = RiskParams {
        oi_cap_usdc: 10_000 * USDC,
        ..params()
    };
    let mut w = World::new(capped, p(200), &[100_000 * USDC; 2]);
    w.quote(1, (0, 0), (p(200), 10 * CONTRACT)).unwrap();
    w.buy(0, 1, 5 * CONTRACT).unwrap();
    rejected(w.buy(0, 1, CONTRACT), PerpError::OiCapExceeded);
    w.check();
}

#[test]
fn requirements_round_up_from_the_exact_notional() {
    let dust = Position {
        size: 10_001,
        entry: 1,
    };
    assert_eq!(notional(10_001, 1), 1_000);
    assert_eq!(dust.initial_margin(2), 501);
    assert_eq!(dust.maintenance(1, 500), 51);
    assert_eq!(fee(10_001, 1, 10), 2);
    assert_eq!(Position { size: 3, entry: 10 }.fill(1, 11).0.entry, 11);
    assert_eq!(
        Position {
            size: -3,
            entry: 10
        }
        .fill(-1, 11)
        .0
        .entry,
        10
    );
    assert_eq!(Position { size: 3, entry: 10 }.pnl(9), -1);
    assert_eq!(
        Position {
            size: -3,
            entry: 10
        }
        .pnl(9),
        0
    );
}

#[test]
fn account_layout_is_pinned() {
    assert_eq!(
        (
            Market::INIT_SPACE,
            TraderAccount::INIT_SPACE,
            VenueState::INIT_SPACE
        ),
        (261, 178, 649)
    );
}

struct Rng(u64);

impl Rng {
    fn below(&mut self, bound: u64) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0 % bound
    }
}

#[test]
fn random_sequences_keep_the_books_balanced() {
    let (mut fills, mut liquidations, mut deficits, mut waits) = (0, 0, 0, 0);
    for seed in 1..=24u64 {
        let mut rng = Rng(seed.wrapping_mul(0x9E37_79B9_7F4A_7C15));
        let mut w = World::new(leveraged(), p(200), &[50_000 * USDC; 6]);
        for _ in 0..2_000 {
            let (a, b) = (rng.below(6) as usize, rng.below(6) as usize);
            let (index, day) = (w.market.index(&w.oracle), w.oracle.latest_day);
            let size = (1 + rng.below(20)) * CONTRACT / 2;
            match rng.below(12) {
                0 => w.deposit(a, rng.below(20_000 * USDC)),
                1 => drop(w.withdraw(a, 1 + rng.below(60_000 * USDC))),
                2..=4 => {
                    let bid = index - 1 - rng.below(index / 8);
                    let ask = index + 1 + rng.below(index / 8);
                    drop(w.quote(a, (bid, size * 2), (ask, size * 2)));
                }
                5 => {
                    drop(w.cancel(a, b));
                    w.settle(b);
                }
                6..=8 => {
                    let held = &w.traders[a];
                    let (side, size) = match (held.side, rng.below(3)) {
                        (Side::Long, 0) => (Sell, held.size),
                        (Side::Short, 0) => (Buy, held.size),
                        (_, 1) => (Buy, size),
                        _ => (Sell, size),
                    };
                    if let Some(slot) = w.venue.best(side, size, day, &held.owner) {
                        let owner = w.venue.quotes[slot].owner;
                        let maker = w.traders.iter().position(|t| t.owner == owner).unwrap();
                        let limit = if side == Buy { u64::MAX } else { 0 };
                        fills += w
                            .order(a, maker, side, size, limit, rng.below(4) == 0)
                            .is_ok() as u32;
                    }
                }
                9 => {
                    for target in (0..6).filter(|target| *target != a) {
                        liquidations += w.liquidate(a, target).is_ok() as u32;
                    }
                }
                10 => {
                    w.now += rng.below(2 * DAY as u64) as i64;
                    w.print((index * (70 + rng.below(61)) / 100).clamp(p(10), p(5_000)));
                }
                _ => {
                    w.now += rng.below(DAY as u64) as i64;
                    w.fund(rng.below(4) * 2_500 * USDC);
                }
            }
            deficits += (w.market.deficit > 0) as u32;
            waits += w
                .traders
                .iter()
                .any(|trader| trader.side == Side::Flat && trader.pending_usdc > 0)
                as u32;
            w.check();
        }
    }
    assert!(
        fills > 1_000 && liquidations > 30 && deficits > 0 && waits > 0,
        "{fills} fills, {liquidations} liquidations, {deficits} steps with a deficit, {waits} with a gain waiting"
    );
}
