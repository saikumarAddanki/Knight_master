"use client";

import { useActionState, useState } from "react";
import { signIn, signUp, type ActionState } from "@/app/actions";

export default function LoginPage() {
  const [mode, setMode] = useState<"in" | "up">("in");
  const [state, action, pending] = useActionState<ActionState, FormData>(mode === "in" ? signIn : signUp, null);

  return (
    <div className="mx-auto mt-10 max-w-sm">
      <div className="card p-6">
        <h1 className="text-xl font-bold text-white">{mode === "in" ? "Welcome back" : "Create your account"}</h1>
        <p className="mt-1 text-sm text-slate-400">Track every challenge, trade and result in one place.</p>
        <form action={action} className="mt-5 space-y-3" key={mode}>
          {mode === "up" && <input name="name" placeholder="Display name" className="input" />}
          <input name="email" type="email" required placeholder="Email" className="input" autoComplete="email" />
          <input name="password" type="password" required minLength={8} placeholder="Password (8+ characters)" className="input"
            autoComplete={mode === "in" ? "current-password" : "new-password"} />
          {state && <p className={`text-sm ${state.ok ? "text-emerald-400" : "text-rose-400"}`}>{state.message}</p>}
          <button disabled={pending} className="btn btn-primary w-full">{pending ? "Please wait…" : mode === "in" ? "Sign in" : "Sign up"}</button>
        </form>
        <button onClick={() => setMode(mode === "in" ? "up" : "in")} className="mt-4 text-sm text-blue-400 hover:underline">
          {mode === "in" ? "New here? Create an account" : "Already have an account? Sign in"}
        </button>
      </div>
    </div>
  );
}
