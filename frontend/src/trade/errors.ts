import { MIN_LOT } from "./markets";
import type { ProgramErrorCode } from "./contract";

export type ErrorContext = {
  minLot?: number;
  positionSize?: number;
  priceBandPct?: number;
  estimatedFillPp?: number;
  maxSlippagePct?: number;
  maxWithdrawableUsd?: number;
};

/**
 * Maps every canonical `ProgramErrorCode` from `specs/program-interface/spec.md`
 * to plain reader-facing copy (using "daily index" and "pp", never "print" or vendor names).
 */
export function formatProgramError(code: ProgramErrorCode, ctx: ErrorContext = {}): string {
  switch (code) {
    case "BelowMinLot": {
      const lot = ctx.minLot ?? MIN_LOT;
      return `Minimum order size is ${lot.toFixed(2)} contracts.`;
    }
    case "PositionFlipRejected": {
      if (ctx.positionSize != null) {
        return `Order exceeds your ${ctx.positionSize.toFixed(2)}-contract position. Close your existing position before opening the opposite side.`;
      }
      return "Order would flip your open position side. Close your existing position before opening the opposite side.";
    }
    case "ReduceOnlyViolation":
      return "Reduce-only orders can only reduce an open position.";
    case "SlippageExceeded": {
      if (ctx.estimatedFillPp != null && ctx.maxSlippagePct != null) {
        return `Estimated fill (${ctx.estimatedFillPp.toFixed(2)} pp) breaches your ${ctx.maxSlippagePct.toFixed(1)}% max slippage limit.`;
      }
      return "Estimated fill price breaches your maximum slippage limit.";
    }
    case "PriceBandExceeded": {
      const pct = ctx.priceBandPct ?? 10;
      return `Order pushes execution price beyond the ±${pct}% daily index price band. Lower order size.`;
    }
    case "OiCapExceeded":
      return "Order exceeds the market open interest cap. Reduce order size.";
    case "InsufficientCollateral":
      return "Insufficient isolated collateral. Deposit USDC or reduce order size.";
    case "WithdrawalLimitExceeded": {
      if (ctx.maxWithdrawableUsd != null) {
        const formatted = ctx.maxWithdrawableUsd.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        return `Exceeds withdrawable limit of $${formatted}. Unrealized profit cannot be withdrawn until closed.`;
      }
      return "Withdrawal exceeds the isolated margin limit. Unrealized profit cannot be withdrawn until closed.";
    }
    case "MarketPaused":
      return "Market is paused for new exposure. Only orders that reduce or close a position are accepted.";
    case "MarketCloseOnly":
      return "Market is in close-only mode while the insurance fund recovers. Only position reductions are accepted.";
    case "StaleOraclePrint":
      return "The latest daily index is overdue. Opening exposure and collateral withdrawals are temporarily disabled; closing positions remains open.";
    case "SectorNotGuarded":
      return "This sector does not have daily index guard protection enabled yet.";
    case "NotLiquidatable":
      return "Position equity at the daily index is still above maintenance margin.";
    case "FundingAlreadySettled":
      return "Funding for the latest daily index has already been settled.";
    case "VenueLiquidityExhausted":
      return "Order size exceeds available market liquidity. Lower order size.";
    case "Unauthorized":
      return "Wallet does not have authority to perform this action.";
    case "SameAdminAndPublisher":
      return "Admin and publisher authorities must use distinct keys.";
    case "InvalidIndexSum":
      return "Daily index sector shares must sum to 100.0000 pp.";
    case "NonIncreasingDay":
      return "Daily index updates must advance to a later data day.";
    case "DailyMoveGuardExceeded":
      return "Daily index change exceeds the 30% single-day guard for a protected sector.";
    case "InvalidSectorIndex":
      return "Referenced sector slot is outside the supported 32-sector range.";
    case "DataDayNotFinished":
      return "A daily index can be published only after its data day has ended (UTC).";
    case "InvalidQuote":
      return "Quote sizes or prices are invalid.";
    case "QuoteCrossesBook":
      return "Quote would cross another quote in the market.";
    case "BookFull":
      return "Every quote slot of this market is taken.";
    case "QuoteNotFound":
      return "This wallet has no quote in this market.";
    case "QuoteStillBacked":
      return "The quote is live and backed by collateral; only its owner can cancel it.";
    case "WrongMaker":
      return "The best quote changed before the order arrived. Review the preview and submit again.";
    case "InvalidParams":
      return "Market parameters are invalid.";
    case "AlreadyFunded":
      return "This wallet already holds 10,000 test USDC. Deposit some of it to claim again.";
    case "InsufficientSol":
      return "This wallet needs devnet SOL to pay the transaction fee.";
    case "InvalidAmount":
      return "Enter a USDC amount greater than zero.";
    case "InsufficientWalletBalance":
      return "Amount exceeds the USDC balance of your wallet.";
    case "WalletRejected":
      return "The request was declined in the wallet. Nothing changed.";
    case "NetworkError":
      return "Solana devnet could not be reached. Nothing was sent; try again.";
    case "OutcomeUnknown":
      return "No confirmation arrived within 60 seconds. The outcome is unknown; check the transaction.";
  }
}
