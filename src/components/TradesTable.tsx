"use client";

import { Fragment, useState, useTransition } from "react";
import { deleteTrade, saveTradeChecks, saveTradeNotes, updateTrade, type ActionState } from "@/app/actions";
import { dt, tone, usd } from "@/lib/format";
import type { Target } from "@/lib/types";

export type TradeView = {
  id: string; symbol: string; side: "buy" | "sell"; lots: number; openPrice: number; closePrice: number;
  openTime: string; closeTime: string; profit: number; notes: string | null; tags: string[]; ignored: boolean;
  takeProfit: number | null; stopLoss: number | null; closeReason: string | null;
  checks: { itemId: string | null; title: string; followed: boolean }[];
};
export type RuleView = { id: string; title: string; description: string | null };

const local = (iso: string) => iso.slice(0, 16); // datetime-local value (wall-clock)

function Chip({ checks }: { checks: TradeView["checks"] }) {
  if (!checks.length) return <span className="text-xs text-slate-600">—</span>;
  const ok = checks.filter((c) => c.followed).length;
  const cls = ok === checks.length ? "bg-emerald-500/15 text-emerald-300" : ok === 0 ? "bg-rose-500/15 text-rose-300" : "bg-amber-500/15 text-amber-300";
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${cls}`}>{ok}/{checks.length} rules</span>;
}

export function TradesTable({
  target, trades, canEdit, rules,
}: { target: Target; trades: TradeView[]; canEdit: boolean; rules: RuleView[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!trades.length) return <div className="card p-6 text-center text-sm text-slate-500">No trades yet. Paste your first rows from Exness above.</div>;

  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-left">
            {["Closed", "Symbol", "Side", "Lots", "Open → Close", "Rules", "Profit", ""].map((h, i) => (
              <th key={i} className={`label p-3 ${h === "Profit" ? "text-right" : ""}`}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {trades.map((t) => (
            <Fragment key={t.id}>
              <tr className={`border-b border-slate-800/60 ${t.ignored ? "opacity-40" : ""}`}>
                <td className="p-3 text-slate-400">{dt(t.closeTime)}</td>
                <td className="p-3 font-semibold text-white">
                  {t.symbol}
                  {t.closeReason && <span className="ml-2 text-[10px] font-normal text-slate-500">{t.closeReason}</span>}
                  {t.ignored && <span className="ml-2 text-[10px] font-normal text-amber-400">after challenge ended</span>}
                </td>
                <td className={`p-3 font-semibold uppercase ${t.side === "buy" ? "text-sky-400" : "text-orange-400"}`}>{t.side}</td>
                <td className="p-3">{t.lots}</td>
                <td className="p-3 text-slate-400">{t.openPrice} → {t.closePrice}</td>
                <td className="p-3"><Chip checks={t.checks} /></td>
                <td className={`p-3 text-right font-semibold ${tone(t.profit)}`}>{usd(t.profit, true)}</td>
                <td className="whitespace-nowrap p-3 text-right">
                  <button onClick={() => setOpen(open === t.id ? null : t.id)} className="text-xs text-blue-400 hover:underline">
                    {open === t.id ? "Close" : "Details"}
                  </button>
                  {canEdit && (
                    <button disabled={pending} onClick={() => { if (confirm("Delete this trade?")) start(() => deleteTrade(target, t.id)); }}
                      className="ml-3 text-xs text-rose-400 hover:underline">Delete</button>
                  )}
                </td>
              </tr>
              {open === t.id && (
                <tr className="border-b border-slate-800/60 bg-slate-900/40">
                  <td colSpan={8} className="p-4">
                    <Panel target={target} t={t} canEdit={canEdit} rules={rules} onDone={() => setOpen(null)} />
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Panel({ target, t, canEdit, rules, onDone }: { target: Target; t: TradeView; canEdit: boolean; rules: RuleView[]; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  const [editing, setEditing] = useState(false);
  const [ticked, setTicked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rules.map((r) => [r.id, t.checks.find((c) => c.itemId === r.id)?.followed ?? false])),
  );
  const activeIds = new Set(rules.map((r) => r.id));
  const pastChecks = t.checks.filter((c) => !c.itemId || !activeIds.has(c.itemId));

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-3">
        <div className="label">Rules checklist</div>
        {rules.length === 0 ? (
          <p className="text-sm text-slate-500">You have no active rules yet. <a href="/rules" className="text-blue-400 hover:underline">Create your checklist</a>.</p>
        ) : (
          <>
            <ul className="space-y-2">
              {rules.map((r) => (
                <li key={r.id}>
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input type="checkbox" checked={ticked[r.id] ?? false} onChange={(e) => setTicked({ ...ticked, [r.id]: e.target.checked })}
                      className="mt-0.5 h-4 w-4 accent-emerald-500" />
                    <span>
                      <span className="text-sm text-slate-200">{r.title}</span>
                      {r.description && <span className="block text-xs text-slate-500">{r.description}</span>}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <button disabled={pending} className="btn btn-primary"
              onClick={() => start(async () => setMsg(await saveTradeChecks(t.id, rules.map((r) => ({ itemId: r.id, followed: ticked[r.id] ?? false })))))}>
              {pending ? "Saving…" : "Save checklist"}
            </button>
          </>
        )}
        {pastChecks.length > 0 && (
          <div className="text-xs text-slate-500">
            Earlier rules on this trade:{" "}
            {pastChecks.map((c, i) => <span key={i} className={c.followed ? "text-emerald-400" : "text-rose-400"}>{c.followed ? "✓" : "✗"} {c.title}{i < pastChecks.length - 1 ? " · " : ""}</span>)}
          </div>
        )}
        {msg && <p className={`text-xs ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.message}</p>}
      </div>

      <div className="space-y-3">
        <div className="label">Notes &amp; tags</div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            start(async () => { await saveTradeNotes(target, t.id, String(f.get("notes")), String(f.get("tags"))); onDone(); });
          }}
          className="space-y-2"
        >
          <textarea name="notes" defaultValue={t.notes ?? ""} rows={3} placeholder="Why did you take this trade? What did you learn?" className="input" />
          <input name="tags" defaultValue={t.tags.join(", ")} placeholder="tags: breakout, fomo, news" className="input" />
          <button disabled={pending} className="btn btn-ghost">Save notes</button>
        </form>
        {(t.takeProfit || t.stopLoss) && (
          <p className="text-xs text-slate-500">
            {t.stopLoss ? `SL ${t.stopLoss}` : ""}{t.stopLoss && t.takeProfit ? " · " : ""}{t.takeProfit ? `TP ${t.takeProfit}` : ""} · opened {dt(t.openTime)}
          </p>
        )}
        {canEdit && (
          <div>
            <button onClick={() => setEditing(!editing)} className="text-sm text-blue-400 hover:underline">{editing ? "Hide edit form" : "✏️ Edit trade details"}</button>
            {editing && <EditForm target={target} t={t} onDone={onDone} />}
          </div>
        )}
      </div>
    </div>
  );
}

