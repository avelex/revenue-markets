import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router";
import { DAY } from "../config";
import { Fail } from "../components/Fail";
import { SectorSprite } from "../components/SectorIcon";
import { json, useLoaded, type Board, type Print, type Protocol } from "../lib/data";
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
  const registry = json<Protocol[]>("/registry/protocols.json");
  const print = json<Print>(`/data/${DAY}/index.json`);
  const board = Promise.all([print, registry]);
  for (const p of [registry, print, board]) p.catch(() => {});
  return board;
}

function nowTime() {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
}

export function TradeWorkspace({
  print,
  registry,
  client: injectedClient,
}: {
  print: Print;
  registry: Protocol[];
  client?: TradeClient;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramMarket = searchParams.get("market")?.toUpperCase();
  const initialMarket: SectorId = isSectorId(paramMarket) ? paramMarket : "APPS";

  const [ownedClient] = useState<TradeClient>(() => injectedClient ?? createMockTradeClient(print));
  const client = injectedClient ?? ownedClient;
  const version = useSyncExternalStore(
    cb => client.subscribe(cb),
    () => client.getVersion()
  );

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

  // Polite status announcement
  const [statusMsg, setStatusMsg] = useState("");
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

  const { walletName, address, openPicker, disconnect } = useWallet();
  useEffect(() => client.setTrader(address), [client, address]);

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

  const handleSubmitOrder = (): string | null => {
    const res = client.placeOrder(
      activeId,
      { side, size: effectiveSize, leverage, maxSlippagePct: maxSlippage, reduceOnly },
      nowTime()
    );
    if (!res.quote.valid) {
      return res.quote.error ?? "Order could not be filled.";
    }
    setSizeInput("");
    setReduceOnly(false);
    setStatusMsg(
      `${res.quote.action} ${side === "long" ? "Long" : "Short"} ${effectiveSize.toFixed(2)} ${activeId} at ${res.quote.fillPrice.toFixed(2)} pp (fee ${usd(res.quote.fee)}).`
    );
    return null;
  };

  const handleClosePosition = (id: SectorId) => {
    const pos = client.getTraderAccount(id).position;
    if (!pos) return;
    const closeSide: Side = pos.side === "long" ? "short" : "long";
    const res = client.placeOrder(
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
    if (!res.quote.valid) {
      setStatusMsg(res.quote.error ?? "Position could not be closed.");
      return;
    }
    const netPnl = (res.quote.realizedPnl ?? 0) - res.quote.fee;
    setStatusMsg(
      `Closed ${id} ${pos.side} at ${res.quote.fillPrice.toFixed(2)} pp (net ${netPnl >= 0 ? "+" : "−"}${usd(Math.abs(netPnl))}).`
    );
  };

  const handleSelectTier = (tierSide: Side, tierSize: number) => {
    setPrefills(n => n + 1);
    setSide(tierSide);
    setSizeInput(tierSize.toFixed(2));
    setReduceOnly(false);
    setStatusMsg(`Prefilled ${tierSide === "long" ? "Long" : "Short"} ${tierSize.toFixed(2)} ${activeId} from pool ladder.`);
  };

  const handleCollateralSubmit = (mode: "deposit" | "withdraw", amount: number): string | null => {
    const targetId = colDialog.marketId;
    const ts = nowTime();
    const res = mode === "deposit"
      ? client.depositCollateral(targetId, amount, ts)
      : client.withdrawCollateral(targetId, amount, ts);
    if (!res.ok) return res.error ?? "Transfer could not be completed.";
    setStatusMsg(
      mode === "deposit"
        ? `Deposited ${usd(amount)} USDC into ${targetId} isolated margin.`
        : `Withdrew ${usd(amount)} USDC from ${targetId} isolated margin.`
    );
    return null;
  };

  const dialogAccount = accounts[colDialog.marketId];

  return (
    <div className="tr-page">
      <SectorSprite />
      <TradeHeader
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

        <MarketTicker activeId={activeId} markets={markets} onSelect={selectMarket} />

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
              <PoolPanel market={activeMarket} depth={activeDepth} onSelectTier={handleSelectTier} />
            </div>

            <PortfolioPanel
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
          <span>Mock devnet · client simulation</span>
          <span className="muted">{`Daily index ${print.data_day}`}</span>
          <Link to="/#verify">Verify records</Link>
        </div>
        <p className="tr-status-msg" role="status" aria-live="polite">
          {statusMsg}
        </p>
      </footer>

      <CollateralDialog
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
  return (
    <WalletProvider>
      <TradePage />
    </WalletProvider>
  );
}

function TradePage() {
  boardLoad ??= loadBoard();
  const board = useLoaded(boardLoad);
  const [menu, setMenu] = useState(false);
  const { openPicker } = useWallet();

  if (board.status === "ready") {
    return <TradeWorkspace print={board.data[0]} registry={board.data[1]} />;
  }

  return (
    <div className="tr-page">
      <TradeHeader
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
        {board.status === "loading" && (
          <div className="tr-loading-grid" aria-label="Loading daily index">
            <span className="skel" style={{ height: 64 }} />
            <div className="tr-loading-cols">
              <span className="skel" style={{ height: 420 }} />
              <span className="skel" style={{ height: 420 }} />
            </div>
            <p className="small muted mono">Loading the daily index…</p>
          </div>
        )}
        {board.status === "error" && (
          <div className="tr-error-box">
            <h2>Daily index unavailable</h2>
            <Fail message={`The daily index of ${DAY} could not be loaded (${board.message}).`} />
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
      </main>
    </div>
  );
}
