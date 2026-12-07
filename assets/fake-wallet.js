// Fake Wallet Standard wallets, for README captures and browser checks of /trade only. Not shipped.
// Load before the page as a Playwright init script:
//   await page.addInitScript({ path: "assets/fake-wallet.js" });
// Control: localStorage "fw.wallets" lists the wallet names ("" for none); localStorage "fw.rpc" is the RPC
// endpoint signed transactions go to (default http://127.0.0.1:8899); window.__fw.wallets[name]
// has reject, hang, set("A" | "B") to switch account, walletDisconnect(); for signing also hold (wait for
// release() before sending) and drop (sign, return the signature, never send).
// window.__fw.calls records every request: connect, disconnect and signAndSend.
// Accounts A and B are Ed25519 keys from fixed seeds (bytes 1..32 and 33..64); window.__fw.addresses
// resolves to their addresses, so a check can fund them on a local validator.
(() => {
  if (window.__fw) return;
  const ls = localStorage;
  const names = (ls.getItem("fw.wallets") ?? "Demo Wallet,Second Wallet").split(",").filter(Boolean);
  const rpc = ls.getItem("fw.rpc") ?? "http://127.0.0.1:8899";
  const icon =
    "data:image/svg+xml;base64," +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><rect width="28" height="28" fill="#ab9ff2"/></svg>');

  const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const base58 = bytes => {
    let n = 0n;
    for (const b of bytes) n = n * 256n + BigInt(b);
    let out = "";
    while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
    for (const b of bytes) { if (b !== 0) break; out = "1" + out; }
    return out;
  };
  const fromB64url = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const PKCS8 = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];
  const keyOf = async start => {
    const seed = Array.from({ length: 32 }, (_, i) => start + i);
    const key = await crypto.subtle.importKey("pkcs8", new Uint8Array([...PKCS8, ...seed]), "Ed25519", true, ["sign"]);
    const publicKey = fromB64url((await crypto.subtle.exportKey("jwk", key)).x);
    return { key, publicKey, address: base58(publicKey) };
  };
  const ready = Promise.all([keyOf(1), keyOf(33)]).then(([A, B]) => ({ A, B }));

  window.__fw = { calls: [], wallets: {}, addresses: ready.then(k => ({ A: k.A.address, B: k.B.address })) };

  // Wire transaction: shortvec signature count, 64-byte slots, then the message. The fee payer signs slot 0.
  const signAndSend = async (keys, transaction, drop) => {
    const count = transaction[0];
    const message = transaction.slice(1 + 64 * count);
    const signature = new Uint8Array(await crypto.subtle.sign("Ed25519", keys.key, message));
    const signed = transaction.slice();
    signed.set(signature, 1);
    if (drop) return signature;
    let bin = "";
    for (const b of signed) bin += String.fromCharCode(b);
    const res = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [btoa(bin), { encoding: "base64", preflightCommitment: "confirmed" }] }),
    }).then(r => r.json());
    if (res.error) throw new Error(res.error.message);
    return signature;
  };

  for (const name of names) {
    const listeners = new Set();
    let keys;
    const features = ["solana:signAndSendTransaction"];
    const acc = key => ({
      address: keys[key].address,
      publicKey: keys[key].publicKey,
      chains: ["solana:devnet", "solana:mainnet"],
      features,
    });
    const w = {
      version: "1.0.0",
      name,
      icon,
      chains: ["solana:devnet", "solana:mainnet"],
      accounts: [],
      features: {},
    };
    const emit = () => listeners.forEach(l => l({ accounts: w.accounts }));
    const ctl = {
      reject: false,
      hang: false,
      hold: false,
      drop: false,
      release: () => {},
      key: "A",
      set(key) { ctl.key = key; if (w.accounts.length) { w.accounts = [acc(key)]; emit(); } },
      walletDisconnect() { ls.removeItem(`fw.trusted.${name}`); w.accounts = []; emit(); },
    };
    window.__fw.wallets[name] = ctl;
    w.features = {
      "standard:connect": {
        version: "1.0.0",
        connect: async ({ silent } = {}) => {
          window.__fw.calls.push(`${name}:connect${silent ? ":silent" : ""}`);
          keys = await ready;
          if (silent && !ls.getItem(`fw.trusted.${name}`)) return { accounts: [] };
          if (!silent && ctl.hang) return new Promise(() => {});
          if (!silent && ctl.reject) throw new Error("User rejected the request.");
          ls.setItem(`fw.trusted.${name}`, "1");
          w.accounts = [acc(ctl.key)];
          emit();
          return { accounts: w.accounts };
        },
      },
      "standard:disconnect": {
        version: "1.0.0",
        disconnect: async () => {
          window.__fw.calls.push(`${name}:disconnect`);
          ls.removeItem(`fw.trusted.${name}`);
          w.accounts = [];
          emit();
        },
      },
      "standard:events": {
        version: "1.0.0",
        on: (ev, l) => { if (ev === "change") listeners.add(l); return () => listeners.delete(l); },
      },
      "solana:signAndSendTransaction": {
        version: "1.0.0",
        supportedTransactionVersions: ["legacy", 0],
        signAndSendTransaction: async (...inputs) => {
          window.__fw.calls.push(`${name}:signAndSend`);
          if (ctl.hang) return new Promise(() => {});
          if (ctl.reject) throw new Error("User rejected the request.");
          if (ctl.hold) await new Promise(r => { ctl.release = r; });
          const out = [];
          for (const { account, transaction } of inputs) {
            const k = Object.values(keys).find(x => x.address === account.address);
            out.push({ signature: await signAndSend(k, transaction, ctl.drop) });
          }
          return out;
        },
      },
    };
    const register = api => api.register(w);
    window.addEventListener("wallet-standard:app-ready", e => register(e.detail));
    window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: register }));
  }
})();
