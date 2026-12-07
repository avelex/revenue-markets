/// <reference types="node" />
import { readFileSync } from "node:fs";
import { createSolanaRpc, generateKeyPairSigner, type Address } from "@solana/kit";
import { describe, expect, test } from "vitest";
import { MARKET_IDS } from "../../config";
import type { Print } from "../../lib/data";
import type { OrderRequest } from "../contract";
import { airdrop, bootstrap, keypairSender, mintUsdc, type IndexFile } from "./bootstrap";
import { ChainTradeClient } from "./client";

// The first executed test of the programs: bootstrap a local validator, then drive the on-chain client
// with a keypair signer through deposit, quote, open, reduce, close and withdraw.
// Run with `anchor localnet` up:  REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts

const RPC = process.env.REM_RPC ?? "http://127.0.0.1:8899";
const DAY = "2026-11-30";
const file = new URL(`../../../../data/${DAY}/index.json`, import.meta.url);

async function answered(client: ChainTradeClient, params: OrderRequest) {
  for (let i = 0; i < 200; i++) {
    const q = client.quoteOrder("APPS", params);
    if (!q.pending) return q;
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error("no quote answer");
}

describe.skipIf(!process.env.REM_LOCALNET)("local validator scenario", () => {
  test("deposit, quote, open, reduce, close, withdraw", { timeout: 300_000 }, async () => {
    const rpc = createSolanaRpc(RPC);
    const index = JSON.parse(readFileSync(file, "utf8")) as IndexFile & Print;
    const [admin, publisher, mint, makerA, makerB, trader] = await Promise.all(
      Array.from({ length: 6 }, () => generateKeyPairSigner())
    );
    for (const k of [admin, publisher, makerA, makerB, trader]) await airdrop(rpc, k.address, 100);
    await bootstrap(rpc, { admin, publisher, mint, makers: [makerA, makerB] }, index);
    await mintUsdc(rpc, admin, mint.address, trader.address, 10_000);

    const client = new ChainTradeClient({
      rpc,
      print: index,
      marketIds: MARKET_IDS,
      usdcMint: mint.address,
      viewPayer: admin.address as Address,
      pollMs: 200,
    });
    client.setTrader(trader.address, keypairSender(rpc, trader));
    await client.refresh();
    expect(client.getStatus()).toEqual({ loading: false, stale: false, unreachable: false });
    const apps = client.getMarket("APPS");
    expect(apps.dailyIndex).toBeCloseTo(31.3508, 4);
    // mid of the tight quote: the index
    expect(apps.markPrice).toBeCloseTo(31.3508, 3);
    expect(client.getDepth("APPS").asks.length).toBeGreaterThan(0);
    expect(client.getTrader().usdcBalance).toBe(10_000);

    // deposit
    const dep = await client.depositCollateral("APPS", 2000, "12:00");
    expect(dep).toMatchObject({ ok: true });
    expect(client.getTraderAccount("APPS").collateral).toBe(2000);
    expect(client.getTrader().usdcBalance).toBe(8000);
    expect(client.getTraderAccount("LAUNCH").collateral).toBe(0);

    // quote
    const open: OrderRequest = { side: "long", size: 0.1, leverage: 2, maxSlippagePct: 2, reduceOnly: false };
    const q = await answered(client, open);
    expect(q).toMatchObject({ valid: true, action: "Open" });
    expect(q.fillPrice).toBeCloseTo(31.3508 * 1.005, 3);

    // open
    const opened = await client.placeOrder("APPS", open, "12:01");
    expect(opened).toMatchObject({ ok: true });
    expect(opened.event).toMatchObject({ action: "Open", size: 0.1 });
    expect(client.getTraderAccount("APPS").position).toMatchObject({ side: "long", size: 0.1 });
    expect(client.getTraderAccount("APPS").collateral).toBeCloseTo(2000 - opened.event!.fee, 6);

    // reduce
    const reduce: OrderRequest = { side: "short", size: 0.04, leverage: 2, maxSlippagePct: 5, reduceOnly: true };
    const reduced = await client.placeOrder("APPS", reduce, "12:02");
    expect(reduced).toMatchObject({ ok: true });
    expect(reduced.event?.action).toBe("Reduce");
    expect(client.getTraderAccount("APPS").position?.size).toBeCloseTo(0.06, 6);

    // close
    const closed = await client.placeOrder("APPS", { ...reduce, size: 0.06 }, "12:03");
    expect(closed).toMatchObject({ ok: true });
    expect(closed.event?.action).toBe("Close");
    expect(client.getTraderAccount("APPS").position).toBeUndefined();
    expect(client.getUserFills()).toHaveLength(3);

    // withdraw everything
    const all = client.getTraderAccount("APPS").withdrawable;
    expect(all).toBeGreaterThan(1900);
    const out = await client.withdrawCollateral("APPS", all, "12:04");
    expect(out).toMatchObject({ ok: true });
    expect(client.getTraderAccount("APPS").collateral).toBe(0);
    expect(client.getTrader().usdcBalance).toBeCloseTo(8000 + all, 6);
  });
});
