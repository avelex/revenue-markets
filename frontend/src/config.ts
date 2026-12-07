export const DAY = "2026-11-30"; // data day of the daily index this page shows
export const NAME = "REM"; // project name
export const WINDOW = 14;
export const HERO = "APPS";

// /trade execution: "devnet" reads and trades the on-chain programs, "simulation" runs the local mock.
// The `mode` query parameter overrides it. Rollback to the simulation: set "simulation".
export const TRADE_MODE: "devnet" | "simulation" = "devnet";
// VITE_RPC_URL, VITE_TEST_USDC_MINT and VITE_VIEW_PAYER point a development server at a local validator.
const env = import.meta.env;
export const DEVNET_RPC: string = env.VITE_RPC_URL ?? "https://api.devnet.solana.com";
export const TEST_USDC_MINT: string = env.VITE_TEST_USDC_MINT ?? "5BCHabUUzLc6hu82zSuu6oXg5L5aXNNw1749mq1h7gim"; // written by the devnet seed
export const VIEW_PAYER: string = env.VITE_VIEW_PAYER ?? "CtxvsRZQQVbESUCFbNu6uATrqexH7DqfKLF1RvVo3dbx"; // the deployer: an existing account that pays for view simulations
export function explorerTx(signature: string): string {
  const cluster = env.VITE_RPC_URL ? `custom&customUrl=${encodeURIComponent(DEVNET_RPC)}` : "devnet";
  return `https://explorer.solana.com/tx/${signature}?cluster=${cluster}`;
}
/** On-chain `market_id` of each market: the sector's position in `SECTORS` of registry/check.py. */
export const MARKET_IDS = { LAUNCH: 0, APPS: 1, DEX: 2, CARDS: 4, MINING: 5, YIELD: 6, MEV: 10 } as const;
