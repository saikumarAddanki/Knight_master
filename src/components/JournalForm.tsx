"use client";

import { useActionState } from "react";
import { createJournal, updateJournal, type ActionState } from "@/app/actions";
import type { JournalRow } from "@/lib/types";

export function JournalForm({ journal }: { journal?: JournalRow }) {
  const bound = journal ? updateJournal.bind(null, journal.id) : createJournal;
  const [state, action, pending] = useActionState<ActionState, FormData>(bound, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2"><span className="label">Journal name</span>
          <input name="name" required maxLength={80} defaultValue={journal?.name ?? ""} placeholder="e.g. Exness Live" className="input mt-1" /></label>
        <label><span className="label">Broker</span>
          <input name="broker" maxLength={60} defaultValue={journal?.broker ?? "Exness"} className="input mt-1" /></label>
        <label><span className="label">Currency</span>
          <input name="currency" maxLength={6} defaultValue={journal?.currency ?? "USD"} className="input mt-1" /></label>
        <label className="sm:col-span-2"><span className="label">Starting balance (0 if you just want P/L)</span>
          <input name="starting_balance" type="number" step="0.01" min="0" defaultValue={journal ? Number(journal.starting_balance) : 0} className="input mt-1" /></label>
        <label className="sm:col-span-2"><span className="label">Notes</span>
          <textarea name="notes" rows={2} maxLength={4000} defaultValue={journal?.notes ?? ""} className="input mt-1" /></label>
      </div>
      {state && <p className={`text-sm ${state.ok ? "text-emerald-400" : "text-rose-400"}`}>{state.message}</p>}
      <button disabled={pending} className="btn btn-primary">{pending ? "Saving…" : journal ? "Save changes" : "Create journal"}</button>
    </form>
  );
}
