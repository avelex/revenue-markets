import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const target = (path) => fileURLToPath(new URL(`../target/${path}`, import.meta.url));
const idl = (name) => JSON.parse(readFileSync(target(`idl/${name}.json`), "utf8"));
const oracle = idl("oracle_print");
const perp = idl("perp_market");

const PORT = 18899;
const PROCESSED = { commitment: "processed" };
const SYSTEM = "11111111111111111111111111111111";
const TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const LOADER = "BPFLoaderUpgradeab1e11111111111111111111111";
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const FIELD = 2n ** 255n - 19n;
const SIZES = { u8: 1, u16: 2, u32: 4, u64: 8, u128: 16, i32: 4, i64: 8, i128: 16 };
const TYPES = Object.fromEntries([...oracle.types, ...perp.types].map(({ name, type }) => [name, type]));
const ERRORS = { [oracle.address]: oracle.errors, [perp.address]: perp.errors };

const encode58 = (bytes) => {
  let text = "";
  for (let value = BigInt(`0x${Buffer.from(bytes).toString("hex")}`); value > 0n; value /= 58n) {
    text = ALPHABET[Number(value % 58n)] + text;
  }
  const zeros = bytes.findIndex((byte) => byte !== 0);
  return "1".repeat(zeros < 0 ? bytes.length : zeros) + text;
};

const decode58 = (text) => {
  let value = 0n;
  for (const char of text) value = value * 58n + BigInt(ALPHABET.indexOf(char));
  return Buffer.from(value.toString(16).padStart(64, "0"), "hex");
};

const integer = (value, size) =>
  Buffer.from(BigInt.asUintN(size * 8, BigInt(value)).toString(16).padStart(size * 2, "0"), "hex").reverse();

const encode = (type, value) => {
  if (type === "bool") return Buffer.from([Number(value)]);
  if (type === "pubkey") return decode58(value);
  if (type === "bytes") return Buffer.concat([integer(value.length, 4), Buffer.from(value)]);
  if (type in SIZES) return integer(value, SIZES[type]);
  if (type.array) return Buffer.concat(value.map((item) => encode(type.array[0], item)));
  if (type.vec) return Buffer.concat([integer(value.length, 4), ...value.map((item) => encode(type.vec, item))]);
  const { fields, variants } = TYPES[type.defined.name];
  if (variants) return Buffer.from([variants.findIndex(({ name }) => name === value)]);
  return Buffer.concat(fields.map((field) => encode(field.type, value[field.name])));
};

const decode = (type, bytes, cursor = { at: 0 }) => {
  const take = (size) => bytes.subarray(cursor.at, (cursor.at += size));
  if (type === "bool") return take(1)[0] === 1;
  if (type === "pubkey") return encode58(take(32));
  if (type in SIZES) {
    const value = BigInt(`0x${Buffer.from(take(SIZES[type])).reverse().toString("hex")}`);
    return type.startsWith("i") ? BigInt.asIntN(SIZES[type] * 8, value) : value;
  }
  if (type.array) return Array.from({ length: type.array[1] }, () => decode(type.array[0], bytes, cursor));
  if (type.vec) return Array.from({ length: Number(decode("u32", bytes, cursor)) }, () => decode(type.vec, bytes, cursor));
  const { fields, variants } = TYPES[type.defined.name];
  if (variants) return variants[take(1)[0]].name;
  return Object.fromEntries(fields.map((field) => [field.name, decode(field.type, bytes, cursor)]));
};

const power = (base, exponent) => {
  let result = 1n;
  for (; exponent > 0n; exponent >>= 1n, base = (base * base) % FIELD) {
    if (exponent & 1n) result = (result * base) % FIELD;
  }
  return result;
};
const EDWARDS_D = FIELD - ((121665n * power(121666n, FIELD - 2n)) % FIELD);

const onCurve = (bytes) => {
  const y = BigInt(`0x${Buffer.from(bytes).reverse().toString("hex")}`) % 2n ** 255n;
  const squared = (y * y) % FIELD;
  const x2 = ((squared + FIELD - 1n) * power((EDWARDS_D * squared + 1n) % FIELD, FIELD - 2n)) % FIELD;
  return x2 === 0n || power(x2, (FIELD - 1n) / 2n) === 1n;
};

