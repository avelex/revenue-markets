use anchor_lang::prelude::*;

pub const MAX_SECTORS: usize = 8;
pub const QUOTE_SLOTS: usize = 8;
pub const MAX_DEPTH_SIZES: usize = 8;

#[account]
#[derive(InitSpace)]
pub struct ProtocolConfig {
    pub admin: Pubkey,
    pub usdc_mint: Pubkey,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct RiskParams {
    pub max_leverage: u8,
    pub maint_margin_bps: u16,
    pub oi_cap_usdc: u64,
    pub price_band_bps: u16,
    pub taker_fee_bps: u16,
    pub funding_cap_bps: u16,
    pub funding_divisor: u8,
    pub min_quote_size: u64,
    pub max_print_age_secs: i64,
}

#[account]
#[derive(InitSpace, Default)]
pub struct Market {
    pub market_id: u16,
    pub sector_count: u8,
    pub sectors: [u8; MAX_SECTORS],
    pub params: RiskParams,
    pub paused: bool,
    pub close_only: bool,
    pub open_interest: u64,
    pub usdc_vault: Pubkey,
    pub insurance_balance: u64,
    pub deficit: u64,
    pub pnl_pool: u64,
    pub venue_state: Pubkey,
    pub mark_price: u64,
    pub mark_live: bool,
    pub twap_price_cum: u128,
    pub twap_time_cum: u64,
    pub last_mark_ts: i64,
    pub last_funding_day: u32,
    pub cum_funding: i128,
    pub bump: u8,
    pub reserved: [u64; 7],
}

#[derive(
    AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug, PartialEq, Eq, Default, InitSpace,
)]
pub enum Side {
    #[default]
    Flat,
    Long,
    Short,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq)]
pub enum OrderSide {
    Buy,
    Sell,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, Default)]
pub enum TradeAction {
    #[default]
    Open,
    Increase,
    Reduce,
    Close,
}

#[account]
#[derive(InitSpace, Default)]
pub struct TraderAccount {
    pub owner: Pubkey,
    pub market: Pubkey,
    pub collateral_usdc: u64,
    pub pending_usdc: u64,
    pub side: Side,
    pub size: u64,
    pub entry_price: u64,
    pub last_cum_funding: i128,
    pub opened_at: i64,
    pub bump: u8,
    pub reserved: [u64; 7],
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Default, InitSpace)]
pub struct Quote {
    pub owner: Pubkey,
    pub bid_price: u64,
    pub bid_size: u64,
    pub ask_price: u64,
    pub ask_size: u64,
    pub day: u32,
    pub seq: u64,
}

#[account]
#[derive(InitSpace, Default)]
pub struct VenueState {
    pub market: Pubkey,
    pub next_seq: u64,
    pub quotes: [Quote; QUOTE_SLOTS],
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Default)]
pub struct OrderQuote {
    pub valid: bool,
    pub error_code: u16,
    pub action: TradeAction,
    pub maker: Pubkey,
    pub fill_price: u64,
    pub post_mark_price: u64,
    pub impact_bps: i32,
    pub notional: u64,
    pub fee: u64,
    pub required_margin: u64,
    pub realized_pnl: i64,
    pub est_liq_index: u64,
    pub resulting_size: u64,
    pub resulting_entry: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct DepthLevel {
    pub size: u64,
    pub fill_price: u64,
    pub post_price: u64,
    pub notional: u64,
    pub impact_bps: i32,
    pub outside_band: bool,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone)]
pub struct DepthSnapshot {
    pub mark_price: u64,
    pub index_price: u64,
    pub asks: Vec<DepthLevel>,
    pub bids: Vec<DepthLevel>,
}

#[event]
pub struct TradeFilled {
    pub market_id: u16,
    pub trader: Pubkey,
    pub side: OrderSide,
    pub action: TradeAction,
    pub size: u64,
    pub fill_price: u64,
    pub post_mark_price: u64,
    pub notional: u64,
    pub fee: u64,
    pub realized_pnl: i64,
    pub ts: i64,
}

#[event]
pub struct FundingSettled {
    pub market_id: u16,
    pub data_day: u32,
    pub twap_mark: u64,
    pub index_price: u64,
    pub long_rate_bps: i32,
    pub short_rate_bps: i32,
    pub insurance_delta: i64,
    pub ts: i64,
}

#[event]
pub struct PositionLiquidated {
    pub market_id: u16,
    pub trader: Pubkey,
    pub liquidator: Pubkey,
    pub side: Side,
    pub size: u64,
    pub index_price: u64,
    pub exit_price: u64,
    pub reward: u64,
    pub shortfall: u64,
    pub close_only_triggered: bool,
    pub ts: i64,
}

#[event]
pub struct CollateralChanged {
    pub market_id: u16,
    pub trader: Pubkey,
    pub is_deposit: bool,
    pub amount: u64,
    pub new_collateral: u64,
    pub ts: i64,
}

#[error_code]
pub enum PerpError {
    #[msg("A sector of the market is not guarded in the oracle")]
    SectorNotGuarded,
    #[msg("Order size is below the minimum lot")]
    BelowMinLot,
    #[msg("Order would change the side of the position")]
    PositionFlipRejected,
    #[msg("Reduce-only order would open or increase a position")]
    ReduceOnlyViolation,
    #[msg("Fill price is worse than the limit price")]
    SlippageExceeded,
    #[msg("Price is outside the band around the index")]
    PriceBandExceeded,
    #[msg("Open interest cap would be exceeded")]
    OiCapExceeded,
    #[msg("Collateral does not cover the required margin")]
    InsufficientCollateral,
    #[msg("Withdrawal exceeds the withdrawable collateral")]
    WithdrawalLimitExceeded,
    #[msg("Market is paused")]
    MarketPaused,
    #[msg("Market is close-only")]
    MarketCloseOnly,
    #[msg("Latest oracle print is too old")]
    StaleOraclePrint,
    #[msg("Position is not liquidatable")]
    NotLiquidatable,
    #[msg("Funding is already settled for the latest print")]
    FundingAlreadySettled,
    #[msg("No live quote covers the order")]
    VenueLiquidityExhausted,
    #[msg("Quote sizes or prices are invalid")]
    InvalidQuote,
    #[msg("Quote would cross another trader's quote")]
    QuoteCrossesBook,
    #[msg("All quote slots are taken")]
    BookFull,
    #[msg("Trader has no quote in this market")]
    QuoteNotFound,
    #[msg("Quote is live and backed, only its owner can cancel it")]
    QuoteStillBacked,
    #[msg("Maker account does not own the best quote")]
    WrongMaker,
    #[msg("Market parameters are invalid")]
    InvalidParams,
    #[msg("Signer is not the admin")]
    Unauthorized,
}
