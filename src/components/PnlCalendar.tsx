"use client";

import { useMemo, useState } from "react";
import { aggregateDays, buildMonth } from "@/lib/core/calendar";
import { dt, tone, usd } from "@/lib/format";

export type CalTradeView = { closeTime: string; profit: number; symbol: string; side: "buy" | "sell" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const compact = (n: number) => {
  const a = Math.abs(n);
  const s = a >= 1000 ? `${(a / 1000).toFixed(1)}k` : a.toFixed(2);
  return `${n < 0 ? "-" : "+"}$${s}`;
};

export function PnlCalendar({ trades, title = "P/L calendar" }: { trades: CalTradeView[]; title?: string }) {
  const days = useMemo(() => aggregateDays(trades), [trades]);
  const latest = useMemo(() => trades.reduce((m, t) => (t.closeTime > m ? t.closeTime : m), ""), [trades]);
  const [cursor, setCursor] = useState(() => {
    const d = latest ? new Date(latest) : new Date();
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
  });
  const [selected, setSelected] = useState<string | null>(null);

  const view = useMemo(() => buildMonth(cursor.y, cursor.m, days), [cursor, days]);
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(cursor.y, cursor.m + delta, 1));
    setCursor({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
    setSelected(null);
  };
  const dayTrades = selected ? trades.filter((t) => t.closeTime.startsWith(selected)).sort((a, b) => (a.closeTime < b.closeTime ? -1 : 1)) : [];

  return (
    <div className="card p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="label mr-2">{title}</span>
          <button onClick={() => shift(-1)} className="btn btn-ghost !px-3 !py-1" aria-label="Previous month">‹</button>
          <span className="min-w-36 text-center font-bold text-white">{MONTHS[cursor.m]} {cursor.y}</span>
          <button onClick={() => shift(1)} className="btn btn-ghost !px-3 !py-1" aria-label="Next month">›</button>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <span className="text-slate-400">Month <b className={tone(view.total)}>{usd(view.total, true)}</b></span>
          <span className="text-slate-400">{view.tradeDays} days · <span className="text-emerald-400">{view.winDays} green</span> · <span className="text-rose-400">{view.lossDays} red</span></span>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(7,minmax(0,1fr))_minmax(64px,0.8fr)] gap-1.5 text-center">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Week"].map((d) => (
          <div key={d} className="py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{d}</div>
        ))}
        {view.weeks.map((w, wi) => (
          <Week key={wi} week={w} selected={selected} onSelect={(d) => setSelected(selected === d ? null : d)} />
        ))}
      </div>

      {selected && (
        <div className="mt-4 rounded-xl border border-slate-800 p-3">
          <div className="mb-2 text-sm font-semibold text-white">
            {selected} · <span className={tone(days.get(selected)?.pnl ?? 0)}>{usd(days.get(selected)?.pnl ?? 0, true)}</span>
          </div>
          {dayTrades.length === 0 ? <p className="text-sm text-slate-500">No trades closed this day.</p> : (
            <ul className="space-y-1 text-sm">
              {dayTrades.map((t, i) => (
                <li key={i} className="flex justify-between gap-3 text-slate-300">
                  <span>{dt(t.closeTime)} · <b className="text-white">{t.symbol}</b> <span className={t.side === "buy" ? "text-sky-400" : "text-orange-400"}>{t.side.toUpperCase()}</span></span>
                  <b className={tone(t.profit)}>{usd(t.profit, true)}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

function Week({ week, selected, onSelect }: { week: ReturnType<typeof buildMonth>["weeks"][number]; selected: string | null; onSelect: (d: string) => void }) {
  return (
    <>
      {week.cells.map((c) => {
        const a = c.agg;
        const color = !c.inMonth ? "border-transparent bg-transparent opacity-30"
          : !a ? "border-slate-800/70 bg-slate-900/40"
          : a.pnl > 0 ? "border-emerald-500/40 bg-emerald-500/15"
          : a.pnl < 0 ? "border-rose-500/40 bg-rose-500/15"
          : "border-slate-600/50 bg-slate-700/20";
        return (
          <button key={c.date} disabled={!c.inMonth} onClick={() => onSelect(c.date)}
            className={`flex h-[74px] flex-col items-start justify-between rounded-lg border p-1.5 text-left transition hover:brightness-125 ${color} ${selected === c.date ? "ring-2 ring-blue-400" : ""}`}>
            <span className="text-[11px] text-slate-400">{c.day}</span>
            {a && c.inMonth && (
              <span className="w-full text-center">
                <span className={`block text-[13px] font-bold leading-tight ${tone(a.pnl)}`}>{compact(a.pnl)}</span>
                <span className="block text-[10px] text-slate-400">{a.count} trade{a.count === 1 ? "" : "s"}</span>
              </span>
            )}
          </button>
        );
      })}
      <div className={`flex h-[74px] flex-col items-center justify-center rounded-lg border border-slate-800/70 bg-slate-900/60 ${week.count ? "" : "opacity-40"}`}>
        <span className={`text-[13px] font-bold ${tone(week.pnl)}`}>{week.count ? compact(week.pnl) : "—"}</span>
        <span className="text-[10px] text-slate-500">{week.count} trades</span>
      </div>
    </>
  );
}
