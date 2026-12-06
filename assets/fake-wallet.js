// Fake Wallet Standard wallets, for README captures and browser checks of /trade only. Not shipped.
// Load before the page as a Playwright init script:
//   await page.addInitScript({ path: "assets/fake-wallet.js" });
// Control: localStorage "fw.wallets" lists the wallet names ("" for none); window.__fw.wallets[name]
// has reject, hang, set("A" | "B") to switch account, walletDisconnect().
(() => {
  if (window.__fw) return;
  const ls = localStorage;
  const names = (ls.getItem("fw.wallets") ?? "Demo Wallet,Second Wallet").split(",").filter(Boolean);
  const icon =
    "data:image/svg+xml;base64," +
    btoa('<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28"><rect width="28" height="28" fill="#ab9ff2"/></svg>');
  const ADDRS = {
    A: "7xKpR4mN8vLqW2sJ9tY6cF3dB1hA5eU8nZ4pV9mQw",
    B: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
  };
  window.__fw = { calls: [], wallets: {} };
  for (const name of names) {
    const listeners = new Set();
    const acc = key => ({
      address: ADDRS[key],
      publicKey: new Uint8Array(32).fill(key.charCodeAt(0)),
      chains: ["solana:devnet", "solana:mainnet"],
      features: [],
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
    };
    const register = api => api.register(w);
    window.addEventListener("wallet-standard:app-ready", e => register(e.detail));
    window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: register }));
  }
})();
