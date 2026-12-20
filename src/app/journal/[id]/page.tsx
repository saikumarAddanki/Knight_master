import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { computeStats, equityCurve } from "@/lib/core/stats";
import { computeDiscipline } from "@/lib/core/discipline";
import { fetchAll } from "@/lib/data";
import { loadRules, toTradeView, TRADE_SELECT } from "@/lib/views";
import { toStatTrade, type JournalRow, type TradeRow } from "@/lib/types";
import { pct, usd } from "@/lib/format";
import { Breakdown, Money, Stat } from "@/components/ui";
import { AddTrades } from "@/components/PasteTrades";
import { TradesTable } from "@/components/TradesTable";
import { EquityChart } from "@/components/EquityChart";
import { PnlCalendar } from "@/components/PnlCalendar";
import { DisciplineCard } from "@/components/DisciplineCard";
import { JournalForm } from "@/components/JournalForm";
import { DeleteJournalButton } from "@/components/ChallengeActions";

export default async function JournalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: j } = await supabase.from("journals").select("*").eq("id", id).maybeSingle<JournalRow>();
  if (!j) notFound();

  const [trades, { active }] = await Promise.all([
    fetchAll<TradeRow>((from, to) =>
      supabase.from("trades").select(TRADE_SELECT).eq("journal_id", id).order("close_time", { ascending: false }).order("id").range(from, to),
    ),
    loadRules(supabase),
  ]);

  const start = Number(j.starting_balance);
  const stats = computeStats(trades.map(toStatTrade));
  const curve = equityCurve(start, trades.map((t) => ({ closeTime: t.close_time, profit: Number(t.profit) })));
  const balance = curve[curve.length - 1].balance;
  const discipline = computeDiscipline(
    trades.map((t) => ({ profit: Number(t.profit), checks: (t.trade_checks ?? []).map((c) => ({ title: c.rule_title, followed: c.followed })) })),
  );
  const target = { kind: "journal" as const, id };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/journal" className="text-xs text-slate-500 hover:text-slate-300">← All journals</Link>
          <h1 className="text-2xl font-bold text-white">{j.name}</h1>
          <p className="text-sm text-slate-400">{j.broker} · {j.currency}{start > 0 ? ` · starting ${usd(start)}` : ""}</p>
        </div>
        <div className="flex gap-2">
          <a href={`/journal/${id}/export`} className="btn btn-ghost">Export CSV</a>
          <DeleteJournalButton id={id} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={start > 0 ? "Balance" : "Net P/L"} value={start > 0 ? usd(balance) : <Money n={stats.netProfit} />} sub={start > 0 ? <Money n={stats.netProfit} /> : `${stats.count} trades`} />
        <Stat label="Win rate" value={pct(stats.winRate)} sub={`${stats.wins}W / ${stats.losses}L`} />
        <Stat label="Profit factor" value={stats.profitFactor ?? "—"} />
        <Stat label="Expectancy" value={<Money n={stats.expectancy ?? 0} />} sub="per trade" />
      </div>

      <PnlCalendar trades={trades.map((t) => ({ closeTime: t.close_time, profit: Number(t.profit), symbol: t.symbol, side: t.side }))} />

      {trades.length > 1 && <EquityChart points={curve} accountSize={start} floor={null} target={null} />}

      <AddTrades target={target} />

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Trades <span className="text-sm font-normal text-slate-500">({trades.length})</span></h2>
        <TradesTable target={target} trades={trades.map((t) => toTradeView(t))} canEdit rules={active} />
      </section>

      <DisciplineCard d={discipline} />

      {stats.count > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Analytics</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Avg win / loss" value={<><span className="text-emerald-400">{usd(stats.avgWin)}</span> <span className="text-slate-600">/</span> <span className="text-rose-400">{usd(stats.avgLoss)}</span></>} />
            <Stat label="Best / worst" value={<><Money n={stats.best ?? 0} /> <span className="text-slate-600">/</span> <Money n={stats.worst ?? 0} /></>} />
            <Stat label="Max losing streak" value={stats.maxConsecLosses} sub={`best win streak ${stats.maxConsecWins}`} />
            <Stat label="Avg hold" value={`${Math.round(stats.avgHoldMinutes ?? 0)} min`} sub={`${stats.totalLots} lots total`} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Breakdown title="By symbol" rows={stats.bySymbol} />
            <Breakdown title="By weekday" rows={stats.byWeekday} />
          </div>
        </section>
      )}

      <details className="card p-5">
        <summary className="cursor-pointer font-bold text-white">Journal settings</summary>
        <div className="mt-4"><JournalForm journal={j} /></div>
      </details>
    </div>
  );
}
