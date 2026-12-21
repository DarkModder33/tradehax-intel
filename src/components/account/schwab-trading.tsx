"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Link2, RefreshCw, ShieldCheck, Unlink } from "lucide-react";
import {
  connectSchwab,
  disconnectSchwab,
  getSchwabAccounts,
  getSchwabOrders,
  getSchwabStatus,
  previewSchwabOrder,
  submitSchwabOrder,
  type SchwabAccountDetail,
  type SchwabAccounts,
  type SchwabOrder,
  type SchwabOrderPreview,
  type SchwabStatus,
} from "@/lib/account/store";

const money = (value: number | undefined) => Number.isFinite(value) ? Number(value).toLocaleString("en-US", { style: "currency", currency: "USD" }) : "—";
const shortAccount = (value: string) => value.length > 4 ? `•••• ${value.slice(-4)}` : value;
const firstValue = (...values: (number | undefined)[]) => values.find((value) => Number.isFinite(value));

function accountDetail(accounts: SchwabAccountDetail[], accountNumber: string | undefined) {
  if (!accountNumber) return undefined;
  return accounts.find((row) => row.securitiesAccount?.accountNumber === accountNumber);
}

export function SchwabTrading() {
  const [status, setStatus] = useState<SchwabStatus | null>(null);
  const [accounts, setAccounts] = useState<SchwabAccounts | null>(null);
  const [selectedHash, setSelectedHash] = useState("");
  const [orders, setOrders] = useState<SchwabOrder[]>([]);
  const [preview, setPreview] = useState<SchwabOrderPreview | null>(null);
  const [symbol, setSymbol] = useState("");
  const [instruction, setInstruction] = useState<"BUY_TO_OPEN" | "SELL_TO_CLOSE">("BUY_TO_OPEN");
  const [quantity, setQuantity] = useState("1");
  const [limitPrice, setLimitPrice] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const selectedNumber = useMemo(
    () => accounts?.accountNumbers.find((account) => account.hashValue === selectedHash),
    [accounts, selectedHash],
  );
  const selectedDetail = useMemo(
    () => accountDetail(accounts?.accounts ?? [], selectedNumber?.accountNumber),
    [accounts, selectedNumber],
  );
  const positions = selectedDetail?.securitiesAccount?.positions ?? [];
  const securitiesAccount = selectedDetail?.securitiesAccount;
  const currentBalances = securitiesAccount?.currentBalances;
  const initialBalances = securitiesAccount?.initialBalances;
  const aggregatedBalance = selectedDetail?.aggregatedBalance;

  const loadAccounts = async () => {
    setBusy("accounts");
    const result = await getSchwabAccounts();
    setBusy(null);
    if (!result.accounts) {
      setMessage({ ok: false, text: result.error ?? "Could not load Schwab account data." });
      return;
    }
    setAccounts(result.accounts);
    setSelectedHash((current) => result.accounts?.accountNumbers.some((row) => row.hashValue === current)
      ? current
      : result.accounts?.accountNumbers[0]?.hashValue ?? "");
    setMessage(null);
  };

  useEffect(() => {
    let active = true;
    void getSchwabStatus().then((result) => {
      if (!active) return;
      if (!result.status) {
        setMessage({ ok: false, text: result.error ?? "Could not check the Schwab connection." });
        return;
      }
      setStatus(result.status);
      if (result.status.connected) {
        void getSchwabAccounts().then((accountsResult) => {
          if (!active) return;
          if (!accountsResult.accounts) {
            setMessage({ ok: false, text: accountsResult.error ?? "Could not load Schwab account data." });
            return;
          }
          setAccounts(accountsResult.accounts);
          setSelectedHash(accountsResult.accounts.accountNumbers[0]?.hashValue ?? "");
        });
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!status?.connected || !selectedHash) return;
    let active = true;
    void getSchwabOrders(selectedHash).then((result) => {
      if (!active) return;
      if (result.orders) setOrders(result.orders);
      else setMessage({ ok: false, text: result.error ?? "Could not load recent Schwab orders." });
    });
    return () => { active = false; };
  }, [status?.connected, selectedHash]);

  const startConnect = async () => {
    setBusy("connect");
    const result = await connectSchwab();
    if (result.authorizeUrl) return window.location.assign(result.authorizeUrl);
    setBusy(null);
    setMessage({ ok: false, text: result.error ?? "Could not start Schwab authorization." });
  };

  const unlink = async () => {
    setBusy("disconnect");
    const result = await disconnectSchwab();
    setBusy(null);
    if (result.error) {
      setMessage({ ok: false, text: result.error });
      return;
    }
    setStatus({ connected: false, ordersEnabled: false, linkedAt: null });
    setAccounts(null);
    setSelectedHash("");
    setOrders([]);
    setPreview(null);
    setMessage({ ok: true, text: "Disconnected from TradeHax. Revoke the app's access in Schwab settings too if you want to end its authorization." });
  };

  const createPreview = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedHash) return;
    setBusy("preview");
    const result = await previewSchwabOrder({
      accountHash: selectedHash,
      symbol,
      instruction,
      quantity: Number(quantity),
      limitPrice: Number(limitPrice),
    });
    setBusy(null);
    if (!result.preview) {
      setPreview(null);
      setMessage({ ok: false, text: result.error ?? "Could not preview this order." });
      return;
    }
    setPreview(result.preview);
    setMessage({ ok: true, text: "Review the order details below. No order has been sent yet." });
  };

  const confirmOrder = async () => {
    if (!preview) return;
    const side = preview.order.instruction === "BUY_TO_OPEN" ? "Buy to open" : "Sell to close";
    const premium = preview.estimatedDebit > 0
      ? `Estimated maximum premium at the limit: ${money(preview.maximumLoss)} (plus fees).`
      : `Estimated credit at the limit: ${money(preview.estimatedCredit)}.`;
    const confirmed = window.confirm(`${side} ${preview.order.quantity} ${preview.order.symbol} at a ${money(Number(preview.order.limitPrice))} limit? ${premium} This is a live brokerage order.`);
    if (!confirmed) return;
    setBusy("submit");
    setPreview(null);
    const result = await submitSchwabOrder(preview.approvalToken);
    setBusy(null);
    if (result.error) {
      setMessage({ ok: false, text: `${result.error} Check Schwab order history before attempting another order.` });
      return;
    }
    setMessage({ ok: true, text: `Order submitted${result.orderId ? ` (ID ${result.orderId})` : ""}. Check Schwab for its current status and fill.` });
    if (selectedHash) {
      const recent = await getSchwabOrders(selectedHash);
      if (recent.orders) setOrders(recent.orders);
    }
  };

  const changedOrder = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setPreview(null);
  };

  return (
    <section className="surface grid gap-4 p-5 md:col-span-2 md:p-6" aria-labelledby="schwab-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="schwab-heading" className="section-title flex items-center gap-2"><Link2 className="size-4" />Schwab brokerage</h2>
          <p className="mt-1 text-[13px] text-muted-foreground">Link through Schwab&apos;s secure OAuth consent page. Credentials stay on the server; account data is only returned to your signed-in account.</p>
        </div>
        {status?.connected ? (
          <button type="button" onClick={() => void unlink()} disabled={busy === "disconnect"} className="btn-ghost h-9 px-3 text-[13px]">
            <Unlink className="mr-1.5 size-4" />{busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
          </button>
        ) : null}
      </div>

      {message ? <p role="status" className={`rounded-lg border-l-2 px-3 py-2 text-[13px] ${message.ok ? "border-l-bullish" : "border-l-bearish"}`}>{message.text}</p> : null}
      {!status?.connected ? (
        <div>
          <button type="button" onClick={() => void startConnect()} disabled={busy === "connect"} className="btn-ghost h-10 px-4 text-[13px]">
            <Link2 className="mr-1.5 size-4" />{busy === "connect" ? "Opening Schwab…" : "Connect Schwab"}
          </button>
          <p className="mt-2 text-[12px] text-muted-foreground">Requires a Schwab developer app approved for Trader API access. Connecting never submits a trade.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[13px] text-bullish"><ShieldCheck className="size-4" />Connected · {status.ordersEnabled ? "live limit orders enabled" : "live orders disabled"}</p>
            <button type="button" onClick={() => void loadAccounts()} disabled={busy === "accounts"} className="btn-ghost h-9 px-3 text-[13px]">
              <RefreshCw className={`mr-1.5 size-4 ${busy === "accounts" ? "animate-spin" : ""}`} />Refresh account data
            </button>
          </div>

          {accounts?.accountNumbers.length ? (
            <label className="grid max-w-sm gap-1 text-[12px] text-muted-foreground">
              Brokerage account
              <select value={selectedHash} onChange={(event) => { setSelectedHash(event.target.value); setPreview(null); }} className="h-10 rounded-lg border border-white/10 bg-background px-3 text-[14px] text-foreground">
                {accounts.accountNumbers.map((account) => (
                  <option key={account.hashValue} value={account.hashValue}>
                    {accountDetail(accounts.accounts, account.accountNumber)?.securitiesAccount?.displayAcctId ?? shortAccount(account.accountNumber)}
                  </option>
                ))}
              </select>
            </label>
          ) : busy === "accounts" ? <p className="text-[13px] text-muted-foreground">Loading linked accounts…</p> : <p className="text-[13px] text-muted-foreground">No linked accounts were returned.</p>}

          {securitiesAccount ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-muted-foreground">{securitiesAccount.type ?? "Brokerage account"}{securitiesAccount.isClosingOnlyRestricted ? " · closing-only restriction" : ""}{securitiesAccount.isDayTrader ? " · pattern day trader" : ""}</p>
                {typeof securitiesAccount.roundTrips === "number" ? <p className="text-[12px] text-muted-foreground">Round trips: {securitiesAccount.roundTrips}</p> : null}
              </div>
              <dl className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 p-3 text-[13px] md:grid-cols-3">
                <div><dt className="text-muted-foreground">Cash balance</dt><dd className="mt-1">{money(firstValue(currentBalances?.cashBalance, initialBalances?.cashBalance))}</dd></div>
                <div><dt className="text-muted-foreground">Available to trade</dt><dd className="mt-1">{money(firstValue(currentBalances?.cashAvailableForTrading, currentBalances?.buyingPower, initialBalances?.cashAvailableForTrading))}</dd></div>
                <div><dt className="text-muted-foreground">Available to withdraw</dt><dd className="mt-1">{money(firstValue(currentBalances?.cashAvailableForWithdrawal, currentBalances?.availableFunds, initialBalances?.cashAvailableForWithdrawal))}</dd></div>
                <div><dt className="text-muted-foreground">Liquidation value</dt><dd className="mt-1">{money(firstValue(aggregatedBalance?.currentLiquidationValue, currentBalances?.liquidationValue, aggregatedBalance?.liquidationValue, initialBalances?.liquidationValue))}</dd></div>
                <div><dt className="text-muted-foreground">Long options value</dt><dd className="mt-1">{money(firstValue(currentBalances?.longOptionMarketValue, initialBalances?.longOptionMarketValue))}</dd></div>
                <div><dt className="text-muted-foreground">Intraday buying power</dt><dd className="mt-1">{money(firstValue(aggregatedBalance?.currentIntradayBuyingPowerAmount, aggregatedBalance?.intradayBuyingPowerAmount))}</dd></div>
              </dl>
              <div>
                <h3 className="text-[13px] font-semibold">Positions</h3>
                {positions.length ? (
                  <div className="mt-2 grid gap-2">
                    {positions.map((position, index) => (
                      <div key={`${position.instrument?.symbol ?? "position"}-${index}`} className="flex flex-wrap justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-[12px]">
                        <span className="font-mono">{position.instrument?.symbol ?? position.instrument?.description ?? "Unknown instrument"}</span>
                        <span className="text-muted-foreground">Long {position.longQuantity ?? 0} · Short {position.shortQuantity ?? 0} · Value {money(position.marketValue)}</span>
                      </div>
                    ))}
                  </div>
                ) : <p className="mt-1 text-[12px] text-muted-foreground">No positions reported for this account.</p>}
              </div>
            </>
          ) : null}

          <div>
            <h3 className="text-[13px] font-semibold">Recent orders</h3>
            {orders.length ? (
              <div className="mt-2 grid gap-2">
                {orders.slice(0, 8).map((order, index) => (
                  <div key={order.orderId ?? `${order.enteredTime ?? "order"}-${index}`} className="flex flex-wrap justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-[12px]">
                    <span>#{order.orderId ?? "—"} · {order.status ?? "Status unavailable"}</span>
                    <span className="text-muted-foreground">{order.orderType ?? "Order"}{order.price != null ? ` · ${money(Number(order.price))}` : ""}{order.enteredTime ? ` · ${new Date(order.enteredTime).toLocaleString()}` : ""}</span>
                  </div>
                ))}
              </div>
            ) : <p className="mt-1 text-[12px] text-muted-foreground">No recent orders returned.</p>}
          </div>

          <form onSubmit={(event) => void createPreview(event)} className="grid gap-3 rounded-lg border border-white/10 p-3 md:grid-cols-2">
            <div className="md:col-span-2">
              <h3 className="text-[13px] font-semibold">Manual option order</h3>
              <p className="mt-1 text-[12px] text-muted-foreground">Single-leg, long-option limit orders only. Each order needs a separate preview and confirmation; no strategy auto-submits trades.</p>
            </div>
            <label className="grid gap-1 text-[12px] text-muted-foreground">
              OCC option symbol (21 characters)
              <input required value={symbol} onChange={(event) => changedOrder(setSymbol)(event.target.value.toUpperCase())} placeholder="SPY   261220C00600000" autoComplete="off" spellCheck={false} className="h-10 rounded-lg border border-white/10 bg-background px-3 font-mono text-[14px] text-foreground" />
            </label>
            <label className="grid gap-1 text-[12px] text-muted-foreground">
              Action
              <select value={instruction} onChange={(event) => { setInstruction(event.target.value === "SELL_TO_CLOSE" ? "SELL_TO_CLOSE" : "BUY_TO_OPEN"); setPreview(null); }} className="h-10 rounded-lg border border-white/10 bg-background px-3 text-[14px] text-foreground">
                <option value="BUY_TO_OPEN">Buy to open</option>
                <option value="SELL_TO_CLOSE">Sell to close</option>
              </select>
            </label>
            <label className="grid gap-1 text-[12px] text-muted-foreground">
              Contracts
              <input required type="number" min="1" max="100" step="1" value={quantity} onChange={(event) => changedOrder(setQuantity)(event.target.value)} className="h-10 rounded-lg border border-white/10 bg-background px-3 text-[14px] text-foreground" />
            </label>
            <label className="grid gap-1 text-[12px] text-muted-foreground">
              Limit price per contract
              <input required type="number" min="0.01" step="0.01" value={limitPrice} onChange={(event) => changedOrder(setLimitPrice)(event.target.value)} className="h-10 rounded-lg border border-white/10 bg-background px-3 text-[14px] text-foreground" />
            </label>
            <button type="submit" disabled={!status.ordersEnabled || !selectedHash || busy === "preview" || busy === "submit"} className="btn-primary h-10 px-4 text-[13px] md:col-span-2">
              {busy === "preview" ? "Checking order…" : status.ordersEnabled ? "Preview order" : "Live orders disabled"}
            </button>
          </form>

          {preview ? (
            <div className="grid gap-3 rounded-lg border border-gold/40 bg-gold/5 p-3">
              <div className="flex items-center gap-2 text-[13px] font-semibold"><ShieldCheck className="size-4 text-gold" />Approval required · expires in {preview.expiresIn}s</div>
              <p className="text-[13px]">{preview.order.instruction === "BUY_TO_OPEN" ? <ArrowUpRight className="mr-1 inline size-4 text-bullish" /> : <ArrowDownRight className="mr-1 inline size-4 text-bearish" />}{preview.order.instruction.replaceAll("_", " ")} {preview.order.quantity} × <span className="font-mono">{preview.order.symbol}</span> at ${preview.order.limitPrice}</p>
              <p className="text-[12px] text-muted-foreground">
                {preview.estimatedDebit > 0 ? `Maximum premium loss estimate: ${money(preview.maximumLoss)} plus fees.` : `Estimated sale credit: ${money(preview.estimatedCredit)}.`}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void confirmOrder()} disabled={busy === "submit"} className="btn-primary h-10 px-4 text-[13px]">{busy === "submit" ? "Submitting…" : "Confirm and send live order"}</button>
                <button type="button" onClick={() => setPreview(null)} disabled={busy === "submit"} className="btn-ghost h-10 px-4 text-[13px]">Cancel preview</button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
