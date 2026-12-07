use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use oracle_print::OracleConfig;

pub mod engine;
pub mod state;
pub mod venue;

use engine::*;
use state::*;

declare_id!("9DumtdBLgjLDLw4gketonwjqYzPLJkkzPz3M2KtAULgh");

#[program]
pub mod perp_market {
    use super::*;

    pub fn init_protocol(ctx: Context<InitProtocol>) -> Result<()> {
        ctx.accounts.config.set_inner(ProtocolConfig {
            admin: ctx.accounts.admin.key(),
            usdc_mint: ctx.accounts.usdc_mint.key(),
            bump: ctx.bumps.config,
        });
        Ok(())
    }

    pub fn create_market(
        ctx: Context<CreateMarket>,
        market_id: u16,
        sectors: Vec<u8>,
        params: RiskParams,
    ) -> Result<()> {
        params.validate()?;
        require!(
            !sectors.is_empty() && sectors.len() <= MAX_SECTORS,
            PerpError::InvalidParams
        );
        let a = ctx.accounts;
        let mut list = [0u8; MAX_SECTORS];
        for (i, sector) in sectors.iter().enumerate() {
            require!(
                (*sector as usize) < oracle_print::SECTORS
                    && a.oracle.guarded_mask & (1u32 << *sector) != 0,
                PerpError::SectorNotGuarded
            );
            require!(!list[..i].contains(sector), PerpError::InvalidParams);
            list[i] = *sector;
        }
        a.market.market_id = market_id;
        a.market.sector_count = sectors.len() as u8;
        a.market.sectors = list;
        a.market.params = params;
        a.market.usdc_vault = a.vault.key();
        a.market.venue_state = a.venue.key();
        a.market.mark_price = a.market.index(&a.oracle);
        a.market.last_mark_ts = Clock::get()?.unix_timestamp;
        a.market.last_funding_day = a.oracle.latest_day;
        a.market.bump = ctx.bumps.market;
        a.venue.market = a.market.key();
        a.venue.bump = ctx.bumps.venue;
        Ok(())
    }

