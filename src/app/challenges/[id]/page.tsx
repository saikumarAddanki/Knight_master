import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { evaluate } from "@/lib/core/rules";
import { computeStats } from "@/lib/core/stats";
import { toRules, toStatTrade, toTradeLite, type ChallengeRow, type TradeRow } from "@/lib/types";
import { fetchAll } from "@/lib/data";
import { computeDiscipline } from "@/lib/core/discipline";
import { loadRules, toTradeView, TRADE_SELECT } from "@/lib/views";
import { PnlCalendar } from "@/components/PnlCalendar";
import { DisciplineCard } from "@/components/DisciplineCard";
import { day, pct, usd } from "@/lib/format";
import { Breakdown, Gauge, Money, PhaseBadge, Stat, StatusBadge } from "@/components/ui";
import { AddTrades } from "@/components/PasteTrades";
import { TradesTable } from "@/components/TradesTable";
import { EquityChart } from "@/components/EquityChart";
import { ChallengeNotes, DeleteChallengeButton, StartFundedButton } from "@/components/ChallengeActions";

export default async function ChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: c } = await supabase.from("challenges").select("*").eq("id", id).maybeSingle<ChallengeRow>();
  if (!c) notFound();
  const [trades, { data: child }, { active: rules_ }] = await Promise.all([
    fetchAll<TradeRow>((from, to) =>
      supabase.from("trades").select(TRADE_SELECT).eq("challenge_id", id).order("close_time", { ascending: false }).order("id").range(from, to),
    ),
    supabase.from("challenges").select("id").eq("parent_challenge_id", id).maybeSingle(),
    loadRules(supabase),
  ]);
  const target = { kind: "challenge" as const, id };
  const discipline = computeDiscipline(
    trades.map((t) => ({ profit: Number(t.profit), checks: (t.trade_checks ?? []).map((c) => ({ title: c.rule_title, followed: c.followed })) })),
  );

  const rules = toRules(c);
  const ev = evaluate(rules, trades.map(toTradeLite));
  const counted = trades.filter((t) => !ev.endedAt || t.close_time <= ev.endedAt);
  const stats = computeStats(counted.map(toStatTrade));
  const size = rules.accountSize;
  const active = c.status === "active";

  const views = trades.map((t) => toTradeView(t, !!ev.endedAt && t.close_time > ev.endedAt));

  const latestLoss = ev.latestDay && ev.latestDay.pnl < 0 ? -ev.latestDay.pnl : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-white">{c.name}</h1>
            <PhaseBadge phase={c.phase} /><StatusBadge status={c.status} />
          </div>
          <p className="mt-1 text-sm text-slate-400">
            {usd(size)} · started {day(c.started_at)} · daily loss {c.max_daily_loss_pct}% · total loss {c.max_total_loss_pct}%{c.trailing_loss ? " trailing" : ""}
            {c.profit_target_pct != null ? ` · target ${c.profit_target_pct}%` : ""} · 1:{c.leverage}
          </p>
        </div>
        <div className="flex gap-2">
          <a href={`/challenges/${id}/export`} className="btn btn-ghost">Export CSV</a>
          <DeleteChallengeButton id={id} />
        </div>
      </div>

      {c.status !== "active" && (
        <div className={`card p-5 ${c.status === "passed" ? "!border-emerald-500/50 bg-emerald-500/5" : "!border-rose-500/50 bg-rose-500/5"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className={`text-2xl font-extrabold ${c.status === "passed" ? "text-emerald-400" : "text-rose-400"}`}>
                {c.status === "passed" ? "✅ Challenge PASSED" : "❌ Challenge FAILED"}
              </div>
              <p className="mt-1 text-sm text-slate-300">{c.result_reason}</p>
              <p className="mt-1 text-xs text-slate-500">Ended {day(c.ended_at)} · final balance {usd(Number(c.final_balance ?? ev.balance))}
                {ev.tradesIgnored > 0 && ` · ${ev.tradesIgnored} later trade(s) ignored`}</p>
            </div>
            {c.status === "passed" && c.phase === "evaluation" && (child ? (
              <Link href={`/challenges/${child.id}`} className="btn btn-primary">Open funded account →</Link>
            ) : <StartFundedButton id={id} />)}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Balance" value={usd(ev.balance)} />
        <Stat label="Net P/L" value={<Money n={ev.netProfit} />} sub={pct((ev.netProfit / size) * 100, 2) + " of account"} />
        <Stat label="Highest balance" value={usd(ev.highWaterMark)} />
        <Stat label={c.phase === "funded" ? "Payout available" : "Loss floor"} value={ev.payout != null ? usd(ev.payout) : usd(ev.lossFloor)}
          sub={ev.payout != null ? `${c.payout_split_pct}% of profit` : c.trailing_loss ? "trails your peak" : "fixed"} />
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {ev.profitTargetAmount != null ? (
          <Gauge label="Profit target" danger={false} used={Math.max(0, ev.netProfit)} limit={ev.profitTargetAmount}
            caption={`${usd(Math.max(0, ev.netProfit))} of ${usd(ev.profitTargetAmount)}`} />
        ) : (
          <div className="card p-4"><div className="label">Profit target</div><div className="mt-2 text-lg font-bold text-white">None</div><div className="mt-1 text-xs text-slate-500">Funded accounts have no target.</div></div>
        )}
        <Gauge label="Daily loss (latest trading day)" used={latestLoss} limit={ev.dailyLossLimit}
          caption={<>{ev.latestDay ? `${ev.latestDay.date}: ` : ""}{usd(latestLoss)} of {usd(ev.dailyLossLimit)} limit{ev.worstDay ? ` · worst day ${usd(ev.worstDay.loss)}` : ""}</>} />
        <Gauge label={`Total loss${c.trailing_loss ? " (trailing)" : ""}`} used={Math.max(0, ev.totalLossLimit - ev.bufferToFloor)} limit={ev.totalLossLimit}
          caption={`${usd(ev.bufferToFloor)} left above the ${usd(ev.lossFloor)} floor`} />
      </div>

      <EquityChart points={ev.equity} accountSize={size} floor={ev.lossFloor} target={ev.profitTargetAmount} />

      <PnlCalendar trades={counted.map((t) => ({ closeTime: t.close_time, profit: Number(t.profit), symbol: t.symbol, side: t.side }))} />

      {active && <AddTrades target={target} />}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Trades <span className="text-sm font-normal text-slate-500">({trades.length})</span></h2>
        <TradesTable target={target} trades={views} canEdit={active} rules={rules_} />
      </section>

      {stats.count > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Analytics</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Win rate" value={pct(stats.winRate)} sub={`${stats.wins}W / ${stats.losses}L`} />
            <Stat label="Profit factor" value={stats.profitFactor ?? "—"} />
            <Stat label="Expectancy" value={<Money n={stats.expectancy ?? 0} />} sub="per trade" />
            <Stat label="Avg win / loss" value={<><span className="text-emerald-400">{usd(stats.avgWin)}</span> <span className="text-slate-600">/</span> <span className="text-rose-400">{usd(stats.avgLoss)}</span></>} />
            <Stat label="Best trade" value={<Money n={stats.best ?? 0} />} />
            <Stat label="Worst trade" value={<Money n={stats.worst ?? 0} />} />
            <Stat label="Max losing streak" value={stats.maxConsecLosses} sub={`best win streak ${stats.maxConsecWins}`} />
            <Stat label="Avg hold" value={`${Math.round(stats.avgHoldMinutes ?? 0)} min`} sub={`${stats.totalLots} lots total`} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <Breakdown title="By symbol" rows={stats.bySymbol} />
            <Breakdown title="By weekday" rows={stats.byWeekday} />
          </div>
        </section>
      )}

      <DisciplineCard d={discipline} />

      <ChallengeNotes id={id} initial={c.notes ?? ""} />
    </div>
  );
}