const pda = (program, ...seeds) => {
  for (let bump = 255; ; bump--) {
    const preimage = [...seeds.map((seed) => Buffer.from(seed)), Buffer.from([bump]), decode58(program)];
    const hash = createHash("sha256").update(Buffer.concat(preimage)).update("ProgramDerivedAddress").digest();
    if (!onCurve(hash)) return encode58(hash);
  }
};

const keypair = () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return { address: encode58(publicKey.export({ format: "der", type: "spki" }).subarray(-32)), key: privateKey };
};

const compact = (length) => {
  const bytes = [];
  for (; length > 0x7f; length >>= 7) bytes.push((length & 0x7f) | 0x80);
  return Buffer.from([...bytes, length]);
};

const transaction = (signers, instructions, blockhash) => {
  const metas = new Map([[signers[0].address, { signer: true, writable: true }]]);
  for (const { program, keys } of instructions) {
    for (const { address, signer = false, writable = false } of [...keys, { address: program }]) {
      const meta = metas.get(address) ?? { signer: false, writable: false };
      metas.set(address, { signer: meta.signer || signer, writable: meta.writable || writable });
    }
  }
  const rank = ({ signer, writable }) => (signer ? 0 : 2) + (writable ? 0 : 1);
  const accounts = [...metas].sort(([, a], [, b]) => rank(a) - rank(b));
  const addresses = accounts.map(([address]) => address);
  const count = (matches) => accounts.filter(([, meta]) => matches(meta)).length;
  const message = Buffer.concat([
    Buffer.from([count((m) => m.signer), count((m) => m.signer && !m.writable), count((m) => !m.signer && !m.writable)]),
    compact(addresses.length),
    ...addresses.map(decode58),
    decode58(blockhash),
    compact(instructions.length),
    ...instructions.flatMap(({ program, keys, data }) => [
      Buffer.from([addresses.indexOf(program)]),
      compact(keys.length),
      Buffer.from(keys.map(({ address }) => addresses.indexOf(address))),
      compact(data.length),
      data,
    ]),
  ]);
  const signatures = addresses
    .slice(0, count((m) => m.signer))
    .map((address) => sign(null, message, signers.find((signer) => signer.address === address).key));
  return Buffer.concat([compact(signatures.length), ...signatures, message]).toString("base64");
};