    pub fn update_market_params(ctx: Context<AdminMarket>, params: RiskParams) -> Result<()> {
        params.validate()?;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, Clock::get()?.unix_timestamp);
        a.market.params = params;
        Ok(())
    }

    pub fn set_paused(ctx: Context<AdminMarket>, paused: bool) -> Result<()> {
        ctx.accounts.market.paused = paused;
        Ok(())
    }

    pub fn fund_insurance(ctx: Context<FundInsurance>, amount: u64) -> Result<()> {
        require!(amount > 0, PerpError::InvalidParams);
        let a = ctx.accounts;
        token::transfer(
            CpiContext::new(
                a.token_program.key(),
                Transfer {
                    from: a.admin_token.to_account_info(),
                    to: a.vault.to_account_info(),
                    authority: a.admin.to_account_info(),
                },
            ),
            amount,
        )?;
        a.market.insurance_balance += amount;
        a.market.close_only = false;
        Ok(())
    }

    pub fn deposit_collateral(ctx: Context<Collateral>, amount: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        token::transfer(
            CpiContext::new(
                a.token_program.key(),
                Transfer {
                    from: a.owner_token.to_account_info(),
                    to: a.vault.to_account_info(),
                    authority: a.owner.to_account_info(),
                },
            ),
            amount,
        )?;
        if a.trader.owner == Pubkey::default() {
            a.trader.owner = a.owner.key();
            a.trader.market = a.market.key();
            a.trader.bump = ctx.bumps.trader;
        }
        a.trader.collateral_usdc += amount;
        emit!(CollateralChanged {
            market_id: a.market.market_id,
            trader: a.owner.key(),
            is_deposit: true,
            amount,
            new_collateral: a.trader.collateral_usdc,
            ts: now,
        });
        Ok(())
    }

    pub fn withdraw_collateral(ctx: Context<Collateral>, amount: u64) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        require!(a.market.fresh(&a.oracle, now), PerpError::StaleOraclePrint);
        let free = free_with_quote(
            &a.trader,
            &a.venue,
            a.market.index(&a.oracle),
            a.oracle.latest_day,
            a.market.params.max_leverage,
        );
        require!(amount as i128 <= free, PerpError::WithdrawalLimitExceeded);

        let paid = amount.min(a.vault.amount);
        let market_id = a.market.market_id.to_le_bytes();
        token::transfer(
            CpiContext::new_with_signer(
                a.token_program.key(),
                Transfer {
                    from: a.vault.to_account_info(),
                    to: a.owner_token.to_account_info(),
                    authority: a.market.to_account_info(),
                },
                &[&[b"market", market_id.as_ref(), &[a.market.bump]]],
            ),
            paid,
        )?;
        a.trader.collateral_usdc -= paid;
        emit!(CollateralChanged {
            market_id: a.market.market_id,
            trader: a.owner.key(),
            is_deposit: false,
            amount: paid,
            new_collateral: a.trader.collateral_usdc,
            ts: now,
        });
        Ok(())
    }

    pub fn post_quote(
        ctx: Context<PostQuote>,
        bid_price: u64,
        bid_size: u64,
        ask_price: u64,
        ask_size: u64,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        let (index, day) = (a.market.index(&a.oracle), a.oracle.latest_day);
        let params = a.market.params;

        require!(bid_size > 0 || ask_size > 0, PerpError::InvalidQuote);
        require!(
            bid_size == 0 || ask_size == 0 || bid_price < ask_price,
            PerpError::InvalidQuote
        );
        for (price, size) in [(bid_price, bid_size), (ask_price, ask_size)] {
            if size == 0 {
                continue;
            }
            require!(size >= params.quote_floor(), PerpError::InvalidQuote);
            require!(a.market.in_band(price, index), PerpError::PriceBandExceeded);
        }
        a.venue.post(Quote {
            owner: a.owner.key(),
            bid_price,
            bid_size,
            ask_price,
            ask_size,
            day,
            seq: 0,
        })?;
        require!(
            free_with_quote(&a.trader, &a.venue, index, day, params.max_leverage) >= 0,
            PerpError::InsufficientCollateral
        );
        a.market.refresh_mark(&a.venue, day);
        Ok(())
    }

    pub fn cancel_quote(ctx: Context<CancelQuote>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        let (index, day) = (a.market.index(&a.oracle), a.oracle.latest_day);
        let owner = a.trader.owner;
        let removable = a.signer.key() == owner
            || a.venue.quote_of(&owner, day).is_none()
            || free_with_quote(&a.trader, &a.venue, index, day, a.market.params.max_leverage) < 0;
        require!(removable, PerpError::QuoteStillBacked);
        require!(a.venue.remove(&owner), PerpError::QuoteNotFound);
        a.market.refresh_mark(&a.venue, day);
        Ok(())
    }

    pub fn place_order(
        ctx: Context<PlaceOrder>,
        side: OrderSide,
        size: u64,
        limit_price: u64,
        reduce_only: bool,
    ) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        a.market.settle(&mut a.maker);
        let (index, day) = (a.market.index(&a.oracle), a.oracle.latest_day);
        let params = a.market.params;
        let fresh = a.market.fresh(&a.oracle, now);

        let fill = compute_order(
            &a.market,
            &a.venue,
            index,
            day,
            fresh,
            &a.trader,
            side,
            size,
            limit_price,
            reduce_only,
        )?;
        require_keys_eq!(a.maker.owner, fill.maker, PerpError::WrongMaker);

        let delta = signed(side, size);
        let taker_old = Position::of(&a.trader);
        let maker_old = Position::of(&a.maker);
        let (maker_position, maker_pnl) = maker_old.fill(-delta, fill.price);
        let maker_collateral = a.maker.collateral_usdc as i128 + maker_pnl;
        require!(maker_collateral >= 0, PerpError::InsufficientCollateral);
        require!(
            !maker_position.grows_from(maker_old)
                || free_collateral(maker_collateral, maker_position, index, params.max_leverage)
                    >= 0,
            PerpError::InsufficientCollateral
        );

        fill.position.store(&mut a.trader, now);
        a.trader.collateral_usdc = fill.collateral;
        maker_position.store(&mut a.maker, now);
        a.maker.collateral_usdc = narrow(maker_collateral);
        a.market.insurance_balance += fill.fee;
        a.venue
            .consume(fill.slot, side, size, params.quote_floor());
        drop_unbacked_quote(&mut a.venue, &a.trader, index, day, params.max_leverage);
        drop_unbacked_quote(&mut a.venue, &a.maker, index, day, params.max_leverage);
        a.market.apply_open_interest(
            fill.position.long_size() + maker_position.long_size()
                - taker_old.long_size()
                - maker_old.long_size(),
            index,
        )?;
        a.market.refresh_mark(&a.venue, day);

        emit!(TradeFilled {
            market_id: a.market.market_id,
            trader: a.owner.key(),
            side,
            action: fill.action,
            size,
            fill_price: fill.price,
            post_mark_price: a.market.mark_price,
            notional: fill.notional,
            fee: fill.fee,
            realized_pnl: fill.realized_pnl as i64,
            ts: now,
        });
        emit!(TradeFilled {
            market_id: a.market.market_id,
            trader: fill.maker,
            side: match side {
                OrderSide::Buy => OrderSide::Sell,
                OrderSide::Sell => OrderSide::Buy,
            },
            action: maker_old.action(-delta).unwrap_or_default(),
            size,
            fill_price: fill.price,
            post_mark_price: a.market.mark_price,
            notional: fill.notional,
            fee: 0,
            realized_pnl: maker_pnl as i64,
            ts: now,
        });
        Ok(())
    }

    pub fn settle_funding(ctx: Context<SettleFunding>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        require!(
            ctx.accounts.market.sync(&ctx.accounts.oracle, now),
            PerpError::FundingAlreadySettled
        );
        Ok(())
    }

    pub fn liquidate(ctx: Context<Liquidate>) -> Result<()> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        a.market.sync(&a.oracle, now);
        a.market.settle(&mut a.trader);
        a.market.settle(&mut a.target);
        require_keys_neq!(
            a.target.owner,
            a.liquidator.key(),
            PerpError::NotLiquidatable
        );
        let (index, day) = (a.market.index(&a.oracle), a.oracle.latest_day);
        let params = a.market.params;

        let target = Position::of(&a.target);
        let target_notional = target.notional(index);
        let equity = a.target.collateral_usdc as i128 + target.pnl(index);
        require!(
            target.size != 0 && equity < target_notional * params.maint_margin_bps as i128 / BPS,
            PerpError::NotLiquidatable
        );
        let reward = (target_notional * LIQUIDATION_REWARD_BPS / BPS).min(equity.max(0));
        let shortfall = narrow((-equity).max(0));

        let liquidator_old = Position::of(&a.trader);
        let (liquidator_position, liquidator_pnl) = liquidator_old.fill(target.size, index);
        let liquidator_collateral = a.trader.collateral_usdc as i128 + liquidator_pnl + reward;
        require!(
            liquidator_collateral >= 0
                && free_collateral(
                    liquidator_collateral,
                    liquidator_position,
                    index,
                    params.max_leverage
                ) >= 0,
            PerpError::InsufficientCollateral
        );

        a.market.insurance_balance += narrow(equity.max(0) - reward);
        let close_only_triggered = a.market.absorb(shortfall);
        let liquidated_side = a.target.side;
        Position::default().store(&mut a.target, now);
        a.target.collateral_usdc = 0;
        liquidator_position.store(&mut a.trader, now);
        a.trader.collateral_usdc = narrow(liquidator_collateral);
        a.venue.remove(&a.target.owner);
        drop_unbacked_quote(&mut a.venue, &a.trader, index, day, params.max_leverage);
        a.market.apply_open_interest(
            liquidator_position.long_size() - liquidator_old.long_size() - target.long_size(),
            index,
        )?;
        a.market.refresh_mark(&a.venue, day);

        emit!(PositionLiquidated {
            market_id: a.market.market_id,
            trader: a.target.owner,
            liquidator: a.liquidator.key(),
            side: liquidated_side,
            size: narrow(target.size.abs()),
            index_price: index,
            exit_price: index,
            reward: narrow(reward),
            shortfall,
            close_only_triggered,
            ts: now,
        });
        Ok(())
    }

    pub fn quote_order(
        ctx: Context<View>,
        side: OrderSide,
        size: u64,
        limit_price: u64,
        reduce_only: bool,
    ) -> Result<OrderQuote> {
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        let mut market = (**a.market).clone();
        market.roll(&a.oracle, now);
        let mut trader = a
            .trader
            .as_ref()
            .map(|trader| (**trader).clone())
            .unwrap_or_default();
        market.settle(&mut trader);
        let (index, day) = (market.index(&a.oracle), a.oracle.latest_day);
        let fresh = market.fresh(&a.oracle, now);

        let fill = match compute_order(
            &market,
            &a.venue,
            index,
            day,
            fresh,
            &trader,
            side,
            size,
            limit_price,
            reduce_only,
        ) {
            Ok(fill) => fill,
            Err(error) => {
                return Ok(OrderQuote {
                    error_code: match error {
                        Error::AnchorError(error) => error.error_code_number as u16,
                        _ => u16::MAX,
                    },
                    ..Default::default()
                })
            }
        };
        let mut venue = (**a.venue).clone();
        venue.consume(fill.slot, side, size, market.params.quote_floor());
        Ok(OrderQuote {
            valid: true,
            error_code: 0,
            action: fill.action,
            maker: fill.maker,
            fill_price: fill.price,
            post_mark_price: venue.mid(day).unwrap_or(market.mark_price),
            impact_bps: impact_bps(fill.price, market.mark_price),
            notional: fill.notional,
            fee: fill.fee,
            required_margin: narrow(fill.position.initial_margin(market.params.max_leverage)),
            realized_pnl: fill.realized_pnl as i64,
            est_liq_index: liquidation_index(
                fill.collateral,
                fill.position,
                market.params.maint_margin_bps,
            ),
            resulting_size: narrow(fill.position.size.abs()),
            resulting_entry: fill.position.entry,
        })
    }

    pub fn get_depth(ctx: Context<View>, sizes: Vec<u64>) -> Result<DepthSnapshot> {
        require!(sizes.len() <= MAX_DEPTH_SIZES, PerpError::InvalidParams);
        let now = Clock::get()?.unix_timestamp;
        let a = ctx.accounts;
        let mut market = (**a.market).clone();
        market.roll(&a.oracle, now);
        let (index, day) = (market.index(&a.oracle), a.oracle.latest_day);

        let level = |side: OrderSide, size: u64| -> Option<DepthLevel> {
            let slot = a.venue.best(side, size, day, &Pubkey::default())?;
            let (price, _) = a.venue.quotes[slot].hit_by(side);
            let mut after = (**a.venue).clone();
            after.consume(slot, side, size, market.params.quote_floor());
            Some(DepthLevel {
                size,
                fill_price: price,
                post_price: after.mid(day).unwrap_or(market.mark_price),
                notional: notional(size, price),
                impact_bps: impact_bps(price, market.mark_price),
                outside_band: !market.in_band(price, index),
            })
        };
        Ok(DepthSnapshot {
            mark_price: market.mark_price,
            index_price: index,
            asks: sizes
                .iter()
                .filter_map(|size| level(OrderSide::Buy, *size))
                .collect(),
            bids: sizes
                .iter()
                .filter_map(|size| level(OrderSide::Sell, *size))
                .collect(),
        })
    }
}

