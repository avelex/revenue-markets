use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, Transfer};
use oracle_print::OracleConfig;

pub mod engine;
pub mod state;
#[cfg(test)]
mod tests;
pub mod venue;

use engine::*;
use state::*;

declare_id!("HmZ3W5CotNBypskazggsqRsSnArNdkFLWj9B6rEpmKeP");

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
        let a = ctx.accounts;
        a.market.set_params(
            &mut a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            params,
        )
    }

    pub fn set_paused(ctx: Context<AdminMarket>, paused: bool) -> Result<()> {
        ctx.accounts.market.paused = paused;
        Ok(())
    }

    pub fn fund_insurance(ctx: Context<FundInsurance>, amount: u64) -> Result<()> {
        require!(amount > 0, PerpError::InvalidParams);
        let a = ctx.accounts;
        a.market.collect(amount);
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
        )
    }

    pub fn deposit_collateral(ctx: Context<Collateral>, amount: u64) -> Result<()> {
        let a = ctx.accounts;
        if a.trader.owner == Pubkey::default() {
            a.trader.owner = a.owner.key();
            a.trader.market = a.market.key();
            a.trader.bump = ctx.bumps.trader;
        }
        a.market.deposit(
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            amount,
        );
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
        )
    }

    pub fn withdraw_collateral(ctx: Context<Collateral>, amount: u64) -> Result<()> {
        let a = ctx.accounts;
        a.market.withdraw(
            &a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            amount,
        )?;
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
            amount,
        )
    }

    pub fn post_quote(
        ctx: Context<PostQuote>,
        bid_price: u64,
        bid_size: u64,
        ask_price: u64,
        ask_size: u64,
    ) -> Result<()> {
        let a = ctx.accounts;
        a.market.post_quote(
            &mut a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            (bid_price, bid_size),
            (ask_price, ask_size),
        )
    }

    pub fn cancel_quote(ctx: Context<CancelQuote>) -> Result<()> {
        let a = ctx.accounts;
        a.market.cancel_quote(
            &mut a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            &a.signer.key(),
        )
    }

    pub fn place_order(
        ctx: Context<PlaceOrder>,
        side: OrderSide,
        size: u64,
        limit_price: u64,
        reduce_only: bool,
    ) -> Result<()> {
        let a = ctx.accounts;
        a.market.place_order(
            &mut a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            &mut a.maker,
            side,
            size,
            limit_price,
            reduce_only,
        )?;
        Ok(())
    }

    pub fn settle_funding(ctx: Context<SettleFunding>) -> Result<()> {
        let settled = ctx
            .accounts
            .market
            .roll(&ctx.accounts.oracle, Clock::get()?.unix_timestamp)
            .ok_or(PerpError::FundingAlreadySettled)?;
        emit!(settled);
        Ok(())
    }

    pub fn settle_trader(ctx: Context<SettleTrader>) -> Result<()> {
        let a = ctx.accounts;
        let print = a.market.sync(&a.oracle, Clock::get()?.unix_timestamp);
        a.market.settle(&mut a.trader, print.index);
        Ok(())
    }

    pub fn liquidate(ctx: Context<Liquidate>) -> Result<()> {
        let a = ctx.accounts;
        a.market.liquidate(
            &mut a.venue,
            &a.oracle,
            Clock::get()?.unix_timestamp,
            &mut a.trader,
            &mut a.target,
        )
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
        let mut venue = (**a.venue).clone();
        let mut trader = a
            .trader
            .as_ref()
            .map(|trader| (**trader).clone())
            .unwrap_or_default();
        let mark = market.mark_price;

        let filled = match a.maker.as_ref() {
            Some(maker) => market.place_order(
                &mut venue,
                &a.oracle,
                now,
                &mut trader,
                &mut (**maker).clone(),
                side,
                size,
                limit_price,
                reduce_only,
            ),
            None => {
                market.roll(&a.oracle, now);
                let print = market.print(&a.oracle, now);
                market.settle(&mut trader, print.index);
                compute_order(
                    &market,
                    &venue,
                    print,
                    &trader,
                    side,
                    size,
                    limit_price,
                    reduce_only,
                )
                .and_then(|fill| {
                    market.fill_taker(&mut trader, &fill, print.index, now)?;
                    venue.consume(fill.slot, side, size, market.params.quote_floor());
                    market.refresh_mark(&venue, print.day);
                    Ok(fill)
                })
            }
        };
        let fill = match filled {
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
        Ok(OrderQuote {
            valid: true,
            error_code: 0,
            action: fill.action,
            maker: fill.maker,
            fill_price: fill.price,
            post_mark_price: market.mark_price,
            impact_bps: impact_bps(fill.price, mark),
            notional: fill.notional,
            fee: fill.fee,
            required_margin: narrow(fill.position.initial_margin(market.params.max_leverage)),
            realized_pnl: fill.realized_pnl as i64,
            est_liq_index: liquidation_index(
                narrow(worth(&trader)),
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
        let print = market.print(&a.oracle, now);

        let level = |side: OrderSide, size: u64| -> Option<DepthLevel> {
            let slot = a.venue.best(side, size, print.day, &Pubkey::default())?;
            let (price, _) = a.venue.quotes[slot].hit_by(side);
            let mut after = (**a.venue).clone();
            after.consume(slot, side, size, market.params.quote_floor());
            Some(DepthLevel {
                size,
                fill_price: price,
                post_price: after.mid(print.day).unwrap_or(market.mark_price),
                notional: notional(size, price),
                impact_bps: impact_bps(price, market.mark_price),
                outside_band: !market.in_band(price, print.index),
            })
        };
        Ok(DepthSnapshot {
            mark_price: market.mark_price,
            index_price: print.index,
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
    #[account(constraint = usdc_mint.decimals == 6 @ PerpError::InvalidParams)]
    pub usdc_mint: Account<'info, Mint>,
    #[account(
        constraint = program.programdata_address()? == Some(program_data.key()) @ PerpError::Unauthorized
    )]
    pub program: Program<'info, crate::program::PerpMarket>,
    #[account(
        constraint = program_data.upgrade_authority_address == Some(admin.key()) @ PerpError::Unauthorized
    )]
    pub program_data: Account<'info, ProgramData>,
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
    #[account(mut, seeds = [b"venue", market.key().as_ref()], bump = venue.bump)]
    pub venue: Box<Account<'info, VenueState>>,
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
pub struct SettleTrader<'info> {
    #[account(
        mut,
        seeds = [b"market", market.market_id.to_le_bytes().as_ref()],
        bump = market.bump
    )]
    pub market: Box<Account<'info, Market>>,
    #[account(seeds = [b"oracle_config"], bump = oracle.bump, seeds::program = oracle_print::ID)]
    pub oracle: Box<Account<'info, OracleConfig>>,
    #[account(mut, constraint = trader.market == market.key())]
    pub trader: Box<Account<'info, TraderAccount>>,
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
    #[account(constraint = maker.market == market.key())]
    pub maker: Option<Account<'info, TraderAccount>>,
}
