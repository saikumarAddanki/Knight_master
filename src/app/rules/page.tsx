import { createClient } from "@/lib/supabase/server";
import { loadRules } from "@/lib/views";
import { RulesManager } from "@/components/RulesManager";

export default async function RulesPage() {
  const supabase = await createClient();
  const { all } = await loadRules(supabase);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">My trading rules</h1>
        <p className="text-sm text-slate-400">
          This is your pre-trade checklist. After each trade, open <b>Details</b> on the trade and tick the rules you followed.
          Knight Challenge then shows how much money you make when you follow your rules and how much you lose when you break them.
        </p>
      </div>
      <RulesManager rules={all} />
    </div>
  );
}
