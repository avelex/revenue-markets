import { address, createSolanaRpc } from "@solana/kit";
import { DEVNET_RPC, MARKET_IDS, TEST_USDC_MINT, VIEW_PAYER } from "../../config";
import type { Print } from "../../lib/data";
import type { TradeClient } from "../contract";
import { ChainTradeClient } from "./client";

// Entry of the chunk that `/trade` loads with `import()` in Devnet mode only: `/` and Simulation never fetch it.
export function createDevnetClient(print: Print): TradeClient {
  return new ChainTradeClient({
    rpc: createSolanaRpc(DEVNET_RPC),
    print,
    marketIds: MARKET_IDS,
    usdcMint: address(TEST_USDC_MINT),
    viewPayer: address(VIEW_PAYER),
  });
}