fn drop_unbacked_quote(
    venue: &mut VenueState,
    trader: &TraderAccount,
    index: u64,
    day: u32,
    max_leverage: u8,
) {
    if free_with_quote(trader, venue, index, day, max_leverage) < 0 {
        venue.remove(&trader.owner);
    }
}

#[derive(Accounts)]
pub struct InitProtocol<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + ProtocolConfig::INIT_SPACE,
        seeds = [b"config"],
        bump
    )]
    pub config: Account<'info, ProtocolConfig>,
    pub usdc_mint: Account<'info, Mint>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
#[instruction(market_id: u16)]
pub struct CreateMarket<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        seeds = [b"config"],
        bump = config.bump,
        has_one = admin @ PerpError::Unauthorized,
        has_one = usdc_mint
    )]
    pub config: Account<'info, ProtocolConfig>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(
        init,
        payer = admin,
        space = 8 + Market::INIT_SPACE,
        seeds = [b"market", market_id.to_le_bytes().as_ref()],
        bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(
        init,
        payer = admin,
        space = 8 + VenueState::INIT_SPACE,
        seeds = [b"venue", market.key().as_ref()],
        bump
    )]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(
        init,
        payer = admin,
        seeds = [b"vault", market.key().as_ref()],
        bump,
        token::mint = usdc_mint,
        token::authority = market
    )]
    pub vault: Account<'info, TokenAccount>,
    pub usdc_mint: Account<'info, Mint>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct AdminMarket<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ PerpError::Unauthorized)]
    pub config: Account<'info, ProtocolConfig>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
}

