use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, MintTo, Token, TokenAccount};

declare_id!("9z7s3U7DBnSswMFfmb9KZbSHQDniu5GteFcYJpygJrUP");

/// What a wallet holds after a claim: 10,000 test USDC in token units (6 decimals).
pub const CAP: u64 = 10_000_000_000;

#[program]
pub mod test_faucet {
    use super::*;

    /// Mints test USDC to the signer's own token account until it holds `CAP`.
    /// The program serves any mint whose authority is its `authority` address; the token program
    /// rejects every other mint, so there is nothing to configure and nobody to ask.
    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        let a = ctx.accounts;
        require!(a.owner_token.amount < CAP, FaucetError::AlreadyFunded);
        token::mint_to(
            CpiContext::new_with_signer(
                a.token_program.key(),
                MintTo {
                    mint: a.mint.to_account_info(),
                    to: a.owner_token.to_account_info(),
                    authority: a.authority.to_account_info(),
                },
                &[&[b"authority", &[ctx.bumps.authority]]],
            ),
            CAP - a.owner_token.amount,
        )
    }
}

#[derive(Accounts)]
pub struct Claim<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,
    #[account(mut)]
    pub mint: Account<'info, Mint>,
    #[account(
        init_if_needed,
        payer = owner,
        associated_token::mint = mint,
        associated_token::authority = owner
    )]
    pub owner_token: Account<'info, TokenAccount>,
    /// CHECK: signs the mint as the program; holds no data.
    #[account(seeds = [b"authority"], bump)]
    pub authority: UncheckedAccount<'info>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

#[error_code]
pub enum FaucetError {
    #[msg("This wallet already holds the test USDC a claim tops it up to")]
    AlreadyFunded,
}
