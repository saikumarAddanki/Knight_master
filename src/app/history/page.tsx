import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { day, pct, usd, compactUsd } from "@/lib/format";
import { Money, PhaseBadge, Stat, StatusBadge } from "@/components/ui";

type Row = {
  id: string; name: string; phase: "evaluation" | "funded"; account_size: number | string;
  status: "active" | "passed" | "failed"; result_reason: string | null; ended_at: string | null; started_at: string;
  trade_count: number; wins: number; losses: number; final_balance: number | string | null;
};

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const filter = status === "passed" || status === "failed" ? status : "all";
  const supabase = await createClient();
  const { data } = await supabase.from("challenge_overview").select("*").neq("status", "active").order("ended_at", { ascending: false });
  const all = (data ?? []) as Row[];
  const rows = filter === "all" ? all : all.filter((r) => r.status === filter);

  const passed = all.filter((r) => r.status === "passed").length;
  const failed = all.filter((r) => r.status === "failed").length;
  const rate = all.length ? (passed / all.length) * 100 : null;

  // Current streak (newest first)
  let streak = 0;
  const first = all[0]?.status;
  for (const r of all) { if (r.status === first) streak++; else break; }

  const bySize = new Map<number, { p: number; f: number }>();
  for (const r of all) {
    const k = Number(r.account_size);
    const g = bySize.get(k) ?? { p: 0, f: 0 };
    if (r.status === "passed") g.p++; else g.f++;
    bySize.set(k, g);
  }

  const tab = (key: string, label: string) => (
    <Link href={key === "all" ? "/history" : `/history?status=${key}`}
      className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${filter === key ? "bg-white text-slate-900" : "bg-slate-800/60 text-slate-400 hover:bg-slate-800"}`}>{label}</Link>
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Challenge history</h1>
        <p className="text-sm text-slate-400">Every finished challenge, with its result and why.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Passed" value={passed} valueClass="text-emerald-400" />
        <Stat label="Failed" value={failed} valueClass="text-rose-400" />
        <Stat label="Pass rate" value={pct(rate, 0)} sub={`${all.length} finished`} />
        <Stat label="Current streak" value={streak ? `${streak} ${first}` : "—"} valueClass={first === "passed" ? "text-emerald-400" : first === "failed" ? "text-rose-400" : "text-white"} />
      </div>

      {bySize.size > 0 && (
        <div className="card p-4">
          <div className="label mb-3">By account size</div>
          <div className="flex flex-wrap gap-3">
            {[...bySize.entries()].sort(([a], [b]) => a - b).map(([size, g]) => (
              <div key={size} className="rounded-lg bg-slate-800/50 px-4 py-2 text-sm">
                <span className="font-bold text-white">{compactUsd(size)}</span>{" "}
                <span className="text-emerald-400">{g.p} passed</span> · <span className="text-rose-400">{g.f} failed</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex gap-2">{tab("all", "All")}{tab("passed", "Passed")}{tab("failed", "Failed")}</div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-left"><th className="label p-3">Challenge</th><th className="label p-3">Result</th><th className="label p-3 text-right">Net P/L</th><th className="label p-3 text-right">Trades</th><th className="label p-3">Started</th><th className="label p-3">Ended</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-800/60 last:border-0 hover:bg-slate-800/30">
                <td className="p-3">
                  <Link href={`/challenges/${r.id}`} className="font-semibold text-white hover:underline">{r.name}</Link>
                  <div className="mt-1 flex items-center gap-2"><PhaseBadge phase={r.phase} /><span className="text-xs text-slate-500">{usd(Number(r.account_size))}</span></div>
                  {r.result_reason && <div className="mt-1 max-w-md text-xs text-slate-500">{r.result_reason}</div>}
                </td>
                <td className="p-3"><StatusBadge status={r.status} /></td>
                <td className="p-3 text-right font-semibold"><Money n={Number(r.final_balance ?? r.account_size) - Number(r.account_size)} /></td>
                <td className="p-3 text-right text-slate-300">{r.trade_count} <span className="text-xs text-slate-500">({r.wins}W/{r.losses}L)</span></td>
                <td className="p-3 text-slate-400">{day(r.started_at)}</td>
                <td className="p-3 text-slate-400">{day(r.ended_at)}</td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-slate-500">Nothing here yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
