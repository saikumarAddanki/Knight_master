"use client";

import { useState, useTransition } from "react";
import { deleteChallenge, deleteJournal, saveChallengeNotes, startFunded } from "@/app/actions";

export function StartFundedButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return <button disabled={pending} onClick={() => start(() => startFunded(id))} className="btn btn-primary">{pending ? "Creating…" : "🏆 Start funded account"}</button>;
}

export function DeleteChallengeButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} className="btn btn-ghost !text-rose-400"
      onClick={() => { if (confirm("Delete this challenge and all its trades? This cannot be undone.")) start(() => deleteChallenge(id)); }}>
      Delete challenge
    </button>
  );
}

export function ChallengeNotes({ id, initial }: { id: string; initial: string }) {
  const [text, setText] = useState(initial);
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState(false);
  return (
    <div className="card p-4">
      <div className="label mb-2">Challenge notes</div>
      <textarea value={text} onChange={(e) => { setText(e.target.value); setSaved(false); }} rows={3} className="input"
        placeholder="Plan, mistakes, lessons learned…" />
      <div className="mt-2 flex items-center gap-3">
        <button disabled={pending || text === initial} onClick={() => start(async () => { await saveChallengeNotes(id, text); setSaved(true); })} className="btn btn-ghost">
          {pending ? "Saving…" : "Save notes"}
        </button>
        {saved && <span className="text-xs text-emerald-400">Saved</span>}
      </div>
    </div>
  );
}

export function DeleteJournalButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <button disabled={pending} className="btn btn-ghost !text-rose-400"
      onClick={() => { if (confirm("Delete this journal and all its trades? This cannot be undone.")) start(() => deleteJournal(id)); }}>
      Delete journal
    </button>
  );
}
