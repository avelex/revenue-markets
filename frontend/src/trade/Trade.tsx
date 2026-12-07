import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router";
import { explorerTx, TRADE_MODE } from "../config";
import { Fail } from "../components/Fail";
import { SectorSprite } from "../components/SectorIcon";
import { json, latestPrint, named, useLoaded, type Board, type Print, type Protocol } from "../lib/data";
import { short, usd } from "../lib/format";
import { CollateralDialog } from "./CollateralDialog";
import type { OrderQuoteResult, TradeClient } from "./contract";
import { isSectorId } from "./markets";
import { MarketTicker } from "./MarketTicker";
import { createMockTradeClient } from "./mockClient";
import { OrderTicket } from "./OrderTicket";
import { PoolPanel } from "./PoolPanel";
import { PortfolioPanel } from "./PortfolioPanel";
import { TradeChart } from "./TradeChart";
import { TradeHeader } from "./TradeHeader";
import type { SectorId, Side } from "./types";
import { useWallet, WalletProvider } from "./wallet";

let boardLoad: Promise<Board> | undefined;
function loadBoard() {
  const registry = named(json<Protocol[]>("/registry/protocols.json"), "The protocol list");
  const print = latestPrint();
  const board = Promise.all([print, registry]);
  for (const p of [registry, print, board]) p.catch(() => {});
  return board;
}

