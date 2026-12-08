/// <reference types="node" />
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createKeyPairSignerFromBytes, createSolanaRpc, generateKeyPairSigner, getBase64Decoder, type KeyPairSigner } from "@solana/kit";
import { describe, expect, test } from "vitest";
import { keypairBytes, type IndexFile } from "./bootstrap";
import { getOracleConfigEncoder } from "./generated/oraclePrint";
import { findMarketPda, PERP_MARKET_ERROR__INSUFFICIENT_COLLATERAL } from "./generated/perpMarket";
import { guardBreaches, keep, programErrorCode, publishPrint, type Report } from "./operate";

// Unit tests of the operator's commands, and the runner that is the commands (design decision 1):
//   REM_OPS=publish REM_DAY=2026-12-01 pnpm --dir frontend ops:publish   publish the print of data/<day>/index.json
//   REM_OPS=keep pnpm --dir frontend ops:keep                            settle funding, restore the maker quotes
// REM_DRY_RUN=1 reports what would be sent. REM_RPC is the endpoint (devnet by default), REM_KEYS the key directory
// (onchain/.keys/ by default). The runner loads keys and never creates one; it fails when the report has failures.

const slots = (values: Record<number, number>) => Array.from({ length: 32 }, (_, i) => values[i] ?? 0);
const config = (latestIndexes: number[], guardedMask = 0b11, latestDay = 20_787) => ({ guardedMask, latestDay, latestIndexes });

describe("daily move guard", () => {
  const before = config(slots({ 0: 500_000, 1: 500_000 }));
  test("30% exactly is allowed, above it is not", () => {
    expect(guardBreaches(before, slots({ 0: 350_000, 1: 650_000 }))).toEqual([]);
    expect(guardBreaches(before, slots({ 0: 349_999, 1: 650_001 }))).toEqual(["LAUNCH 500000 -> 349999", "APPS 500000 -> 650001"]);
  });
  test("a guarded sector rising from zero breaches", () => {
    expect(guardBreaches(config(slots({ 0: 1_000_000 })), slots({ 0: 999_999, 1: 1 }))).toEqual(["APPS 0 -> 1"]);
  });
  test("an unguarded sector is not checked", () => {
    expect(guardBreaches(config(slots({ 0: 500_000, 2: 500_000 }), 0b1), slots({ 0: 500_000, 2: 100_000, 3: 400_000 }))).toEqual([]);
  });
  test("the first print is exempt", () => {
    expect(guardBreaches(config(slots({}), 0b11, 0), slots({ 0: 1_000_000 }))).toEqual([]);
  });
});

test("program error code from a send failure", () => {
  expect(programErrorCode(new Error('transaction x failed: {"InstructionError":[0,{"Custom":6013}]}'))).toBe(6013);
  expect(programErrorCode({ message: "Transaction simulation failed", context: { logs: ["Program X failed: custom program error: 0x177d"] } })).toBe(6013);
  expect(programErrorCode({ message: "outer", cause: { message: "Custom program error: #6013", context: { code: 6013 } } })).toBe(6013);
  expect(programErrorCode(new Error("fetch failed"))).toBeNull();
});

/** An endpoint that answers only `getAccountInfo`, with the oracle configuration for every address. */
function oracleRpc() {
  const data = getOracleConfigEncoder().encode({
    admin: "11111111111111111111111111111111" as never,
    publisher: "11111111111111111111111111111111" as never,
    guardedMask: 0,
    latestDay: 20_788,
    latestPublishedAt: 0,
    latestIndexes: slots({ 0: 400_000, 1: 300_000, 2: 300_000 }),
    latestMerkleRoot: new Uint8Array(32),
    bump: 255,
  });
  const value = { data: [getBase64Decoder().decode(data), "base64"], executable: false, lamports: 1n, owner: "11111111111111111111111111111111", space: BigInt(data.length) };
  return { getAccountInfo: () => ({ send: async () => ({ context: { slot: 0n }, value }) }) } as never;
}

describe("publication", () => {
  const file = (data_day: string): IndexFile => ({ data_day, index: { LAUNCH: 400_000, APPS: 300_000, DEX: 300_000 }, root: "00".repeat(32) });
  test("an earlier day is refused, naming the latest print", async () => {
    const r = await publishPrint(oracleRpc(), await generateKeyPairSigner(), file("2026-11-30"));
    expect(r).toMatchObject({ sent: [], failed: ["2026-11-30 is earlier than the latest print, 2026-12-01"] });
  });
  test("the day of the latest print with other values than the file is a failure", async () => {
    const other = { ...file("2026-12-01"), index: { LAUNCH: 400_001, APPS: 299_999, DEX: 300_000 } };
    expect((await publishPrint(oracleRpc(), await generateKeyPairSigner(), other)).failed).toEqual([expect.stringContaining("other values")]);
    const root = { ...file("2026-12-01"), root: "01".repeat(32) };
    expect(await publishPrint(oracleRpc(), await generateKeyPairSigner(), root)).toMatchObject({ sent: [], skipped: [], failed: [expect.any(String)] });
  });
  test("the day of the latest print is skipped", async () => {
    const r = await publishPrint(oracleRpc(), await generateKeyPairSigner(), file("2026-12-01"));
    expect(r).toMatchObject({ sent: [], failed: [], skipped: ["2026-12-01 is already the latest print"] });
  });
});

