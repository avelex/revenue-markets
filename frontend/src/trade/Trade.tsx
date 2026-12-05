import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { DAY } from "../config";
import { Fail } from "../components/Fail";
import { SectorSprite } from "../components/SectorIcon";
import { json, useLoaded, type Board, type Print, type Protocol } from "../lib/data";
import { usd } from "../lib/format";
import { CollateralDialog } from "./CollateralDialog";
import {
  depositCollateral,
  executeOrder,
  quoteOrder,
  withdrawCollateral,
  withdrawableCollateral,
} from "./engine";
import { createInitialStore, isSectorId, MOCK_WALLET_ADDRESS } from "./markets";
import { MarketTicker } from "./MarketTicker";
import { OrderTicket } from "./OrderTicket";
import { PoolPanel } from "./PoolPanel";
import { PortfolioPanel } from "./PortfolioPanel";
import { TradeChart } from "./TradeChart";
import { TradeHeader } from "./TradeHeader";
import type { SectorId, Side, TradeStore } from "./types";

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

function TradeWorkspace({ print, registry }: { print: Print; registry: Protocol[] }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramMarket = searchParams.get("market")?.toUpperCase();
  const initialMarket: SectorId = isSectorId(paramMarket) ? paramMarket : "APPS";

  const [store, setStore] = useState<TradeStore>(() => createInitialStore(print));
  const [activeId, setActiveId] = useState<SectorId>(initialMarket);
  const [menu, setMenu] = useState(false);

  // Order ticket state
  const [side, setSide] = useState<Side>("long");
  const [sizeInput, setSizeInput] = useState("");
  const [leverage, setLeverage] = useState<number>(store.markets[initialMarket].config.maxLeverage);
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
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    const prev = document.title;
    document.title = `${activeId}-PERP · Trade · REM`;
    return () => { document.title = prev; };
  }, [activeId]);

  useEffect(() => {
    if (isSectorId(paramMarket) && paramMarket !== activeId) {
      setActiveId(paramMarket);
      setLeverage(l => Math.min(l, store.markets[paramMarket].config.maxLeverage));
    }
  }, [paramMarket, activeId, store.markets]);

  const selectMarket = (id: SectorId) => {
    setActiveId(id);
    setLeverage(l => Math.min(l, store.markets[id].config.maxLeverage));
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("market", id);
    setSearchParams(nextParams, { replace: true });
    setStatusMsg(`Switched to ${id}-PERP.`);
  };

  const activeMarket = store.markets[activeId];
  const activePosition = store.positions[activeId];
  const activeCollateral = store.collateral[activeId];
  const parsedSize = Number(sizeInput);
  const effectiveSize = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 0;

  const previewQuote = useMemo(() => {
    if (effectiveSize <= 0) return null;
    const baseCollateral = store.connected ? activeCollateral : 15000;
    return quoteOrder(activeMarket, store.connected ? activePosition : undefined, baseCollateral, {
      side,
      size: effectiveSize,
      leverage,
      maxSlippagePct: maxSlippage,
      reduceOnly,
    });
  }, [activeMarket, activePosition, activeCollateral, store.connected, side, effectiveSize, leverage, maxSlippage, reduceOnly]);

  const handleConnect = () => {
    setStore(s => ({ ...s, connected: true }));
    setStatusMsg(`Connected mock devnet wallet (${MOCK_WALLET_ADDRESS.slice(0, 4)}…${MOCK_WALLET_ADDRESS.slice(-4)}).`);
  };

  const handleDisconnect = () => {
    setStore(s => ({ ...s, connected: false }));
    setStatusMsg("Disconnected mock wallet.");
  };

  const handleSubmitOrder = (): string | null => {
    const res = executeOrder(
      store,
      activeId,
      { side, size: effectiveSize, leverage, maxSlippagePct: maxSlippage, reduceOnly },
      nowTime()
    );
    if (!res.quote.valid) {
      return res.quote.error ?? "Order could not be filled.";
    }
    setStore(res.store);
    setSizeInput("");
    setReduceOnly(false);
    setStatusMsg(
      `${res.quote.action} ${side === "long" ? "Long" : "Short"} ${effectiveSize.toFixed(2)} ${activeId} at ${res.quote.fillPrice.toFixed(2)} pp (fee ${usd(res.quote.fee)}).`
    );
    return null;
  };

  const handleClosePosition = (id: SectorId) => {
    const pos = store.positions[id];
    if (!pos) return;
    const closeSide: Side = pos.side === "long" ? "short" : "long";
    const res = executeOrder(
      store,
      id,
      {
        side: closeSide,
        size: pos.size,
        leverage: store.markets[id].config.maxLeverage,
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
    setStore(res.store);
    const netPnl = (res.quote.realizedPnl ?? 0) - res.quote.fee;
    setStatusMsg(
      `Closed ${id} ${pos.side} at ${res.quote.fillPrice.toFixed(2)} pp (net ${netPnl >= 0 ? "+" : "−"}${usd(Math.abs(netPnl))}).`
    );
  };

  const handleSelectTier = (tierSide: Side, tierSize: number) => {
    setSide(tierSide);
    setSizeInput(tierSize.toFixed(2));
    setReduceOnly(false);
    setStatusMsg(`Prefilled ${tierSide === "long" ? "Long" : "Short"} ${tierSize.toFixed(2)} ${activeId} from pool ladder.`);
  };

  const handleCollateralSubmit = (mode: "deposit" | "withdraw", amount: number): string | null => {
    const targetId = colDialog.marketId;
    const res = mode === "deposit"
      ? depositCollateral(store, targetId, amount)
      : withdrawCollateral(store, targetId, amount);
    if (res.error) return res.error;
    setStore(res.store);
    setStatusMsg(
      mode === "deposit"
        ? `Deposited ${usd(amount)} USDC into ${targetId} isolated margin.`
        : `Withdrew ${usd(amount)} USDC from ${targetId} isolated margin.`
    );
    return null;
  };

  const dialogMarket = store.markets[colDialog.marketId];
  const dialogCol = store.collateral[colDialog.marketId];
  const dialogWithdrawable = withdrawableCollateral(dialogMarket, store.positions[colDialog.marketId], dialogCol);

  return (
    <div className="tr-page">
      <SectorSprite />
      <TradeHeader
        connected={store.connected}
        walletAddress={store.walletAddress}
        walletUsdc={store.walletUsdc}
        menu={menu}
        setMenu={setMenu}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
      />

      <main id="trade-main" className="tr-main" inert={menu}>
        <h1 ref={headingRef} tabIndex={-1} className="sr-only">
          {`${activeId} perpetual trading terminal`}
        </h1>

        <MarketTicker activeId={activeId} markets={store.markets} onSelect={selectMarket} />

        <div className="tr-workspace">
          <div className="tr-left-col">
            <div className="tr-top-row">
              <TradeChart
                print={print}
                market={activeMarket}
                position={store.connected ? activePosition : undefined}
                collateral={store.connected ? activeCollateral : 0}
                userFills={store.connected ? store.userFills : []}
                previewSide={side}
                previewSize={effectiveSize}
                previewQuote={previewQuote}
              />
              <PoolPanel market={activeMarket} onSelectTier={handleSelectTier} />
            </div>

            <PortfolioPanel
              connected={store.connected}
              activeMarketId={activeId}
              print={print}
              registry={registry}
              markets={store.markets}
              positions={store.positions}
              collateral={store.collateral}
              userFills={store.userFills}
              onSelectMarket={selectMarket}
              onClosePosition={handleClosePosition}
              onOpenCollateral={(marketId, mode) => setColDialog({ open: true, marketId, mode })}
              onConnect={handleConnect}
            />
          </div>

          <OrderTicket
            connected={store.connected}
            market={activeMarket}
            position={activePosition}
            collateral={activeCollateral}
            side={side}
            sizeInput={sizeInput}
            leverage={leverage}
            maxSlippage={maxSlippage}
            reduceOnly={reduceOnly}
            quote={previewQuote}
            onSideChange={setSide}
            onSizeInputChange={setSizeInput}
            onLeverageChange={setLeverage}
            onMaxSlippageChange={setMaxSlippage}
            onReduceOnlyChange={setReduceOnly}
            onConnect={handleConnect}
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
        walletUsdc={store.walletUsdc}
        collateral={dialogCol}
        withdrawable={dialogWithdrawable}
        onClose={() => setColDialog(d => ({ ...d, open: false }))}
        onSubmit={handleCollateralSubmit}
      />
    </div>
  );
}

export default function Trade() {
  boardLoad ??= loadBoard();
  const board = useLoaded(boardLoad);
  const [menu, setMenu] = useState(false);

  if (board.status === "ready") {
    return <TradeWorkspace print={board.data[0]} registry={board.data[1]} />;
  }

  return (
    <div className="tr-page">
      <TradeHeader
        connected={false}
        walletAddress={MOCK_WALLET_ADDRESS}
        walletUsdc={0}
        menu={menu}
        setMenu={setMenu}
        onConnect={() => {}}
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
