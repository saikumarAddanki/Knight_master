"use client";

import { useActionState, useMemo, useState } from "react";
import { createChallenge, type ActionState } from "@/app/actions";
import { compactUsd } from "@/lib/format";
import type { PlanRow } from "@/lib/types";

type Phase = "evaluation" | "funded";
const n = (v: number | string | null) => (v == null ? "" : String(Number(v)));

export function NewChallengeForm({ plans }: { plans: PlanRow[] }) {
  const sizes = useMemo(() => [...new Set(plans.map((p) => Number(p.account_size)))].sort((a, b) => a - b), [plans]);
  const [size, setSize] = useState(sizes[0] ?? 5000);
  const [phase, setPhase] = useState<Phase>("evaluation");
  const [state, action, pending] = useActionState<ActionState, FormData>(createChallenge, null);

  const plan = (p: Phase) => plans.find((x) => Number(x.account_size) === size && x.phase === p);
  const evalPlan = plan("evaluation");
  const fundedPlan = plan("funded");
  const active = plan(phase);

  const Row = ({ k, v }: { k: string; v: string }) => (
    <div className="flex items-center justify-between border-b border-slate-800/70 py-3 last:border-0">
      <span className="text-slate-400">{k}</span>
      <span className="font-semibold text-blue-400">{v}</span>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {sizes.map((s) => (
          <button key={s} type="button" onClick={() => setSize(s)}
            className={`rounded-xl px-6 py-3 text-sm font-semibold transition ${s === size ? "bg-white text-slate-900" : "bg-slate-800/60 text-slate-400 hover:bg-slate-800"}`}>
            {compactUsd(s)}
          </button>
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {([["evaluation", "Evaluation", evalPlan], ["funded", "Funded account", fundedPlan]] as const).map(([p, title, pl]) => (
          <button key={p} type="button" onClick={() => setPhase(p)}
            className={`card p-6 text-left transition ${phase === p ? "!border-blue-500 ring-1 ring-blue-500/50" : "hover:!border-slate-600"}`}>
            <h3 className="mb-2 border-b border-slate-800 pb-3 text-lg font-bold text-white">{title}</h3>
            <Row k="Profit target" v={pl?.profit_target_pct != null ? `${n(pl.profit_target_pct)}%` : "None"} />
            <Row k="Max daily loss" v={`${n(pl?.max_daily_loss_pct ?? null)}%`} />
            <Row k="Max total loss" v={`${n(pl?.max_total_loss_pct ?? null)}%${pl?.trailing_loss ? " trailing" : ""}`} />
            <Row k="Leverage" v={`Up to 1:${pl?.leverage}`} />
            {pl?.payout_split_pct != null && <Row k="Payouts" v={`On demand, ${n(pl.payout_split_pct)}%`} />}
          </button>
        ))}
      </div>

      <form action={action} key={`${size}-${phase}`} className="card space-y-4 p-6">
        <div>
          <h3 className="font-bold text-white">Customize &amp; start</h3>
          <p className="text-sm text-slate-400">Rules are copied from the plan above. Change any value for this challenge only.</p>
        </div>
        <input type="hidden" name="phase" value={phase} />
        <input type="hidden" name="account_size" value={size} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="sm:col-span-2 lg:col-span-3">
            <span className="label">Challenge name</span>
            <input name="name" required maxLength={80} className="input mt-1" defaultValue={`${compactUsd(size)} ${phase === "evaluation" ? "Evaluation" : "Funded"}`} />
          </label>
          {phase === "evaluation" && (
            <label><span className="label">Profit target %</span>
              <input name="profit_target_pct" type="number" step="0.01" min="0.01" max="100" required className="input mt-1" defaultValue={n(active?.profit_target_pct ?? 6)} /></label>
          )}
          <label><span className="label">Max daily loss %</span>
            <input name="max_daily_loss_pct" type="number" step="0.01" min="0.01" max="100" required className="input mt-1" defaultValue={n(active?.max_daily_loss_pct ?? 3)} /></label>
          <label><span className="label">Max total loss %</span>
            <input name="max_total_loss_pct" type="number" step="0.01" min="0.01" max="100" required className="input mt-1" defaultValue={n(active?.max_total_loss_pct ?? 5)} /></label>
          <label><span className="label">Leverage (1:x)</span>
            <input name="leverage" type="number" min="1" required className="input mt-1" defaultValue={active?.leverage ?? 50} /></label>
          {phase === "funded" && (
            <label><span className="label">Payout split %</span>
              <input name="payout_split_pct" type="number" step="0.01" min="0" max="100" className="input mt-1" defaultValue={n(active?.payout_split_pct ?? 80)} /></label>
          )}
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-slate-300">
            <input type="checkbox" name="trailing_loss" defaultChecked={!!active?.trailing_loss} className="h-4 w-4 accent-blue-500" />
            Trailing max loss
          </label>
        </div>
        {state && !state.ok && <p className="text-sm text-rose-400">{state.message}</p>}
        <button disabled={pending} className="btn btn-primary">{pending ? "Creating…" : `Start ${compactUsd(size)} ${phase}`}</button>
      </form>
    </div>
  );
}
