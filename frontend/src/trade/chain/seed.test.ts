/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { createKeyPairSignerFromBytes, createSolanaRpc, generateKeyPairSigner, type KeyPairSigner } from "@solana/kit";
import { describe, test } from "vitest";
import { bootstrap, handMintToFaucet, keypairBytes, postQuotes, transferSol, type IndexFile } from "./bootstrap";

// Devnet seed, run once by the owner after the deploy (design decision 9). Spends devnet SOL of the deployer.
//   REM_SEED=devnet pnpm --dir frontend exec vitest run src/trade/chain/seed.test.ts   full bootstrap
//   REM_SEED=quotes pnpm --dir frontend exec vitest run src/trade/chain/seed.test.ts   re-post the maker quotes
//   REM_SEED=faucet pnpm --dir frontend exec vitest run src/trade/chain/seed.test.ts   mint the reserve and hand the mint to test-faucet; cannot be undone
// Keys of the publisher, the mint and the makers go to onchain/.keys/ (git-ignored) before they are used.

const RPC = process.env.REM_RPC ?? "https://api.devnet.solana.com";
const KEYS = process.env.REM_KEYS ? new URL(`file://${process.env.REM_KEYS.replace(/\/?$/, "/")}`) : new URL("../../../../onchain/.keys/", import.meta.url);
const DEPLOYER = process.env.REM_DEPLOYER ?? `${homedir()}/.config/solana/id.json`;
const NAMES = ["publisher", "mint", "maker-a", "maker-b"] as const;

async function key(name: string): Promise<KeyPairSigner> {
  const file = new URL(`${name}.json`, KEYS);
  if (existsSync(file)) return createKeyPairSignerFromBytes(keypairBytes(readFileSync(file, "utf8")));
  const signer = await generateKeyPairSigner(true);
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey("pkcs8", signer.keyPair.privateKey));
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", signer.keyPair.publicKey));
  writeFileSync(file, JSON.stringify([...pkcs8.slice(-32), ...raw]), { mode: 0o600 });
  return signer;
}

describe.skipIf(!process.env.REM_SEED)("devnet seed", () => {
  test("seed", { timeout: 900_000 }, async () => {
    const rpc = createSolanaRpc(RPC);
    const data = new URL("../../../../data/", import.meta.url);
    const day = (JSON.parse(readFileSync(new URL("latest.json", data), "utf8")) as { data_day: string }).data_day;
    const index = JSON.parse(readFileSync(new URL(`${day}/index.json`, data), "utf8")) as IndexFile;
    mkdirSync(KEYS, { recursive: true });
    const admin = await createKeyPairSignerFromBytes(keypairBytes(readFileSync(DEPLOYER, "utf8")));
    const [publisher, mint, makerA, makerB] = await Promise.all(NAMES.map(key));
    if (process.env.REM_SEED === "faucet") {
      await handMintToFaucet(rpc, admin, mint.address);
      return;
    }
    if (process.env.REM_SEED === "quotes") {
      await postQuotes(rpc, [makerA, makerB], index);
      return;
    }
    for (const [k, sol] of [[publisher, 0.05], [makerA, 0.3], [makerB, 0.3]] as const) {
      const { value } = await rpc.getBalance(k.address).send();
      if (value < BigInt(sol * 1e9)) await transferSol(rpc, admin, k.address, sol); // a run cut off earlier paid already
    }
    await bootstrap(rpc, { admin, publisher, mint, makers: [makerA, makerB] }, index);
    console.log(`TEST_USDC_MINT = "${mint.address}"\nVIEW_PAYER = "${admin.address}"`);
  });
});