#[derive(Accounts)]
pub struct FundInsurance<'info> {
    pub admin: Signer<'info>,
    #[account(seeds = [b"config"], bump = config.bump, has_one = admin @ PerpError::Unauthorized)]
    pub config: Account<'info, ProtocolConfig>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(mut, address = market.usdc_vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.mint, token::authority = admin)]
    pub admin_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}

#[derive(Accounts)]
pub struct Collateral<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(
        init_if_needed,
        payer = owner,
        space = 8 + TraderAccount::INIT_SPACE,
        seeds = [b"trader", market.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub trader: Box<Account<'info, TraderAccount>>,
    #[account(mut, address = market.usdc_vault)]
    pub vault: Account<'info, TokenAccount>,
    #[account(mut, token::mint = vault.mint, token::authority = owner)]
    pub owner_token: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PostQuote<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(mut, seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(
        mut,
        seeds = [b"trader", market.key().as_ref(), owner.key().as_ref()],
        bump = trader.bump
    )]
    pub trader: Box<Account<'info, TraderAccount>>,
}

#[derive(Accounts)]
pub struct CancelQuote<'info> {
    pub signer: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(mut, seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(mut, constraint = trader.market == market.key())]
    pub trader: Box<Account<'info, TraderAccount>>,
}

#[derive(Accounts)]
pub struct PlaceOrder<'info> {
    pub owner: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(mut, seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(
        mut,
        seeds = [b"trader", market.key().as_ref(), owner.key().as_ref()],
        bump = trader.bump
    )]
    pub trader: Box<Account<'info, TraderAccount>>,
    #[account(mut, constraint = maker.market == market.key())]
    pub maker: Box<Account<'info, TraderAccount>>,
}

#[derive(Accounts)]
pub struct SettleFunding<'info> {
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
}

#[derive(Accounts)]
pub struct Liquidate<'info> {
    pub liquidator: Signer<'info>,
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(mut, seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(
        mut,
        seeds = [b"trader", market.key().as_ref(), liquidator.key().as_ref()],
        bump = trader.bump
    )]
    pub trader: Box<Account<'info, TraderAccount>>,
    #[account(mut, constraint = target.market == market.key())]
    pub target: Box<Account<'info, TraderAccount>>,
}

#[derive(Accounts)]
pub struct View<'info> {
    #[account(seeds = [b"market", market.market_id.to_le_bytes().as_ref()], bump = market.bump)]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
    #[account(constraint = trader.market == market.key())]
    pub trader: Option<Account<'info, TraderAccount>>,
}
