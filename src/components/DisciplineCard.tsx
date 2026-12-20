import type { Discipline } from "@/lib/core/discipline";
import { pct, usd } from "@/lib/format";
import { Money } from "@/components/ui";

export function DisciplineCard({ d }: { d: Discipline }) {
  if (d.checkedTrades === 0) {
    return (
      <div className="card p-5 text-sm text-slate-400">
        <div className="mb-1 font-bold text-white">Rule discipline</div>
        Tick your rules on a trade (open <b>Details</b> on any trade) and this section will show whether following your rules makes you more profitable.
      </div>
    );
  }
  return (
    <div className="card space-y-4 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="font-bold text-white">Rule discipline</div>
        <div className="text-sm text-slate-400">{d.checkedTrades} checked · {d.uncheckedTrades} not checked · adherence <b className="text-white">{pct(d.adherencePct, 0)}</b></div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4">
          <div className="label !text-emerald-400">All rules followed</div>
          <div className="mt-1 text-xl font-bold"><Money n={d.followedAll.net} /></div>
          <div className="text-xs text-slate-400">{d.followedAll.count} trades · win rate {pct(d.followedAll.winRate, 0)} · avg {usd(d.followedAll.avg, true)}</div>
        </div>
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
          <div className="label !text-rose-400">Broke at least one rule</div>
          <div className="mt-1 text-xl font-bold"><Money n={d.brokeAny.net} /></div>
          <div className="text-xs text-slate-400">{d.brokeAny.count} trades · win rate {pct(d.brokeAny.winRate, 0)} · avg {usd(d.brokeAny.avg, true)}</div>
        </div>
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-slate-500"><th className="label py-1">Rule</th><th className="label py-1">Followed</th><th className="label py-1">Broken</th><th className="label py-1 text-right">P/L when broken</th></tr></thead>
        <tbody>
          {d.byRule.map((r) => (
            <tr key={r.title} className="border-t border-slate-800/60">
              <td className="py-1.5 text-slate-200">{r.title}</td>
              <td className="py-1.5 text-emerald-400">{r.followed}</td>
              <td className="py-1.5 text-rose-400">{r.broken}</td>
              <td className="py-1.5 text-right font-semibold">{r.broken ? <Money n={r.netWhenBroken} /> : <span className="text-slate-600">—</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
