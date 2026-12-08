use anchor_lang::prelude::*;

declare_id!("9AKbeNmqgMnF1PM89yfcEt95hWMJAHdBwgwxLbDzxjRz");

pub const SECTORS: usize = 32;
pub const INDEX_SUM: u64 = 1_000_000;
pub const GUARD_MOVE_BPS: u64 = 3_000;
pub const BPS: u64 = 10_000;
pub const SECONDS_PER_DAY: i64 = 86_400;

#[program]
pub mod oracle_print {
    use super::*;

    pub fn init_oracle(ctx: Context<InitOracle>, publisher: Pubkey) -> Result<()> {
        require_keys_neq!(
            ctx.accounts.admin.key(),
            publisher,
            OracleError::SameAdminAndPublisher
        );
        let config = &mut ctx.accounts.config;
        config.admin = ctx.accounts.admin.key();
        config.publisher = publisher;
        config.bump = ctx.bumps.config;
        Ok(())
    }

    pub fn set_guarded(ctx: Context<SetGuarded>, sector_idx: u8, guarded: bool) -> Result<()> {
        require!(
            (sector_idx as usize) < SECTORS,
            OracleError::InvalidSectorIndex
        );
        let config = &mut ctx.accounts.config;
        let bit = 1u32 << sector_idx;
        config.guarded_mask = if guarded {
            config.guarded_mask | bit
        } else {
            config.guarded_mask & !bit
        };
        Ok(())
    }

    pub fn publish_print(
        ctx: Context<PublishPrint>,
        data_day: u32,
        indexes: [u32; SECTORS],
        merkle_root: [u8; 32],
    ) -> Result<()> {
        require_keys_eq!(
            ctx.accounts.authority.key(),
            ctx.accounts.config.publisher,
            OracleError::Unauthorized
        );
        publish(ctx, data_day, indexes, merkle_root, false)
    }

    pub fn publish_print_override(
        ctx: Context<PublishPrint>,
        data_day: u32,
        indexes: [u32; SECTORS],
        merkle_root: [u8; 32],
    ) -> Result<()> {
        require_keys_eq!(
            ctx.accounts.authority.key(),
            ctx.accounts.config.admin,
            OracleError::Unauthorized
        );
        publish(ctx, data_day, indexes, merkle_root, true)
    }
}

fn publish(
    ctx: Context<PublishPrint>,
    data_day: u32,
    indexes: [u32; SECTORS],
    merkle_root: [u8; 32],
    is_override: bool,
) -> Result<()> {
    let published_at = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.check(data_day, &indexes, is_override, published_at)?;
    config.latest_day = data_day;
    config.latest_published_at = published_at;
    config.latest_indexes = indexes;
    config.latest_merkle_root = merkle_root;

    let print = &mut ctx.accounts.print;
    print.data_day = data_day;
    print.published_at = published_at;
    print.indexes = indexes;
    print.merkle_root = merkle_root;
    print.is_override = is_override;

    emit!(PrintPublished {
        data_day,
        published_at,
        indexes,
        merkle_root,
        is_override,
    });
    Ok(())
}

#[derive(Accounts)]
pub struct InitOracle<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,
    #[account(
        init,
        payer = admin,
        space = 8 + OracleConfig::INIT_SPACE,
        seeds = [b"oracle_config"],
        bump
    )]
    pub config: Account<'info, OracleConfig>,
    #[account(
        constraint = program.programdata_address()? == Some(program_data.key()) @ OracleError::Unauthorized
    )]
    pub program: Program<'info, crate::program::OraclePrint>,
    #[account(
        constraint = program_data.upgrade_authority_address == Some(admin.key()) @ OracleError::Unauthorized
    )]
    pub program_data: Account<'info, ProgramData>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SetGuarded<'info> {
    pub admin: Signer<'info>,
    #[account(
        mut,
        seeds = [b"oracle_config"],
        bump = config.bump,
        has_one = admin @ OracleError::Unauthorized
    )]
    pub config: Account<'info, OracleConfig>,
}

#[derive(Accounts)]
#[instruction(data_day: u32)]
pub struct PublishPrint<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(mut, seeds = [b"oracle_config"], bump = config.bump)]
    pub config: Account<'info, OracleConfig>,
    #[account(
        init,
        payer = authority,
        space = 8 + DailyPrint::INIT_SPACE,
        seeds = [b"print", data_day.to_le_bytes().as_ref()],
        bump
    )]
    pub print: Account<'info, DailyPrint>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace, Default)]
pub struct OracleConfig {
    pub admin: Pubkey,
    pub publisher: Pubkey,
    pub guarded_mask: u32,
    pub latest_day: u32,
    pub latest_published_at: i64,
    pub latest_indexes: [u32; SECTORS],
    pub latest_merkle_root: [u8; 32],
    pub bump: u8,
}