function nowTime() {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export type TradeMode = "devnet" | "simulation";

/** The `mode` query parameter, else `TRADE_MODE`. Not stored: a link fully describes the page. */
export function modeOf(raw: string | null): TradeMode {
  return raw === "devnet" || raw === "simulation" ? raw : TRADE_MODE;
}

export function TradeWorkspace({
  print,
  registry,
  client,
  mode,
  onMode,
}: {
  print: Print;
  registry: Protocol[];
  client: TradeClient;
  mode: TradeMode;
  onMode: (m: TradeMode) => void;
}) {
  const devnet = mode === "devnet";
  const [searchParams, setSearchParams] = useSearchParams();
  const paramMarket = searchParams.get("market")?.toUpperCase();
  const initialMarket: SectorId = isSectorId(paramMarket) ? paramMarket : "APPS";

  const subscribe = useCallback((cb: () => void) => client.subscribe(cb), [client]);
  const version = useSyncExternalStore(subscribe, () => client.getVersion());

  const [activeId, setActiveId] = useState<SectorId>(initialMarket);
  const [menu, setMenu] = useState(false);

  // Order ticket state
  const [side, setSide] = useState<Side>("long");
  const [sizeInput, setSizeInput] = useState("");
  const [leverage, setLeverage] = useState<number>(() => client.getMarket(initialMarket).config.maxLeverage);
  const [maxSlippage, setMaxSlippage] = useState<number>(1.0);
  const [reduceOnly, setReduceOnly] = useState(false);

  // Collateral dialog state
  const [colDialog, setColDialog] = useState<{ open: boolean; marketId: SectorId; mode: "deposit" | "withdraw" }>({
    open: false,
    marketId: initialMarket,
    mode: "deposit",
  });

  // Polite status announcement, with the transaction it is about when there is one
  const [status, setStatus] = useState<{ text: string; signature?: string }>({ text: "" });
  const setStatusMsg = (text: string, signature?: string) => setStatus({ text, signature });
  // counts ladder prefills, so the order ticket can flash its size field on each one
  const [prefills, setPrefills] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    const prev = document.title;
    document.title = `${activeId}-PERP · Trade · REM`;
    return () => { document.title = prev; };
  }, [activeId]);

  const { walletName, address, sender, openPicker, disconnect } = useWallet();
  // Only Devnet mode hands the client a signer: in Simulation no signing path can be reached.
  useEffect(() => client.setTrader(address, devnet ? sender ?? undefined : undefined), [client, address, sender, devnet]);

  const prevAddress = useRef<string | null>(null);
  const lastName = useRef<string | null>(null);
  useEffect(() => {
    const prev = prevAddress.current;
    prevAddress.current = address;
    if (address && !prev) setStatusMsg(`Connected ${walletName} (${short(address)}).`);
    else if (address && prev && address !== prev) setStatusMsg(`Switched to ${short(address)}.`);
    else if (!address && prev) setStatusMsg(`${lastName.current ?? "Wallet"} disconnected.`);
    if (walletName) lastName.current = walletName;
  }, [address, walletName]);

  const trader = useMemo(() => client.getTrader(), [client, version]);
  const stale = useMemo(() => client.getStatus().stale, [client, version]);
  const connected = trader.address !== null;
  const markets = useMemo(() => client.getMarkets(), [client, version]);
  const accounts = useMemo(() => client.getAllTraderAccounts(), [client, version]);
  const userFills = useMemo(() => client.getUserFills(), [client, version]);

  useEffect(() => {
    if (isSectorId(paramMarket) && paramMarket !== activeId) {
      setActiveId(paramMarket);
      setLeverage(l => Math.min(l, markets[paramMarket].config.maxLeverage));
    }
  }, [paramMarket, activeId, markets]);

  const selectMarket = (id: SectorId) => {
    setActiveId(id);
    setLeverage(l => Math.min(l, markets[id].config.maxLeverage));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("market", id);
    setSearchParams(nextParams, { replace: true });
    setStatusMsg(`Switched to ${id}-PERP.`);
  };

  const activeMarket = markets[activeId];
  const activeAccount = accounts[activeId];
  const parsedSize = Number(sizeInput);
  const effectiveSize = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 0;

  const activeDepth = useMemo(() => client.getDepth(activeId), [client, activeId, version]);
  const activePoolCurve = useMemo(
    () => (client.getPoolCurve ? client.getPoolCurve(activeId, effectiveSize) : null),
    [client, activeId, effectiveSize, version]
  );

  const previewQuote = useMemo(() => {
    if (effectiveSize <= 0) return null;
    const override = connected
      ? undefined
      : { collateral: 15000, position: undefined };
    return client.quoteOrder(
      activeId,
      {
        side,
        size: effectiveSize,
        leverage,
        maxSlippagePct: maxSlippage,
        reduceOnly,
      },
      override
    );
  }, [client, activeId, connected, side, effectiveSize, leverage, maxSlippage, reduceOnly, version]);

  const quoteClose = useCallback((id: SectorId): OrderQuoteResult | null => {
    const pos = client.getTraderAccount(id).position;
    if (!pos) return null;
    const m = client.getMarket(id);
    return client.quoteOrder(id, {
      side: pos.side === "long" ? "short" : "long",
      size: pos.size,
      leverage: m.config.maxLeverage,
      maxSlippagePct: 10,
      reduceOnly: true,
      bypassBand: true,
    });
  }, [client, version]);


  const handleMaxOrderContracts = () => {
    const previewCol = connected ? activeAccount.collateral : 15000;
    return client.maxOrderSize(activeId, side, leverage, reduceOnly, previewCol);
  };

  const handleSubmitOrder = async (): Promise<string | null> => {
    const res = await client.placeOrder(
      activeId,
      { side, size: effectiveSize, leverage, maxSlippagePct: maxSlippage, reduceOnly },
      nowTime()
    );
    if (!res.ok) {
      if (res.signature) setStatusMsg(res.error ?? "Order could not be filled.", res.signature);
      return res.error ?? "Order could not be filled.";
    }
    setSizeInput("");
    setReduceOnly(false);
    const fill = res.event ?? { action: res.quote.action, fillPrice: res.quote.fillPrice, fee: res.quote.fee };
    setStatusMsg(
      `${fill.action} ${side === "long" ? "Long" : "Short"} ${effectiveSize.toFixed(2)} ${activeId} at ${fill.fillPrice.toFixed(2)} pp (fee ${usd(fill.fee)}).`,
      res.signature
    );
    return null;
  };

  const handleClosePosition = async (id: SectorId) => {
    const pos = client.getTraderAccount(id).position;
    if (!pos) return;
    const closeSide: Side = pos.side === "long" ? "short" : "long";
    const res = await client.placeOrder(
      id,
      {
        side: closeSide,
        size: pos.size,
        leverage: client.getMarket(id).config.maxLeverage,
        maxSlippagePct: 10,
        reduceOnly: true,
        bypassBand: true,
      },
      nowTime()
    );
    if (!res.ok) {
      setStatusMsg(res.error ?? "Position could not be closed.", res.signature);
      return;
    }
    const fill = res.event ?? res.quote;
    const netPnl = (fill.realizedPnl ?? 0) - fill.fee;
    setStatusMsg(
      `Closed ${id} ${pos.side} at ${fill.fillPrice.toFixed(2)} pp (net ${netPnl >= 0 ? "+" : "−"}${usd(Math.abs(netPnl))}).`,
      res.signature
    );
  };

  const handleSelectTier = (tierSide: Side, tierSize: number) => {
    setPrefills(n => n + 1);
    setSide(tierSide);
    setSizeInput(tierSize.toFixed(2));
    setReduceOnly(false);
    setStatusMsg(`Prefilled ${tierSide === "long" ? "Long" : "Short"} ${tierSize.toFixed(2)} ${activeId} from pool ladder.`);
  };

  const handleCollateralSubmit = async (mode: "deposit" | "withdraw", amount: number): Promise<string | null> => {
    const targetId = colDialog.marketId;
    const ts = nowTime();
    const res = await (mode === "deposit"
      ? client.depositCollateral(targetId, amount, ts)
      : client.withdrawCollateral(targetId, amount, ts));
    if (!res.ok) {
      if (res.signature) setStatusMsg(res.error ?? "Transfer could not be completed.", res.signature);
      return res.error ?? "Transfer could not be completed.";
    }
    setStatusMsg(
      mode === "deposit"
        ? `Deposited ${usd(amount)} USDC into ${targetId} isolated margin.`
        : `Withdrew ${usd(amount)} USDC from ${targetId} isolated margin.`,
      res.signature
    );
    return null;
  };

  const handleClaim = async () => {
    const res = await client.claimTestUsdc!();
    if (res.ok) setStatusMsg("Test USDC received from the faucet.", res.signature);
    else if (res.signature) setStatusMsg(res.error ?? "Test USDC could not be claimed.", res.signature);
    return res;
  };

  const dialogAccount = accounts[colDialog.marketId];

  return (
    <div className="tr-page">
      <SectorSprite />
      <TradeHeader
        mode={mode}
        onMode={onMode}
        connected={connected}
        walletAddress={trader.address ?? ""}
        walletUsdc={trader.usdcBalance}
        menu={menu}
        setMenu={setMenu}
        onConnect={openPicker}
        onDisconnect={disconnect}
      />

      <main id="trade-main" className="tr-main" inert={menu}>
        <h1 ref={headingRef} tabIndex={-1} className="sr-only">
          {`${activeId} perpetual trading terminal`}
        </h1>

        {stale && (
          <p className="tr-notice" role="status">
            Solana devnet did not answer the last refresh. The values below may be out of date; orders and
            collateral transfers are paused until a refresh succeeds.
          </p>
        )}

        <MarketTicker devnet={devnet} activeId={activeId} markets={markets} onSelect={selectMarket} />

        <div className="tr-workspace">
          <div className="tr-left-col">
            <div className="tr-top-row">
              <TradeChart
                print={print}
                market={activeMarket}
                position={connected ? activeAccount.position : undefined}
                collateral={connected ? activeAccount.collateral : 0}
                liquidationIndex={connected ? activeAccount.liquidationIndex : null}
                userFills={connected ? userFills : []}
                previewSide={side}
                previewSize={effectiveSize}
                previewQuote={previewQuote}
                poolCurve={activePoolCurve}
              />
              <PoolPanel devnet={devnet} market={activeMarket} depth={activeDepth} onSelectTier={handleSelectTier} />
            </div>

            <PortfolioPanel
              devnet={devnet}
              blocked={stale}
              connected={connected}
              activeMarketId={activeId}
              print={print}
              registry={registry}
              markets={markets}
              accounts={accounts}
              userFills={userFills}
              quoteClose={quoteClose}
              onSelectMarket={selectMarket}
              onClosePosition={handleClosePosition}
              onOpenCollateral={(marketId, mode) => setColDialog({ open: true, marketId, mode })}
              onConnect={openPicker}
            />
          </div>

          <OrderTicket
            devnet={devnet}
            blocked={stale}
            prefills={prefills}
            connected={connected}
            market={activeMarket}
            account={activeAccount}
            side={side}
            sizeInput={sizeInput}
            leverage={leverage}
            maxSlippage={maxSlippage}
            reduceOnly={reduceOnly}
            quote={previewQuote}
            onMaxOrderContracts={handleMaxOrderContracts}
            onSideChange={setSide}
            onSizeInputChange={setSizeInput}
            onLeverageChange={setLeverage}
            onMaxSlippageChange={setMaxSlippage}
            onReduceOnlyChange={setReduceOnly}
            onConnect={openPicker}
            onSubmitOrder={handleSubmitOrder}
            onOpenCollateral={mode => setColDialog({ open: true, marketId: activeId, mode })}
          />
        </div>
      </main>

      <footer className="tr-statusbar mono" inert={menu}>
        <div className="tr-status-left">
          <span className="tr-status-dot" aria-hidden="true" />
          <span>{devnet ? "Solana devnet · test USDC, no value" : "Simulation · no on-chain transaction"}</span>
          <span className="muted">{`Daily index ${print.data_day}`}</span>
          <Link to="/#verify">Verify records</Link>
        </div>
        <p className="tr-status-msg" role="status" aria-live="polite">
          {status.text}
          {status.signature && (
            <>
              {" "}
              <a href={explorerTx(status.signature)} target="_blank" rel="noreferrer">View transaction</a>
            </>
          )}
        </p>
      </footer>

      <CollateralDialog
        devnet={devnet}
        blocked={stale}
        onSimulation={() => onMode("simulation")}
        onClaim={client.claimTestUsdc ? handleClaim : undefined}
        open={colDialog.open}
        initialMode={colDialog.mode}
        marketId={colDialog.marketId}
        walletUsdc={trader.usdcBalance}
        collateral={dialogAccount.collateral}
        withdrawable={dialogAccount.withdrawable}
        onClose={() => setColDialog(d => ({ ...d, open: false }))}
        onSubmit={handleCollateralSubmit}
      />
    </div>
  );
}

