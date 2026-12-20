"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { createRule, deleteRule, moveRule, seedDefaultRules, setRuleActive, updateRule, type ActionState } from "@/app/actions";
import type { ChecklistItem } from "@/lib/types";

export function RulesManager({ rules }: { rules: ChecklistItem[] }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(createRule, null);
  const formRef = useRef<HTMLFormElement>(null);
  const [seeding, startSeed] = useTransition();
  useEffect(() => { if (state?.ok) formRef.current?.reset(); }, [state]);

  return (
    <div className="space-y-5">
      <form ref={formRef} action={action} className="card space-y-3 p-5">
        <div className="font-bold text-white">Add a rule</div>
        <input name="title" required maxLength={120} placeholder="e.g. Stop loss set before entry" className="input" />
        <input name="description" maxLength={500} placeholder="Optional detail / reminder" className="input" />
        {state && <p className={`text-sm ${state.ok ? "text-emerald-400" : "text-rose-400"}`}>{state.message}</p>}
        <button disabled={pending} className="btn btn-primary">{pending ? "Adding…" : "+ Add rule"}</button>
      </form>

      {rules.length === 0 ? (
        <div className="card space-y-3 p-6 text-center">
          <p className="text-slate-300">You have no rules yet.</p>
          <button disabled={seeding} onClick={() => startSeed(() => seedDefaultRules())} className="btn btn-ghost">
            {seeding ? "Adding…" : "✨ Add 6 suggested rules (you can edit or delete them)"}
          </button>
        </div>
      ) : (
        <ul className="space-y-2">
          {rules.map((r, i) => <RuleRow key={r.id} rule={r} first={i === 0} last={i === rules.length - 1} />)}
        </ul>
      )}
    </div>
  );
}

function RuleRow({ rule, first, last }: { rule: ChecklistItem; first: boolean; last: boolean }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(rule.title);
  const [desc, setDesc] = useState(rule.description ?? "");
  const [msg, setMsg] = useState<ActionState>(null);
  const [pending, start] = useTransition();

  if (editing) {
    return (
      <li className="card space-y-2 p-4">
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="input" />
        <input value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={500} placeholder="Optional detail" className="input" />
        {msg && !msg.ok && <p className="text-sm text-rose-400">{msg.message}</p>}
        <div className="flex gap-2">
          <button disabled={pending} className="btn btn-primary"
            onClick={() => start(async () => { const r = await updateRule(rule.id, title, desc); setMsg(r); if (r?.ok) setEditing(false); })}>Save</button>
          <button className="btn btn-ghost" onClick={() => { setEditing(false); setTitle(rule.title); setDesc(rule.description ?? ""); setMsg(null); }}>Cancel</button>
        </div>
      </li>
    );
  }

  return (
    <li className={`card flex items-center gap-3 p-4 ${rule.is_active ? "" : "opacity-50"}`}>
      <div className="flex flex-col">
        <button disabled={pending || first} onClick={() => start(() => moveRule(rule.id, "up"))} className="text-slate-500 hover:text-white disabled:opacity-20" aria-label="Move up">▲</button>
        <button disabled={pending || last} onClick={() => start(() => moveRule(rule.id, "down"))} className="text-slate-500 hover:text-white disabled:opacity-20" aria-label="Move down">▼</button>
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-white">{rule.title}</div>
        {rule.description && <div className="text-sm text-slate-500">{rule.description}</div>}
        {!rule.is_active && <div className="text-xs text-amber-400">Paused: hidden from the trade checklist</div>}
      </div>
      <div className="flex shrink-0 items-center gap-3 text-sm">
        <button disabled={pending} onClick={() => start(() => setRuleActive(rule.id, !rule.is_active))} className="text-slate-400 hover:text-white">{rule.is_active ? "Pause" : "Resume"}</button>
        <button onClick={() => setEditing(true)} className="text-blue-400 hover:underline">Edit</button>
        <button disabled={pending} onClick={() => { if (confirm(`Delete “${rule.title}”? Past ticks on your trades are kept.`)) start(() => deleteRule(rule.id)); }}
          className="text-rose-400 hover:underline">Delete</button>
      </div>
    </li>
  );
}
