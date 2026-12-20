import { tone, usd } from "@/lib/format";

export function StatusBadge({ status }: { status: "active" | "passed" | "failed" }) {
  const cls = {
    active: "bg-blue-500/15 text-blue-300 ring-blue-500/30",
    passed: "bg-emerald-500/15 text-emerald-300 ring-emerald-500/30",
    failed: "bg-rose-500/15 text-rose-300 ring-rose-500/30",
  }[status];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ring-1 ${cls}`}>{status}</span>;
}

export function PhaseBadge({ phase }: { phase: "evaluation" | "funded" }) {
  return (
    <span className="rounded-full bg-slate-700/40 px-2.5 py-0.5 text-xs font-semibold capitalize text-slate-300 ring-1 ring-slate-600/50">
      {phase}
    </span>
  );
}

export function Stat({ label, value, sub, valueClass = "text-white" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; valueClass?: string }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className={`mt-1 text-2xl font-bold ${valueClass}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

export function Money({ n, signed = true }: { n: number; signed?: boolean }) {
  return <span className={tone(n)}>{usd(n, signed)}</span>;
}

/** Horizontal usage bar. `used` and `limit` in the same unit. */
export function Gauge({
  label, used, limit, caption, danger = true,
}: { label: string; used: number; limit: number; caption: React.ReactNode; danger?: boolean }) {
  const ratio = limit > 0 ? Math.min(1, Math.max(0, used / limit)) : 0;
  const color = !danger ? "bg-emerald-500" : ratio >= 0.85 ? "bg-rose-500" : ratio >= 0.6 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <div className="card p-4">
      <div className="flex items-baseline justify-between">
        <span className="label">{label}</span>
        <span className="text-xs text-slate-400">{Math.round(ratio * 100)}%</span>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-800">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${ratio * 100}%` }} />
      </div>
      <div className="mt-2 text-xs text-slate-400">{caption}</div>
    </div>
  );
}

export function Breakdown({ title, rows }: { title: string; rows: { key: string; count: number; net: number; winRate: number }[] }) {
  return (
    <div className="card p-4">
      <div className="label mb-2">{title}</div>
      <table className="w-full text-sm">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-slate-800/60 last:border-0">
              <td className="py-1.5 font-semibold text-white">{r.key}</td>
              <td className="py-1.5 text-slate-400">{r.count} trades</td>
              <td className="py-1.5 text-slate-400">{r.winRate.toFixed(0)}% win</td>
              <td className="py-1.5 text-right font-semibold"><Money n={r.net} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