function F({ label, name, ...rest }: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <label><span className="label">{label}</span><input name={name} className="input mt-1" {...rest} /></label>;
}

function EditForm({ target, t, onDone }: { target: Target; t: TradeView; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<ActionState>(null);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        start(async () => { const r = await updateTrade(target, t.id, data); setMsg(r); if (r?.ok) onDone(); });
      }}
      className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 p-3"
    >
      <F label="Symbol" name="symbol" defaultValue={t.symbol} required />
      <label><span className="label">Side</span>
        <select name="side" defaultValue={t.side} className="input mt-1"><option value="buy">Buy</option><option value="sell">Sell</option></select></label>
      <F label="Lots" name="lots" type="number" step="0.01" min="0.01" defaultValue={t.lots} required />
      <F label="Profit ($)" name="profit" type="number" step="0.01" defaultValue={t.profit} required />
      <F label="Open price" name="open_price" type="number" step="any" min="0" defaultValue={t.openPrice} required />
      <F label="Close price" name="close_price" type="number" step="any" min="0" defaultValue={t.closePrice} required />
      <F label="Stop loss" name="stop_loss" type="number" step="any" min="0" defaultValue={t.stopLoss ?? ""} />
      <F label="Take profit" name="take_profit" type="number" step="any" min="0" defaultValue={t.takeProfit ?? ""} />
      <F label="Open time" name="open_time" type="datetime-local" defaultValue={local(t.openTime)} required />
      <F label="Close time" name="close_time" type="datetime-local" defaultValue={local(t.closeTime)} required />
      <div className="col-span-2 flex items-center gap-3">
        <button disabled={pending} className="btn btn-primary">{pending ? "Saving…" : "Save changes"}</button>
        {msg && <span className={`text-xs ${msg.ok ? "text-emerald-400" : "text-rose-400"}`}>{msg.message}</span>}
      </div>
    </form>
  );
}
