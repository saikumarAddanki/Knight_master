import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/actions";

export async function Nav() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;

  return (
    <header className="border-b border-[var(--line)] bg-[#0a1020]/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold tracking-tight text-white">
          <span className="text-xl">♞</span> Knight Challenge
        </Link>
        {email ? (
          <nav className="flex flex-wrap items-center justify-end gap-1 text-sm">
            {[
              ["/", "Dashboard"], ["/journal", "Journal"], ["/calendar", "Calendar"], ["/rules", "Rules"],
              ["/challenges/new", "New challenge"], ["/history", "History"],
            ].map(([href, label]) => (
              <Link key={href} href={href} className="rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-800">{label}</Link>
            ))}
            <form action={signOut} className="ml-2">
              <button className="btn btn-ghost !py-1.5 text-xs" title={email}>Sign out</button>
            </form>
          </nav>
        ) : null}
      </div>
    </header>
  );
}
