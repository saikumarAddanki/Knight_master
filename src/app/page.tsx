import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { evaluate } from "@/lib/core/rules";
import { computeStats } from "@/lib/core/stats";
import { toRules, toStatTrade, toTradeLite, type ChallengeRow, type TradeRow } from "@/lib/types";
import { fetchAll } from "@/lib/data";
import { compactUsd, day, pct, usd } from "@/lib/format";
import { Gauge, Money, PhaseBadge, Stat, StatusBadge } from "@/components/ui";

export default async function Dashboard() {
  const supabase = await createClient();
  const [{ data: cs }, { data: js }, trades] = await Promise.all([
    supabase.from("challenges").select("*").order("created_at", { ascending: false }),
    supabase.from("journal_overview").select("id, name, broker, starting_balance, net_profit, balance, trade_count").order("created_at", { ascending: false }),
    fetchAll<TradeRow>((from, to) => supabase.from("trades").select("*").order("close_time").order("id").range(from, to)),
  ]);
  const challenges = (cs ?? []) as ChallengeRow[];
  const journals = (js ?? []) as { id: string; name: string; broker: string; starting_balance: number | string; net_profit: number | string; balance: number | string; trade_count: number }[];

  const passed = challenges.filter((c) => c.status === "passed").length;
  const failed = challenges.filter((c) => c.status === "failed").length;
  const active = challenges.filter((c) => c.status === "active");
  const finished = passed + failed;
  const passRate = finished ? (passed / finished) * 100 : null;
  const stats = computeStats(trades.map(toStatTrade));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="text-sm text-slate-400">Your challenges and trading performance at a glance.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/journal" className="btn btn-ghost">+ Journal</Link>
          <Link href="/challenges/new" className="btn btn-primary">+ New challenge</Link>
        </div>
      </div>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Journals</h2>
          <Link href="/calendar" className="text-sm text-blue-400 hover:underline">Open calendar →</Link>
        </div>
        {journals.length === 0 ? (
          <div className="card p-6 text-sm text-slate-400">
            Track a normal broker account. <Link href="/journal" className="text-blue-400 hover:underline">Create a journal</Link> to log trades, tick your rules, and see your P/L calendar.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-3">
            {journals.map((j) => (
              <Link key={j.id} href={`/journal/${j.id}`} className="card block p-4 transition hover:!border-slate-600">
                <div className="font-semibold text-white">{j.name}</div>
                <div className="text-xs text-slate-500">{j.broker} · {j.trade_count} trades</div>
                <div className="mt-2 text-lg font-bold"><Money n={Number(j.net_profit)} /></div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Stat label="Challenges" value={challenges.length} />
        <Stat label="Passed" value={passed} valueClass="text-emerald-400" />
        <Stat label="Failed" value={failed} valueClass="text-rose-400" />
        <Stat label="Active" value={active.length} valueClass="text-blue-300" />
        <Stat label="Pass rate" value={pct(passRate, 0)} sub={finished ? `${finished} finished` : "No finished challenges yet"} />
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-white">Active challenges</h2>
        {active.length === 0 ? (
          <div className="card p-6 text-sm text-slate-400">
            No active challenge. <Link href="/challenges/new" className="text-blue-400 hover:underline">Start one</Link> to begin tracking.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {active.map((c) => {
              const ev = evaluate(toRules(c), trades.filter((t) => t.challenge_id === c.id).map(toTradeLite));
              return (
                <Link key={c.id} href={`/challenges/${c.id}`} className="card block space-y-3 p-5 transition hover:!border-slate-600">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-white">{c.name}</div>
                    <div className="flex gap-2"><PhaseBadge phase={c.phase} /></div>
                  </div>
                  <div className="flex items-end justify-between">
                    <div>
                      <div className="label">Balance</div>
                      <div className="text-2xl font-bold text-white">{usd(ev.balance)}</div>
                    </div>
                    <div className="text-right text-sm"><Money n={ev.netProfit} /> <span className="text-slate-500">on {compactUsd(Number(c.account_size))}</span></div>
                  </div>
                  {ev.profitTargetAmount != null ? (
                    <Gauge label="Profit target" used={Math.max(0, ev.netProfit)} limit={ev.profitTargetAmount} danger={false}
                      caption={`${usd(Math.max(0, ev.netProfit))} of ${usd(ev.profitTargetAmount)}`} />
                  ) : (
                    <Gauge label="Loss buffer" used={Math.max(0, ev.totalLossLimit - ev.bufferToFloor)} limit={ev.totalLossLimit}
                      caption={`${usd(ev.bufferToFloor)} above the loss floor`} />
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Recent results</h2>
          <Link href="/history" className="text-sm text-blue-400 hover:underline">Full history →</Link>
        </div>
        <div className="card divide-y divide-slate-800/70">
          {challenges.filter((c) => c.status !== "active").slice(0, 5).map((c) => (
            <Link key={c.id} href={`/challenges/${c.id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-slate-800/30">
              <div>
                <div className="font-semibold text-white">{c.name}</div>
                <div className="text-xs text-slate-500">Ended {day(c.ended_at)}</div>
              </div>
              <StatusBadge status={c.status} />
            </Link>
          ))}
          {finished === 0 && <div className="p-4 text-sm text-slate-400">Finished challenges will show up here.</div>}
        </div>
      </section>

      {stats.count > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white">Overall performance</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Net P/L" value={<Money n={stats.netProfit} />} sub={`${stats.count} trades`} />
            <Stat label="Win rate" value={pct(stats.winRate)} sub={`${stats.wins}W / ${stats.losses}L`} />
            <Stat label="Profit factor" value={stats.profitFactor ?? "—"} />
            <Stat label="Expectancy" value={<Money n={stats.expectancy ?? 0} />} sub="per trade" />
          </div>
        </section>
      )}
    </div>
  );
}