impl OracleConfig {
    pub fn check(
        &self,
        data_day: u32,
        indexes: &[u32; SECTORS],
        is_override: bool,
        now: i64,
    ) -> Result<()> {
        require!(data_day > self.latest_day, OracleError::NonIncreasingDay);
        require!(
            (data_day as i64 + 1) * SECONDS_PER_DAY <= now,
            OracleError::DataDayNotFinished
        );
        let sum: u64 = indexes.iter().map(|v| *v as u64).sum();
        require!(sum == INDEX_SUM, OracleError::InvalidIndexSum);
        if !is_override && self.latest_day != 0 {
            for (i, value) in indexes.iter().enumerate() {
                if self.guarded_mask & (1u32 << i) == 0 {
                    continue;
                }
                let previous = self.latest_indexes[i] as u64;
                require!(
                    previous.abs_diff(*value as u64) * BPS <= previous * GUARD_MOVE_BPS,
                    OracleError::DailyMoveGuardExceeded
                );
            }
        }
        Ok(())
    }
}

#[account]
#[derive(InitSpace)]
pub struct DailyPrint {
    pub data_day: u32,
    pub published_at: i64,
    pub indexes: [u32; SECTORS],
    pub merkle_root: [u8; 32],
    pub is_override: bool,
}

#[event]
pub struct PrintPublished {
    pub data_day: u32,
    pub published_at: i64,
    pub indexes: [u32; SECTORS],
    pub merkle_root: [u8; 32],
    pub is_override: bool,
}

#[error_code]
pub enum OracleError {
    #[msg("Signer is not the authority for this action")]
    Unauthorized,
    #[msg("Admin and publisher must be different keys")]
    SameAdminAndPublisher,
    #[msg("Sector indexes must sum to 1,000,000")]
    InvalidIndexSum,
    #[msg("Data day must be later than the latest print")]
    NonIncreasingDay,
    #[msg("A guarded sector moved by more than 30%")]
    DailyMoveGuardExceeded,
    #[msg("Sector index is out of range")]
    InvalidSectorIndex,
    #[msg("Data day has not ended yet")]
    DataDayNotFinished,
}

#[cfg(test)]
mod tests {
    use super::*;

    const DAY: u32 = 20_000;
    const NOW: i64 = (DAY as i64 + 2) * SECONDS_PER_DAY;

    fn print(launch: u32) -> [u32; SECTORS] {
        let mut indexes = [0; SECTORS];
        indexes[0] = launch;
        indexes[1] = INDEX_SUM as u32 - launch;
        indexes
    }

    fn config(guarded_mask: u32) -> OracleConfig {
        OracleConfig {
            guarded_mask,
            latest_day: DAY,
            latest_indexes: print(377_300),
            ..Default::default()
        }
    }

    fn rejected(result: Result<()>, expected: OracleError) -> bool {
        matches!(result, Err(Error::AnchorError(e)) if e.error_code_number == u32::from(expected))
    }

    #[test]
    fn data_day_increases_and_is_over() {
        let config = config(1);
        let same = print(377_300);
        assert!(config.check(DAY + 1, &same, false, NOW).is_ok());
        assert!(rejected(
            config.check(DAY, &same, false, NOW),
            OracleError::NonIncreasingDay
        ));
        assert!(rejected(
            config.check(DAY - 1, &same, true, NOW),
            OracleError::NonIncreasingDay
        ));
        assert!(rejected(
            config.check(DAY + 2, &same, false, NOW),
            OracleError::DataDayNotFinished
        ));
        assert!(rejected(
            config.check(DAY + 3650, &same, true, NOW),
            OracleError::DataDayNotFinished
        ));
        assert!(config
            .check(DAY + 2, &same, false, NOW + SECONDS_PER_DAY)
            .is_ok());
    }

    #[test]
    fn indexes_sum_to_one_million() {
        let mut indexes = print(377_300);
        indexes[1] -= 30_000;
        assert!(rejected(
            config(1).check(DAY + 1, &indexes, true, NOW),
            OracleError::InvalidIndexSum
        ));
    }

    #[test]
    fn guard_stops_the_publisher_and_not_the_override() {
        let guarded = config(1);
        assert!(guarded.check(DAY + 1, &print(490_490), false, NOW).is_ok());
        assert!(rejected(
            guarded.check(DAY + 1, &print(490_491), false, NOW),
            OracleError::DailyMoveGuardExceeded
        ));
        assert!(rejected(
            guarded.check(DAY + 1, &print(513_000), false, NOW),
            OracleError::DailyMoveGuardExceeded
        ));
        assert!(guarded.check(DAY + 1, &print(513_000), true, NOW).is_ok());
        assert!(config(2)
            .check(DAY + 1, &print(513_000), false, NOW)
            .is_ok());
    }

    #[test]
    fn guarded_sector_cannot_leave_zero_and_first_print_is_exempt() {
        let mut empty = config(1);
        empty.latest_indexes = print(0);
        assert!(rejected(
            empty.check(DAY + 1, &print(1), false, NOW),
            OracleError::DailyMoveGuardExceeded
        ));
        empty.latest_day = 0;
        assert!(empty.check(DAY + 1, &print(900_000), false, NOW).is_ok());
    }
}