const rpc = async (method, ...params) => {
  const response = await fetch(`http://127.0.0.1:${PORT}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const { result, error } = await response.json();
  if (error) throw new Error(`${method}: ${error.message}`);
  return result;
};

const units = {};

const simulate = async (signers, instructions) => {
  const { blockhash } = (await rpc("getLatestBlockhash", PROCESSED)).value;
  const wire = transaction(signers, instructions, blockhash);
  const { err, unitsConsumed, returnData } = (await rpc("simulateTransaction", wire, { encoding: "base64", ...PROCESSED })).value;
  if (err) {
    const [index, detail] = err.InstructionError ?? [];
    const known = ERRORS[instructions[index]?.program]?.find(({ code }) => code === detail?.Custom);
    throw new Error(known?.name ?? String(detail?.Custom ?? JSON.stringify(err)));
  }
  const [{ name }] = instructions;
  if (instructions.length === 1 && name) units[name] = Math.max(units[name] ?? 0, unitsConsumed);
  return { wire, returnData };
};

const landed = async (signature) => {
  for (let attempt = 0; attempt < 300; attempt++) {
    const [status] = (await rpc("getSignatureStatuses", [signature])).value;
    if (status) return assert.equal(status.err, null);
    await delay(100);
  }
  assert.fail(`${signature} did not land`);
};

const send = async (signers, ...instructions) => {
  const { wire } = await simulate(signers, instructions);
  await landed(await rpc("sendTransaction", wire, { encoding: "base64", skipPreflight: true }));
};

const refused = (signers, instruction, reason) => assert.rejects(simulate(signers, [instruction]), { message: reason });

const view = async (instruction) => {
  const { returnData } = await simulate([admin], [instruction]);
  return decode(instruction.returns, Buffer.from(returnData.data[0], "base64"));
};

const read = async (type, address) => {
  const { value } = await rpc("getAccountInfo", address, { encoding: "base64", ...PROCESSED });
  return decode({ defined: { name: type } }, Buffer.from(value.data[0], "base64").subarray(8));
};

const tokens = async (address) => BigInt((await rpc("getTokenAccountBalance", address, PROCESSED)).value.amount);

const has = (actual, expected) =>
  assert.deepEqual(Object.fromEntries(Object.keys(expected).map((key) => [key, actual[key]])), expected);

const call = (program, name, accounts, args = {}) => {
  const { discriminator, accounts: metas, args: fields, returns } = program.instructions.find((item) => item.name === name);
  return {
    name,
    returns,
    program: program.address,
    keys: metas.map(({ name: role, signer, writable, address, optional }) => ({
      address: accounts[role] ?? address ?? (optional && program.address),
      signer,
      writable,
    })),
    data: Buffer.concat([Buffer.from(discriminator), ...fields.map((field) => encode(field.type, args[field.name]))]),
  };
};

const usd = (amount) => BigInt(Math.round(amount * 1e6));
const pp = (points) => BigInt(Math.round(points * 1e4));
const lots = (contracts) => BigInt(Math.round(contracts * 1e6));

const actor = () => ({ ...keypair(), purse: keypair() });
const [admin, publisher, maker, taker, keeper] = Array.from({ length: 5 }, actor);
const [mint, coarseMint] = [keypair(), keypair()];
const today = Math.floor(Date.now() / 86_400_000);
const [firstDay, secondDay] = [today - 3, today - 2];

const programData = (program) => pda(LOADER, decode58(program));
const oracleConfig = pda(oracle.address, "oracle_config");
const market = pda(perp.address, "market", integer(1, 2));
const book = {
  config: pda(perp.address, "config"),
  market,
  oracle: oracleConfig,
  venue: pda(perp.address, "venue", decode58(market)),
  vault: pda(perp.address, "vault", decode58(market)),
  usdc_mint: mint.address,
};
const account = (owner) => pda(perp.address, "trader", decode58(market), decode58(owner.address));
const seat = (owner) => ({ ...book, owner: owner.address, trader: account(owner), owner_token: owner.purse.address });
const governed = (signer) => ({ ...book, admin: signer.address, admin_token: signer.purse.address });

const params = {
  max_leverage: 5,
  maint_margin_bps: 500,
  oi_cap_usdc: usd(5_000),
  price_band_bps: 1_000,
  taker_fee_bps: 10,
  funding_cap_bps: 200,
  funding_divisor: 1,
  min_quote_size: lots(0.05),
  max_print_age_secs: 172_800,
};

const publish = (signer, day, first, name = "publish_print") =>
  call(
    oracle,
    name,
    { authority: signer.address, config: oracleConfig, print: pda(oracle.address, "print", integer(day, 4)) },
    { data_day: day, indexes: [first, 1_000_000 - first, ...Array(30).fill(0)], merkle_root: Array(32).fill(0) },
  );

const quote = (owner, bid, ask, size) =>
  call(perp, "post_quote", seat(owner), { bid_price: pp(bid), bid_size: lots(size), ask_price: pp(ask), ask_size: lots(size) });

const order = (name, owner, side, size, limit, accounts = {}, reduce_only = false) =>
  call(perp, name, { ...seat(owner), maker: account(maker), ...accounts }, { side, size: lots(size), limit_price: pp(limit), reduce_only });

const withdraw = (owner, amount, accounts = {}) =>
  call(perp, "withdraw_collateral", { ...seat(owner), ...accounts }, { amount: usd(amount) });

const depth = () => view(call(perp, "get_depth", book, { sizes: [lots(0.1)] }));

const ledger = mkdtempSync(join(tmpdir(), "rem-ledger-"));
let validator;

before(async () => {
  const programs = [oracle, perp].flatMap(({ address, metadata }) => [
    "--upgradeable-program",
    address,
    target(`deploy/${metadata.name}.so`),
    admin.address,
  ]);
  const ports = ["--rpc-port", `${PORT}`, "--faucet-port", `${PORT + 1000}`];
  validator = spawn("solana-test-validator", ["--quiet", "--reset", "--ledger", ledger, ...ports, ...programs], { stdio: "ignore" });
  for (let attempt = 0; (await rpc("getHealth").catch(() => null)) !== "ok"; attempt++) {
    assert.ok(attempt < 240 && validator.exitCode === null, "validator did not start");
    await delay(250);
  }
  for (const { address } of [admin, publisher, maker, taker, keeper]) {
    await landed(await rpc("requestAirdrop", address, 10_000_000_000));
  }

  const allocate = async (holder, space) => ({
    program: SYSTEM,
    keys: [
      { address: admin.address, signer: true, writable: true },
      { address: holder.address, signer: true, writable: true },
    ],
    data: Buffer.concat([
      integer(0, 4),
      integer(await rpc("getMinimumBalanceForRentExemption", space), 8),
      integer(space, 8),
      decode58(TOKEN),
    ]),
  });
  for (const [holder, decimals] of [[mint, 6], [coarseMint, 9]]) {
    await send([admin, holder], await allocate(holder, 82), {
      program: TOKEN,
      keys: [{ address: holder.address, writable: true }],
      data: Buffer.concat([Buffer.from([20, decimals]), decode58(admin.address), Buffer.from([0])]),
    });
  }
  for (const { address, purse } of [admin, maker, taker, keeper]) {
    await send(
      [admin, purse],
      await allocate(purse, 165),
      {
        program: TOKEN,
        keys: [{ address: purse.address, writable: true }, { address: mint.address }],
        data: Buffer.concat([Buffer.from([18]), decode58(address)]),
      },
      {
        program: TOKEN,
        keys: [
          { address: mint.address, writable: true },
          { address: purse.address, writable: true },
          { address: admin.address, signer: true },
        ],
        data: Buffer.concat([Buffer.from([7]), integer(usd(10_000), 8)]),
      },
    );
  }
});

after(async () => {
  if (validator.exitCode === null) {
    validator.kill();
    await once(validator, "exit");
  }
  rmSync(ledger, { recursive: true, force: true });
});

test("only the upgrade authority initializes the oracle", async () => {
  const init = (signer, data) =>
    call(oracle, "init_oracle", { admin: signer.address, config: oracleConfig, program_data: data }, { publisher: publisher.address });
  await refused([keeper], init(keeper, programData(oracle.address)), "Unauthorized");
  await refused([admin], init(admin, programData(perp.address)), "Unauthorized");
  await send([admin], init(admin, programData(oracle.address)));
  has(await read("OracleConfig", oracleConfig), { admin: admin.address, publisher: publisher.address });
});

test("the oracle takes a finished day from its publisher", async () => {
  const guard = (signer) => call(oracle, "set_guarded", { admin: signer.address, config: oracleConfig }, { sector_idx: 0, guarded: true });
  await refused([keeper], guard(keeper), "Unauthorized");
  await send([admin], guard(admin));
  await refused([keeper], publish(keeper, firstDay, 300_000), "Unauthorized");
  await refused([publisher], publish(publisher, today + 1, 300_000), "DataDayNotFinished");
  await send([publisher], publish(publisher, firstDay, 300_000));
  await refused([publisher], publish(publisher, firstDay - 1, 300_000), "NonIncreasingDay");
  has(await read("OracleConfig", oracleConfig), { latest_day: BigInt(firstDay), guarded_mask: 1n });
});

test("only the upgrade authority initializes the protocol, on a six decimal mint", async () => {
  const init = (signer, usdc_mint) =>
    call(perp, "init_protocol", { ...book, admin: signer.address, usdc_mint, program_data: programData(perp.address) });
  await refused([keeper], init(keeper, mint.address), "Unauthorized");
  await refused([admin], init(admin, coarseMint.address), "InvalidParams");
  await send([admin], init(admin, mint.address));
  has(await read("ProtocolConfig", book.config), { admin: admin.address, usdc_mint: mint.address });
});

test("a market needs its admin, guarded sectors and bounded parameters", async () => {
  const create = (signer, sectors, changes = {}) =>
    call(perp, "create_market", governed(signer), { market_id: 1, sectors, params: { ...params, ...changes } });
  await refused([keeper], create(keeper, [0]), "Unauthorized");
  await refused([admin], create(admin, [1]), "SectorNotGuarded");
  await refused([admin], create(admin, [0], { maint_margin_bps: 2_000 }), "InvalidParams");
  await send([admin], create(admin, [0]));
  has(await read("Market", market), { mark_price: pp(30), usdc_vault: book.vault, last_funding_day: BigInt(firstDay) });
});

test("deposits and the insurance top-up move tokens into the vault", async () => {
  const deposit = (owner, amount, accounts = {}) =>
    call(perp, "deposit_collateral", { ...seat(owner), ...accounts }, { amount: usd(amount) });
  await send([admin], call(perp, "fund_insurance", governed(admin), { amount: usd(100) }));
  await refused([taker], deposit(taker, 1_000, { owner_token: maker.purse.address }), "2015");
  for (const [owner, amount] of [[maker, 5_000], [taker, 1_000], [keeper, 5_000]]) {
    await send([owner], deposit(owner, amount));
  }
  assert.equal(await tokens(book.vault), usd(11_100));
  has(await read("Market", market), { insurance_balance: usd(100) });
  has(await read("TraderAccount", account(taker)), { owner: taker.address, market, collateral_usdc: usd(1_000) });
});

test("the preview names the maker and the fill matches the preview", async () => {
  await send([maker], quote(maker, 29.8, 30.2, 0.2));
  const levels = await depth();
  has(levels, { mark_price: pp(30), index_price: pp(30) });
  assert.deepEqual([levels.bids[0].fill_price, levels.asks[0].fill_price], [pp(29.8), pp(30.2)]);

  const preview = await view(order("quote_order", taker, "Buy", 0.1, 30.2, { maker: undefined }));
  has(preview, {
    valid: true,
    action: "Open",
    maker: maker.address,
    fill_price: pp(30.2),
    post_mark_price: pp(30),
    notional: usd(3_020),
    fee: usd(3.02),
    required_margin: usd(604),
    est_liq_index: 212_949n,
  });
  assert.deepEqual(await view(order("quote_order", taker, "Buy", 0.1, 30.2)), preview);

  await refused([taker], order("place_order", taker, "Buy", 0.1, 30.2, { maker: account(keeper) }), "WrongMaker");
  await refused([taker], order("place_order", taker, "Buy", 0.1, 30.1), "SlippageExceeded");
  await send([taker], order("place_order", taker, "Buy", 0.1, 30.2));
  const position = { size: lots(0.1), entry_price: pp(30.2) };
  has(await read("TraderAccount", account(taker)), { side: "Long", ...position, collateral_usdc: usd(976.98), pending_usdc: usd(20) });
  has(await read("TraderAccount", account(maker)), { side: "Short", ...position, collateral_usdc: usd(5_000) });
  has(await read("Market", market), { open_interest: lots(0.1), insurance_balance: usd(103.02) });
});

test("the preview with the maker account reports what execution reports", async () => {
  const { code } = perp.errors.find(({ name }) => name === "OiCapExceeded");
  has(await view(order("quote_order", keeper, "Buy", 0.1, 30.2, { maker: undefined })), { valid: true });
  has(await view(order("quote_order", keeper, "Buy", 0.1, 30.2)), { valid: false, error_code: BigInt(code) });
  await refused([keeper], order("place_order", keeper, "Buy", 0.1, 30.2), "OiCapExceeded");
});

test("a withdrawal pays tokens up to the free collateral, from the market vault only", async () => {
  await refused([taker], withdraw(taker, 400), "WithdrawalLimitExceeded");
  await refused([taker], withdraw(taker, 300, { vault: maker.purse.address }), "2012");
  await send([taker], withdraw(taker, 300));
  assert.deepEqual([await tokens(taker.purse.address), await tokens(book.vault)], [usd(9_300), usd(10_800)]);
});

test("a print inside the guard settles funding in its own transaction", async () => {
  const settle = call(perp, "settle_funding", book);
  await delay(2_000);
  await refused([publisher], publish(publisher, secondDay, 200_000), "DailyMoveGuardExceeded");
  await simulate([admin], [publish(admin, secondDay, 200_000, "publish_print_override")]);
  await send([publisher], publish(publisher, secondDay, 240_000), settle);
  await refused([keeper], settle, "FundingAlreadySettled");
  has(await read("Market", market), { cum_funding: 480_000_000n, last_funding_day: BigInt(secondDay) });
});

test("a credit waits for the loss behind it and anyone can collect that loss", async () => {
  const settle = (owner) => call(perp, "settle_trader", { ...book, trader: account(owner) });
  await send([keeper], settle(maker));
  has(await read("TraderAccount", account(maker)), { collateral_usdc: usd(5_020), pending_usdc: usd(28) });
  await send([keeper], settle(taker));
  has(await read("TraderAccount", account(taker)), { collateral_usdc: usd(28.98), pending_usdc: usd(620) });
  await send([keeper], settle(maker));
  has(await read("TraderAccount", account(maker)), { collateral_usdc: usd(5_048), pending_usdc: 0n });
  has(await read("Market", market), { pnl_pool: usd(620) });
  assert.equal(await tokens(book.vault), usd(10_800));
});

test("an unhealthy position is taken over and the rest stays with its owner", async () => {
  const liquidate = (victim) =>
    call(perp, "liquidate", { ...book, liquidator: keeper.address, trader: account(keeper), target: account(victim) });
  await refused([keeper], liquidate(maker), "NotLiquidatable");
  await send([keeper], liquidate(taker));
  has(await read("TraderAccount", account(taker)), { side: "Flat", size: 0n, collateral_usdc: usd(4.98) });
  has(await read("TraderAccount", account(keeper)), { side: "Long", size: lots(0.1), entry_price: pp(24), collateral_usdc: usd(5_024) });
  has(await read("Market", market), { open_interest: lots(0.1), deficit: 0n });
  await send([taker], withdraw(taker, 4.98));
  assert.equal(await tokens(taker.purse.address), usd(9_304.98));
});

test("a parameter change clears the book and a pause leaves the way out open", async () => {
  const update = (signer) =>
    call(perp, "update_market_params", governed(signer), { params: { ...params, oi_cap_usdc: usd(50_000) } });
  await send([maker], quote(maker, 23.8, 24.2, 0.1));
  await refused([keeper], call(perp, "cancel_quote", { ...book, signer: keeper.address, trader: account(maker) }), "QuoteStillBacked");
  await refused([keeper], update(keeper), "Unauthorized");
  await send([admin], update(admin));
  const levels = await depth();
  assert.deepEqual([levels.bids, levels.asks], [[], []]);

  await send([maker], quote(maker, 23.8, 24.2, 0.1));
  await send([admin], call(perp, "set_paused", governed(admin), { paused: true }));
  await refused([keeper], order("place_order", keeper, "Buy", 0.1, 24.2), "MarketPaused");
  await send([keeper], order("place_order", keeper, "Sell", 0.1, 23.8, {}, true));
  has(await read("TraderAccount", account(keeper)), { side: "Flat", collateral_usdc: usd(5_001.62) });
  has(await read("TraderAccount", account(maker)), { side: "Flat", collateral_usdc: usd(5_688) });
});

test("everyone leaves and the vault holds exactly the insurance fund", async () => {
  await send([maker], call(perp, "cancel_quote", { ...book, signer: maker.address, trader: account(maker) }));
  await send([maker], withdraw(maker, 5_688));
  await send([keeper], withdraw(keeper, 5_001.62));
  has(await read("Market", market), { open_interest: 0n, deficit: 0n, pnl_pool: 0n, close_only: false, insurance_balance: usd(105.4) });
  assert.equal(await tokens(book.vault), usd(105.4));
});

test("every instruction fits the default compute budget", (t) => {
  t.diagnostic(JSON.stringify(units));
  assert.ok(Math.max(...Object.values(units)) < 200_000);
});
