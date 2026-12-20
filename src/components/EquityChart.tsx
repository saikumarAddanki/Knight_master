import { usd } from "@/lib/format";

export function EquityChart({
  points, accountSize, floor, target,
}: { points: { time: string | null; balance: number }[]; accountSize: number; floor: number | null; target: number | null }) {
  const W = 760, H = 240, P = { l: 64, r: 16, t: 14, b: 24 };
  const ys = [...points.map((p) => p.balance), accountSize, ...(floor != null ? [floor] : []), ...(target != null ? [accountSize + target] : [])];
  let min = Math.min(...ys), max = Math.max(...ys);
  const pad = (max - min) * 0.08 || 10;
  min -= pad; max += pad;
  const x = (i: number) => P.l + (points.length <= 1 ? 0 : (i / (points.length - 1)) * (W - P.l - P.r));
  const y = (v: number) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.balance).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];

  const line = (v: number, color: string, label: string, dash = "4 4") => (
    <g>
      <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke={color} strokeDasharray={dash} strokeWidth="1" opacity="0.7" />
      <text x={P.l - 6} y={y(v) + 3} textAnchor="end" fontSize="10" fill={color}>{label}</text>
    </g>
  );

  return (
    <div className="card p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="label">Equity curve (closed trades)</span>
        <span className="flex gap-3 text-[11px] text-slate-500">
          {target != null && <span><span className="text-emerald-400">━</span> target</span>}{floor != null && <span><span className="text-rose-400">━</span> loss floor</span>}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Equity curve">
        {target != null && line(accountSize + target, "#34d399", usd(accountSize + target))}
        {line(accountSize, "#64748b", usd(accountSize), "2 4")}
        {floor != null && line(floor, "#fb7185", usd(floor))}
        {points.length > 1 && <path d={path} fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinejoin="round" />}
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.balance)} r={i === points.length - 1 ? 3.5 : 2} fill="#60a5fa" />)}
        <text x={x(points.length - 1)} y={y(last.balance) - 8} textAnchor="end" fontSize="11" fill="#e2e8f0" fontWeight="600">{usd(last.balance)}</text>
      </svg>
    </div>
  );
}
