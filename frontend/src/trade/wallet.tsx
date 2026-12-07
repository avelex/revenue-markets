import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getWalletAccountFeature, getWalletFeature, useWallets, type UiWallet, type UiWalletAccount } from "@wallet-standard/react";
import { getWalletAccountForUiWalletAccount_DO_NOT_USE_OR_YOU_WILL_BE_FIRED as rawAccount } from "@wallet-standard/ui-registry";
import type { TransactionSender } from "./contract";

// Wallet Standard connection for /trade. Lives outside TradeClient: the client receives the address and,
// in Devnet mode only, a function that has the wallet sign and send one transaction.

const KEY = "rem.wallet";
const INSTALL = [
  { name: "Phantom", href: "https://phantom.com" },
  { name: "Solflare", href: "https://solflare.com" },
  { name: "Backpack", href: "https://backpack.app" },
];

type WalletState = {
  /** Name of the connected wallet, while an account is connected. */
  walletName: string | null;
  address: string | null;
  /** Signs and sends a devnet transaction with the connected account; null when it cannot. */
  sender: TransactionSender | null;
  openPicker: () => void;
  disconnect: () => void;
};

const Ctx = createContext<WalletState | null>(null);

export function useWallet(): WalletState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useWallet outside WalletProvider");
  return ctx;
}

const isSolana = (w: UiWallet) =>
  w.features.includes("standard:connect") && w.chains.some(c => c.startsWith("solana:"));

function store(name: string | null) {
  try {
    if (name) localStorage.setItem(KEY, name);
    else localStorage.removeItem(KEY);
  } catch { /* storage blocked: reconnection on load is skipped */ }
}

function stored(): string | null {
  try { return localStorage.getItem(KEY); } catch { return null; }
}

// The two Wallet Standard features used here, typed locally (`@wallet-standard/features` is not a direct dependency).
type ConnectFeature = {
  connect(input?: { silent?: boolean }): Promise<{ accounts: readonly { address: string }[] }>;
};
type DisconnectFeature = { disconnect(): Promise<void> };
type SignAndSendFeature = {
  signAndSendTransaction(
    ...inputs: { account: unknown; chain: string; transaction: Uint8Array }[]
  ): Promise<readonly { signature: Uint8Array }[]>;
};

const DEVNET = "solana:devnet";
const SIGN_AND_SEND = "solana:signAndSendTransaction";

function senderFor(account: UiWalletAccount): TransactionSender | null {
  if (!account.features.includes(SIGN_AND_SEND) || !account.chains.includes(DEVNET)) return null;
  const feature = getWalletAccountFeature(account, SIGN_AND_SEND) as SignAndSendFeature;
  const raw = rawAccount(account);
  return async transaction => {
    const [result] = await feature.signAndSendTransaction({ account: raw, chain: DEVNET, transaction });
    return result.signature;
  };
}

function connectFeature(w: UiWallet) {
  return getWalletFeature(w, "standard:connect") as ConnectFeature;
}