describe("keeper", () => {
  test("a failure in one market leaves the others attempted and fails the report", async () => {
    const makers = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner()]);
    const attempted: string[] = [];
    let n = 0;
    const sender = async () => {
      n++;
      attempted.push(String(n));
      if (n === 5) throw new Error(`transaction w failed: {"InstructionError":[0,{"Custom":${PERP_MARKET_ERROR__INSUFFICIENT_COLLATERAL}}]}`); // its maker A quote
      if (n === 4) throw new Error("transaction y failed: {\"InstructionError\":[0,{\"Custom\":6002}]}"); // second market's settlement
      if (n === 7) throw new Error('transaction z failed: {"InstructionError":[0,{"Custom":6013}]}'); // third market: already settled
      return `sig${n}`;
    };
    const r = await keep(oracleRpc(), makers, { sender, traders: async () => [] });
    expect(attempted).toHaveLength(7 * 3);
    expect(r.failed).toHaveLength(2);
    expect(r.failed[0]).toMatch(/^settle_funding LAUNCH/);
    expect(r.failed[1]).toMatch(/^post_quote LAUNCH maker A .*: InsufficientCollateral$/);
    expect(r.skipped).toEqual([expect.stringMatching(/^settle_funding DEX .*already settled/)]);
    expect(r.sent).toHaveLength(7 * 3 - 3);
  });
  test("a dry run lists settlements and quotes around the latest print and sends nothing", async () => {
    const makers = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner()]);
    const one = "11111111111111111111111111111111" as never;
    const traders = async (_: unknown, market: unknown) => (market === (await findMarketPda({ marketId: 1 }))[0] ? Array(7).fill(one) : []);
    const r = await keep(oracleRpc(), makers, { dryRun: true, sender: () => Promise.reject(new Error("sent")), traders });
    expect(r.sent).toEqual([]);
    expect(r.planned).toHaveLength(7 * 3 + 2);
    expect(r.planned).toContain("settle_trader APPS 6 accounts");
    expect(r.planned).toContain("settle_trader APPS 1 account");
    expect(r.planned).toContain("settle_funding APPS 2026-12-01");
    expect(r.planned).toContain("post_quote APPS maker A bid 298500 ask 301500 size 2");
  });
});

// ---- the runner ----

const KEYS = process.env.REM_KEYS ? new URL(`file://${process.env.REM_KEYS.replace(/\/?$/, "/")}`) : new URL("../../../../onchain/.keys/", import.meta.url);

/** Loads a key file of the key directory; never creates one (decision 5). */
async function loadKey(name: string): Promise<KeyPairSigner> {
  const file = new URL(`${name}.json`, KEYS);
  if (!existsSync(file)) throw new Error(`key file missing: ${fileURLToPath(file)}`);
  return createKeyPairSignerFromBytes(keypairBytes(readFileSync(file, "utf8")));
}

function print(r: Report) {
  for (const s of r.sent) console.log(`sent     ${s.what}  ${s.signature}`);
  for (const s of r.planned) console.log(`dry run  ${s}`);
  for (const s of r.skipped) console.log(`skipped  ${s}`);
  for (const s of r.failed) console.log(`FAILED   ${s}`);
  if (r.print) console.log(`print    ${r.print}`);
}

describe.skipIf(!process.env.REM_OPS)("operator command", () => {
  test(process.env.REM_OPS ?? "", { timeout: 900_000 }, async () => {
    const dryRun = !!process.env.REM_DRY_RUN;
    const op = process.env.REM_OPS;
    let r: Report;
    if (op === "publish") {
      const publisher = await loadKey("publisher");
      const day = process.env.REM_DAY;
      if (!day) throw new Error("REM_DAY names the data day to publish");
      const file = JSON.parse(readFileSync(new URL(`../../../../data/${day}/index.json`, import.meta.url), "utf8")) as IndexFile;
      r = await publishPrint(createSolanaRpc(process.env.REM_RPC ?? "https://api.devnet.solana.com"), publisher, file, { dryRun });
    } else if (op === "keep") {
      const makers = [await loadKey("maker-a"), await loadKey("maker-b")];
      r = await keep(createSolanaRpc(process.env.REM_RPC ?? "https://api.devnet.solana.com"), makers, { dryRun });
    } else throw new Error(`REM_OPS is publish or keep, not ${op}`);
    print(r);
    expect(r.failed).toEqual([]);
  });
});
