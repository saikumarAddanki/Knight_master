import { createClient } from "@/lib/supabase/server";
import { NewChallengeForm } from "@/components/NewChallengeForm";
import type { PlanRow } from "@/lib/types";

export default async function NewChallengePage() {
  const supabase = await createClient();
  const { data: plans } = await supabase.from("account_plans").select("*").order("account_size");
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Start a challenge</h1>
        <p className="text-sm text-slate-400">Pick an account size and phase. Add your Exness trades and the app tells you if you passed or failed.</p>
      </div>
      <NewChallengeForm plans={(plans ?? []) as PlanRow[]} />
    </div>
  );
}