export function WalletProvider({ children, devnet }: { children: ReactNode; devnet: boolean }) {
  const wallets = useWallets().filter(isSolana);
  const [chosen, setChosen] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const attempt = useRef(0);
  const silentTried = useRef(false);

  const wallet = wallets.find(w => w.name === chosen) ?? null;
  const account = wallet?.accounts[0] ?? null;
  const address = account?.address ?? null;
  const sender = useMemo(() => (account ? senderFor(account) : null), [account]);

  // The wallet removed every account (disconnected the site, or locked): forget it.
  const prevAddress = useRef<string | null>(null);
  useEffect(() => {
    if (prevAddress.current && !address) setChosen(null);
    prevAddress.current = address;
    if (address) setOpen(false);
  }, [address]);

  // Silent reconnection, once per page load, as soon as the stored wallet registers.
  useEffect(() => {
    if (silentTried.current || chosen) return;
    const name = stored();
    const w = name ? wallets.find(x => x.name === name) : undefined;
    if (!name) silentTried.current = true;
    if (!w) return;
    silentTried.current = true;
    const mine = ++attempt.current;
    connectFeature(w).connect({ silent: true })
      .then(({ accounts }) => {
        if (mine === attempt.current && accounts.length) setChosen(w.name);
      })
      .catch(() => {});
  }, [wallets, chosen]);

  const connect = (w: UiWallet) => {
    const mine = ++attempt.current;
    setPending(w.name);
    setError(null);
    connectFeature(w).connect()
      .then(({ accounts }) => {
        if (mine !== attempt.current) return;
        if (!accounts.length) throw new Error("no account");
        store(w.name);
        setChosen(w.name);
      })
      .catch(() => {
        if (mine === attempt.current) setError(`${w.name} did not connect. Try again or choose another wallet.`);
      })
      .finally(() => {
        if (mine === attempt.current) setPending(null);
      });
  };

  const closePicker = useCallback(() => {
    attempt.current++; // a late answer from the wallet is ignored
    setPending(null);
    setError(null);
    setOpen(false);
  }, []);

  const disconnect = useCallback(() => {
    if (wallet?.features.includes("standard:disconnect")) {
      (getWalletFeature(wallet, "standard:disconnect") as DisconnectFeature)
        .disconnect()
        .catch(() => {});
    }
    store(null);
    setChosen(null);
  }, [wallet]);

  const value: WalletState = {
    walletName: address ? chosen : null,
    address,
    sender,
    openPicker: useCallback(() => setOpen(true), []),
    disconnect,
  };

  return (
    <Ctx.Provider value={value}>
      {children}
      <WalletDialog
        open={open}
        wallets={wallets}
        pending={pending}
        error={error}
        onConnect={connect}
        onClose={closePicker}
        devnet={devnet}
      />
    </Ctx.Provider>
  );
}

function WalletDialog({
  open,
  wallets,
  pending,
  error,
  onConnect,
  onClose,
  devnet,
}: {
  devnet: boolean;
  open: boolean;
  wallets: readonly UiWallet[];
  pending: string | null;
  error: string | null;
  onConnect: (w: UiWallet) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) {
      el.close();
      // The button that opened the dialog is gone once a wallet connects: land on the workspace heading.
      const a = document.activeElement;
      if (!a || a === document.body || el.contains(a)) document.querySelector<HTMLElement>("#trade-main h1")?.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="tr-dialog"
      aria-labelledby="tr-wallet-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === ref.current) onClose();
      }}
    >
      <div className="tr-dialog-box">
        <div className="tr-dialog-head">
          <h2 id="tr-wallet-title">Connect a wallet</h2>
          <button type="button" className="tr-btn-ghost" onClick={onClose} aria-label="Close wallet dialog">
            Close
          </button>
        </div>

        {wallets.length > 0 ? (
          <ul className="tr-wallet-list" aria-busy={pending !== null}>
            {wallets.map(w => (
              <li key={w.name}>
                <button
                  type="button"
                  className="tr-wallet-option"
                  disabled={pending !== null}
                  onClick={() => onConnect(w)}
                >
                  <img src={w.icon} alt="" width={28} height={28} />
                  <span>{w.name}</span>
                  {pending === w.name && <span className="muted small">Connecting…</span>}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="tr-wallet-none">
            <p>No Solana wallet was found in this browser. Install one, then reload this page.</p>
            <ul className="tr-wallet-list">
              {INSTALL.map(i => (
                <li key={i.name}>
                  <a className="tr-wallet-option" href={i.href} target="_blank" rel="noreferrer">
                    <span>{`Install ${i.name}`}</span>
                    <span className="muted small" aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="tr-error-slot" aria-live="polite">
          {error && <p className="tr-field-error fail" role="alert">{error}</p>}
        </div>

        <p className="small muted tr-dialog-note">
          {devnet
            ? "Trading runs on Solana devnet. Orders and collateral transfers will ask your wallet to sign a devnet transaction; test USDC has no value. Switch your wallet to devnet first."
            : "Trading here is a simulation. The page reads your address only; it never asks to sign anything."}
        </p>
      </div>
    </dialog>
  );
}
