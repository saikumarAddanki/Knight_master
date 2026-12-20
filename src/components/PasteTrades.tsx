"use client";

import { useMemo, useState, useTransition } from "react";
import { addTradesFromText, addManualTrade, type ActionState } from "@/app/actions";
import type { Target } from "@/lib/types";
import { parseTrades } from "@/lib/core/parser";
import { dt, tone, usd } from "@/lib/format";

const EXAMPLE = "BTC Buy 1 46,429.92 46,404.81 46,511.78 46,404.81 56026974 Dec 20, 3:35:20 PM Dec 20, 3:37:28 PM 0 Stop Loss -25.11";

export function AddTrades({ target }: { target: Target }) {
  const [tab, setTab] = useState<"paste" | "manual">("paste");
  return (
    <div className="card p-5">
      <div className="mb-4 flex items-center gap-2">
        <h3 className="mr-3 font-bold text-white">Add trades</h3>
        {(["paste", "manual"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)}
            className={`rounded-lg px-3 py-1 text-sm font-semibold ${tab === t ? "bg-white text-slate-900" : "bg-slate-800/60 text-slate-400"}`}>
            {t === "paste" ? "📋 Paste from Exness" : "✍️ Manual"}
          </button>
        ))}
      </div>
      {tab === "paste" ? <Paste target={target} /> : <Manual target={target} />}
    </div>
  );
}

function Paste({ target }: { target: Target }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  const parsed = useMemo(() => (text.trim() ? parseTrades(text) : null), [text]);

  function save() {
    start(async () => {
      const r = await addTradesFromText(target, text);
      setResult(r);
      if (r?.ok) setText("");
    });
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-400">Copy one or many rows from Exness (or MT5) and paste them below. We extract everything automatically.</p>
      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3">
        <div className="text-[11px] font-bold uppercase tracking-wider text-blue-400">Example (Exness format)</div>
        <code className="mt-1 block break-words font-mono text-xs text-slate-400">{EXAMPLE}</code>
      </div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setResult(null); }} rows={4}
        placeholder="Paste your trade text here…" className="input font-mono text-xs" />

      {parsed && (
        <div className="space-y-2">
          {parsed.trades.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-800">
              <table className="w-full min-w-[640px] text-xs">
                <thead><tr className="text-left text-slate-500"><th className="p-2">Symbol</th><th className="p-2">Side</th><th className="p-2">Lots</th><th className="p-2">Open</th><th className="p-2">Close</th><th className="p-2">Opened</th><th className="p-2">Closed</th><th className="p-2">Reason</th><th className="p-2 text-right">Profit</th></tr></thead>
                <tbody>
                  {parsed.trades.map((t) => (
                    <tr key={t.dedupeKey} className="border-t border-slate-800">
                      <td className="p-2 font-semibold text-white">{t.symbol}</td>
                      <td className={`p-2 font-semibold uppercase ${t.side === "buy" ? "text-sky-400" : "text-orange-400"}`}>{t.side}</td>
                      <td className="p-2">{t.lots}</td><td className="p-2">{t.openPrice}</td><td className="p-2">{t.closePrice}</td>
                      <td className="p-2 text-slate-400">{dt(t.openTime)}</td><td className="p-2 text-slate-400">{dt(t.closeTime)}</td>
                      <td className="p-2 text-slate-400">{t.closeReason ?? "—"}</td>
                      <td className={`p-2 text-right font-semibold ${tone(t.profit)}`}>{usd(t.profit, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {parsed.trades.flatMap((t) => t.warnings).map((w, i) => <p key={i} className="text-xs text-amber-400">⚠ {w}</p>)}
          {parsed.unparsed && <p className="text-xs text-amber-400">Couldn’t read: “{parsed.unparsed.slice(0, 120)}”</p>}
          {parsed.trades.length === 0 && <p className="text-xs text-rose-400">No trade found in this text.</p>}
          <p className="text-xs text-slate-500">Times are saved exactly as Exness shows them. Rows without a year use the most recent matching date.</p>
        </div>
      )}

      {result && <p className={`text-sm ${result.ok ? "text-emerald-400" : "text-rose-400"}`}>{result.message}</p>}
      <div className="flex gap-2">
        <button onClick={save} disabled={pending || !parsed?.trades.length} className="btn btn-primary">
          {pending ? "Saving…" : `Add ${parsed?.trades.length || ""} trade${parsed?.trades.length === 1 ? "" : "s"}`.trim()}
        </button>
        <button onClick={() => { setText(""); setResult(null); }} className="btn btn-ghost">Clear</button>
      </div>
    </div>
  );
}

function Manual({ target }: { target: Target }) {
  const [result, setResult] = useState<ActionState>(null);
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        start(async () => {
          const r = await addManualTrade(target, null, data);
          setResult(r);
          if (r?.ok) form.reset();
        });
      }}
      className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <label><span className="label">Symbol</span><input name="symbol" defaultValue="XAU/USD" required className="input mt-1" /></label>
      <label><span className="label">Side</span><select name="side" className="input mt-1"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <label><span className="label">Lots</span><input name="lots" type="number" step="0.01" min="0.01" required className="input mt-1" /></label>
      <label><span className="label">Profit ($)</span><input name="profit" type="number" step="0.01" required className="input mt-1" /></label>
      <label><span className="label">Open price</span><input name="open_price" type="number" step="any" min="0" required className="input mt-1" /></label>
      <label><span className="label">Close price</span><input name="close_price" type="number" step="any" min="0" required className="input mt-1" /></label>
      <label><span className="label">Open time</span><input name="open_time" type="datetime-local" required className="input mt-1" /></label>
      <label><span className="label">Close time</span><input name="close_time" type="datetime-local" required className="input mt-1" /></label>
      <div className="sm:col-span-2 lg:col-span-4">
        {result && <p className={`mb-2 text-sm ${result.ok ? "text-emerald-400" : "text-rose-400"}`}>{result.message}</p>}
        <button disabled={pending} className="btn btn-primary">{pending ? "Saving…" : "Add trade"}</button>
      </div>
    </form>
  );
}