export default function Trade() {
  const [searchParams] = useSearchParams();
  const mode = modeOf(searchParams.get("mode"));
  return (
    <WalletProvider devnet={mode === "devnet"}>
      <TradePage mode={mode} />
    </WalletProvider>
  );
}

function TradePage({ mode }: { mode: TradeMode }) {
  boardLoad ??= loadBoard();
  const board = useLoaded(boardLoad);
  const [menu, setMenu] = useState(false);
  const { openPicker } = useWallet();
  const [searchParams, setSearchParams] = useSearchParams();

  const onMode = useCallback((m: TradeMode) => {
    const next = new URLSearchParams(searchParams);
    next.set("mode", m);
    setSearchParams(next);
  }, [searchParams, setSearchParams]);

  // One client per mode for the life of the page, so switching back keeps its state.
  const [clients] = useState<{ simulation?: TradeClient; devnet?: TradeClient }>({});
  const [devnetFailed, setDevnetFailed] = useState(false);
  const [, setLoadedDevnet] = useState(0);
  const print = board.status === "ready" ? board.data[0] : null;
  if (print && mode === "simulation") clients.simulation ??= createMockTradeClient(print);
  useEffect(() => {
    if (!print || mode !== "devnet" || clients.devnet) return;
    let live = true;
    import("./chain/devnet")
      .then(m => {
        clients.devnet ??= m.createDevnetClient(print);
        if (live) setLoadedDevnet(n => n + 1);
      })
      .catch(() => live && setDevnetFailed(true));
    return () => { live = false; };
  }, [print, mode, clients]);
  const client = clients[mode] ?? null;

  // Subscribing starts the client's refresh loop; status decides between loading, unreachable and the workspace.
  const subscribe = useCallback((cb: () => void) => (client ? client.subscribe(cb) : () => {}), [client]);
  useSyncExternalStore(subscribe, () => client?.getVersion() ?? -1);
  const status = client?.getStatus();
  const unreachable = mode === "devnet" && (devnetFailed || Boolean(status?.unreachable));
  const loading = board.status === "loading" || (!unreachable && (!client || Boolean(status?.loading)));

  if (board.status === "ready" && client && !loading && !unreachable) {
    return <TradeWorkspace key={mode} print={board.data[0]} registry={board.data[1]} client={client} mode={mode} onMode={onMode} />;
  }

  return (
    <div className="tr-page">
      <TradeHeader
        mode={mode}
        onMode={onMode}
        connected={false}
        walletAddress=""
        walletUsdc={0}
        menu={menu}
        setMenu={setMenu}
        onConnect={openPicker}
        onDisconnect={() => {}}
      />
      <main id="trade-main" className="tr-main tr-state-shell" inert={menu}>
        <h1 className="sr-only">REM perpetual trading terminal</h1>
        {loading && board.status !== "error" && (
          <div className="tr-loading-grid" aria-label={mode === "devnet" ? "Loading Solana devnet" : "Loading daily index"}>
            <span className="skel" style={{ height: 64 }} />
            <div className="tr-loading-cols">
              <span className="skel" style={{ height: 420 }} />
              <span className="skel" style={{ height: 420 }} />
            </div>
            <p className="small muted mono">{mode === "devnet" ? "Loading markets from Solana devnet…" : "Loading the daily index…"}</p>
          </div>
        )}
        {board.status === "error" && (
          <div className="tr-error-box">
            <h2>Daily index unavailable</h2>
            <Fail message={board.message} />
            <p className="muted small">
              The trading page reads sector indexes directly from the published files and does not show fallback prices.
            </p>
            <div className="actions">
              <button type="button" className="btn-primary" onClick={() => location.reload()}>
                Reload page
              </button>
              <Link className="tr-btn-ghost" to="/">Back to landing page</Link>
            </div>
          </div>
        )}
        {board.status === "ready" && unreachable && (
          <div className="tr-error-box">
            <h2>Solana devnet could not be reached</h2>
            <p className="fail">The markets could not be loaded from Solana devnet, so no market values are shown.</p>
            <p className="muted small">
              Try again, or switch to Simulation to trade against a local simulation with no on-chain transaction.
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  if (client?.refresh) client.refresh();
                  else location.reload();
                }}
              >
                Retry
              </button>
              <button type="button" className="tr-btn-ghost" onClick={() => onMode("simulation")}>
                Simulation
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
