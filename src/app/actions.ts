"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { syncChallengeStatus } from "@/lib/data";
import { parseTrades } from "@/lib/core/parser";
import type { ChallengeRow, PlanRow, Target } from "@/lib/types";

export type ActionState = { ok: boolean; message: string } | null;

const fail = (message: string): ActionState => ({ ok: false, message });
const num = (v: FormDataEntryValue | null) => (v === null || v === "" ? NaN : Number(v));

// ───────────── Auth ─────────────
export async function signIn(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) return fail(error.message);
  redirect("/");
}

export async function signUp(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return fail("Password must be at least 8 characters.");
  const { data, error } = await supabase.auth.signUp({
    email: String(form.get("email") ?? "").trim(),
    password,
    options: { data: { display_name: String(form.get("name") ?? "").trim() || undefined } },
  });
  if (error) return fail(error.message);
  if (!data.session) return { ok: true, message: "Check your email to confirm your account, then sign in." };
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ───────────── Challenges ─────────────
export async function createChallenge(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const phase = form.get("phase") === "funded" ? "funded" : "evaluation";
  const size = num(form.get("account_size"));
  const daily = num(form.get("max_daily_loss_pct"));
  const total = num(form.get("max_total_loss_pct"));
  const target = num(form.get("profit_target_pct"));
  const leverage = num(form.get("leverage"));
  const split = num(form.get("payout_split_pct"));
  const name = String(form.get("name") ?? "").trim();

  if (!name) return fail("Give the challenge a name.");
  if (!(size > 0)) return fail("Account size must be greater than 0.");
  if (!(daily > 0 && daily <= 100) || !(total > 0 && total <= 100)) return fail("Loss limits must be between 0 and 100%.");
  if (daily > total) return fail("Daily loss limit cannot exceed the total loss limit.");
  if (phase === "evaluation" && !(target > 0 && target <= 100)) return fail("Profit target must be between 0 and 100%.");
  if (!Number.isInteger(leverage) || leverage < 1) return fail("Leverage must be a whole number.");

  const { data, error } = await supabase
    .from("challenges")
    .insert({
      name,
      phase,
      account_size: size,
      profit_target_pct: phase === "evaluation" ? target : null,
      max_daily_loss_pct: daily,
      max_total_loss_pct: total,
      trailing_loss: form.get("trailing_loss") === "on",
      leverage,
      payout_split_pct: phase === "funded" && split >= 0 ? split : null,
    })
    .select("id")
    .single();
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  redirect(`/challenges/${data.id}`);
}

export async function startFunded(challengeId: string) {
  const supabase = await createClient();
  const { data: parent } = await supabase.from("challenges").select("*").eq("id", challengeId).single<ChallengeRow>();
  if (!parent || parent.status !== "passed" || parent.phase !== "evaluation") throw new Error("Only a passed evaluation can be funded.");
  const { data: existing } = await supabase.from("challenges").select("id").eq("parent_challenge_id", challengeId).maybeSingle();
  if (existing) redirect(`/challenges/${existing.id}`);

  const { data: plan } = await supabase
    .from("account_plans").select("*").eq("account_size", parent.account_size).eq("phase", "funded").maybeSingle<PlanRow>();
  const { data, error } = await supabase
    .from("challenges")
    .insert({
      name: `${parent.name} – Funded`,
      phase: "funded",
      parent_challenge_id: parent.id,
      account_size: parent.account_size,
      profit_target_pct: null,
      max_daily_loss_pct: plan?.max_daily_loss_pct ?? parent.max_daily_loss_pct,
      max_total_loss_pct: plan?.max_total_loss_pct ?? parent.max_total_loss_pct,
      trailing_loss: plan?.trailing_loss ?? true,
      leverage: plan?.leverage ?? parent.leverage,
      payout_split_pct: plan?.payout_split_pct ?? 80,
    })
    .select("id").single();
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect(`/challenges/${data.id}`);
}

export async function deleteChallenge(challengeId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").delete().eq("id", challengeId);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/");
}

export async function saveChallengeNotes(challengeId: string, notes: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("challenges").update({ notes: notes.slice(0, 4000) || null }).eq("id", challengeId);
  if (error) throw new Error(error.message);
  revalidatePath(`/challenges/${challengeId}`);
}

// ───────────── Trades (challenge or journal) ─────────────
type Supa = Awaited<ReturnType<typeof createClient>>;
const parentCol = (t: Target) => (t.kind === "challenge" ? "challenge_id" : "journal_id");

async function afterTradeChange(supabase: Supa, target: Target) {
  revalidatePath("/", "layout");
  if (target.kind === "challenge") return syncChallengeStatus(supabase, target.id);
  return null;
}

async function assertWritable(supabase: Supa, target: Target): Promise<ActionState> {
  if (target.kind === "challenge") {
    const { data: ch } = await supabase.from("challenges").select("status").eq("id", target.id).maybeSingle();
    if (!ch) return fail("Challenge not found.");
    if (ch.status !== "active") return fail(`This challenge is already ${ch.status}. Trades can no longer be changed.`);
  } else {
    const { data: j } = await supabase.from("journals").select("id").eq("id", target.id).maybeSingle();
    if (!j) return fail("Journal not found.");
  }
  return null;
}

export async function addTradesFromText(target: Target, text: string): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("Please sign in again.");
  const blocked = await assertWritable(supabase, target);
  if (blocked) return blocked;

  const { trades, unparsed } = parseTrades(text);
  if (!trades.length) return fail("No trades could be read. Paste rows copied from Exness.");
  if (trades.some((t) => t.lots <= 0)) return fail("A pasted trade has 0 lots.");

  const rows = trades.map((t) => ({
    [parentCol(target)]: target.id,
    user_id: auth.user!.id,
    symbol: t.symbol,
    side: t.side,
    lots: t.lots,
    open_price: t.openPrice,
    close_price: t.closePrice,
    open_time: t.openTime,
    close_time: t.closeTime,
    profit: t.profit,
    take_profit: t.takeProfit,
    stop_loss: t.stopLoss,
    order_id: t.orderId,
    close_reason: t.closeReason,
    fees: t.fees,
    source: "paste" as const,
    raw_text: t.rawText,
    dedupe_key: t.dedupeKey,
  }));
  const { data, error } = await supabase
    .from("trades")
    .upsert(rows, { onConflict: `${parentCol(target)},dedupe_key`, ignoreDuplicates: true })
    .select("id");
  if (error) return fail(error.message);

  const added = data?.length ?? 0;
  const dupes = rows.length - added;
  const ev = await afterTradeChange(supabase, target);
  const parts = [`Added ${added} trade${added === 1 ? "" : "s"}`];
  if (dupes) parts.push(`${dupes} duplicate${dupes === 1 ? "" : "s"} skipped`);
  if (unparsed) parts.push("some text could not be read");
  if (ev && ev.status !== "active") parts.push(`challenge ${ev.status.toUpperCase()}`);
  return { ok: true, message: parts.join(" · ") + "." };
}

function readTradeForm(form: FormData) {
  const symbol = String(form.get("symbol") ?? "").trim().toUpperCase();
  const side = form.get("side") === "sell" ? ("sell" as const) : ("buy" as const);
  const lots = num(form.get("lots"));
  const open = num(form.get("open_price"));
  const close = num(form.get("close_price"));
  const profit = num(form.get("profit"));
  const openTime = String(form.get("open_time") ?? "");
  const closeTime = String(form.get("close_time") ?? "");
  if (!symbol || !(lots > 0) || !(open > 0) || !(close > 0) || Number.isNaN(profit) || !openTime || !closeTime)
    return { error: "Fill in every field." as const };
  const o = new Date(`${openTime.slice(0, 16)}:00Z`);
  const c = new Date(`${closeTime.slice(0, 16)}:00Z`);
  if (Number.isNaN(o.getTime()) || Number.isNaN(c.getTime())) return { error: "Invalid date." as const };
  if (c < o) return { error: "Close time is before open time." as const };
  const opt = (k: string) => {
    const v = num(form.get(k));
    return v > 0 ? v : null;
  };
  return {
    value: {
      symbol, side, lots, open_price: open, close_price: close, profit,
      open_time: o.toISOString(), close_time: c.toISOString(),
      take_profit: opt("take_profit"), stop_loss: opt("stop_loss"),
    },
  };
}

export async function addManualTrade(target: Target, _: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("Please sign in again.");
  const blocked = await assertWritable(supabase, target);
  if (blocked) return blocked;
  const r = readTradeForm(form);
  if ("error" in r) return fail(r.error!);
  const v = r.value;

  const { data, error } = await supabase
    .from("trades")
    .upsert(
      [{
        [parentCol(target)]: target.id, user_id: auth.user.id, ...v, source: "manual",
        dedupe_key: [v.symbol, v.side, v.lots, v.open_price, v.close_price, v.open_time, v.close_time, v.profit].join("|"),
      }],
      { onConflict: `${parentCol(target)},dedupe_key`, ignoreDuplicates: true },
    )
    .select("id");
  if (error) return fail(error.message);
  const ev = await afterTradeChange(supabase, target);
  if (!data?.length) return fail("That trade already exists.");
  return { ok: true, message: !ev || ev.status === "active" ? "Trade added." : `Trade added · challenge ${ev.status.toUpperCase()}.` };
}

export async function updateTrade(target: Target, tradeId: string, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const blocked = await assertWritable(supabase, target);
  if (blocked) return blocked;
  const r = readTradeForm(form);
  if ("error" in r) return fail(r.error!);
  const { data, error } = await supabase
    .from("trades").update(r.value).eq("id", tradeId).eq(parentCol(target), target.id).select("id");
  if (error) return fail(error.message);
  if (!data?.length) return fail("Trade not found.");
  await afterTradeChange(supabase, target);
  return { ok: true, message: "Trade updated." };
}

export async function deleteTrade(target: Target, tradeId: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("trades").delete().eq("id", tradeId).eq(parentCol(target), target.id);
  if (error) throw new Error(error.message);
  await afterTradeChange(supabase, target);
}

export async function saveTradeNotes(target: Target, tradeId: string, notes: string, tags: string) {
  const supabase = await createClient();
  const tagList = [...new Set(tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10);
  const { error } = await supabase
    .from("trades").update({ notes: notes.slice(0, 2000) || null, tags: tagList }).eq("id", tradeId).eq(parentCol(target), target.id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

/** Save which rules were followed for one trade. Titles are read server-side from your rules. */
export async function saveTradeChecks(tradeId: string, entries: { itemId: string; followed: boolean }[]): Promise<ActionState> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("Please sign in again.");
  if (!entries.length) return fail("No rules to save.");
  const ids = entries.map((e) => e.itemId);
  const { data: items, error: iErr } = await supabase.from("checklist_items").select("id, title").in("id", ids);
  if (iErr) return fail(iErr.message);
  const titles = new Map((items ?? []).map((i) => [i.id as string, i.title as string]));
  const rows = entries
    .filter((e) => titles.has(e.itemId))
    .map((e) => ({
      trade_id: tradeId, user_id: auth.user!.id, checklist_item_id: e.itemId,
      rule_title: titles.get(e.itemId)!, followed: !!e.followed,
    }));
  const { error } = await supabase.from("trade_checks").upsert(rows, { onConflict: "trade_id,checklist_item_id" });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Checklist saved." };
}

// ───────────── Journals ─────────────
function readJournalForm(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  const broker = String(form.get("broker") ?? "").trim() || "Exness";
  const currency = (String(form.get("currency") ?? "").trim() || "USD").toUpperCase();
  const starting = num(form.get("starting_balance"));
  const notes = String(form.get("notes") ?? "").trim();
  if (!name) return { error: "Give the journal a name." as const };
  if (name.length > 80) return { error: "Name is too long." as const };
  if (!(starting >= 0)) return { error: "Starting balance must be 0 or more." as const };
  return { value: { name, broker, currency, starting_balance: starting, notes: notes || null } };
}

export async function createJournal(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const r = readJournalForm(form);
  if ("error" in r) return fail(r.error!);
  const { data, error } = await supabase.from("journals").insert(r.value).select("id").single();
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  redirect(`/journal/${data.id}`);
}

export async function updateJournal(id: string, _: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const r = readJournalForm(form);
  if ("error" in r) return fail(r.error!);
  const { error } = await supabase.from("journals").update(r.value).eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Journal updated." };
}

export async function deleteJournal(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("journals").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
  redirect("/journal");
}

// ───────────── Rules checklist ─────────────
const DEFAULT_RULES: [string, string][] = [
  ["Trade matched my plan / setup", "Only take setups from my written trading plan."],
  ["Stop loss set before entry", "SL placed at entry, never moved further away."],
  ["Risk within my limit", "No more than 1% of balance risked on this trade."],
  ["Reward-to-risk at least 1:2", "Target is at least twice the distance of the stop."],
  ["No revenge / FOMO entry", "Not entered out of emotion after a loss or a fast move."],
  ["Traded inside my planned session", "Only trade the hours I chose."],
];

export async function createRule(_: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await createClient();
  const title = String(form.get("title") ?? "").trim();
  const description = String(form.get("description") ?? "").trim();
  if (!title) return fail("Write the rule first.");
  if (title.length > 120) return fail("Rule is too long (max 120 characters).");
  const { data: last } = await supabase.from("checklist_items").select("position").order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("checklist_items").insert({ title, description: description || null, position: (last?.position ?? 0) + 1 });
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Rule added." };
}

export async function updateRule(id: string, title: string, description: string): Promise<ActionState> {
  const supabase = await createClient();
  const t = title.trim();
  if (!t) return fail("A rule cannot be empty.");
  if (t.length > 120) return fail("Rule is too long (max 120 characters).");
  const { error } = await supabase.from("checklist_items").update({ title: t, description: description.trim().slice(0, 500) || null }).eq("id", id);
  if (error) return fail(error.message);
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

export async function setRuleActive(id: string, active: boolean) {
  const supabase = await createClient();
  const { error } = await supabase.from("checklist_items").update({ is_active: active }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function deleteRule(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("checklist_items").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}

export async function moveRule(id: string, dir: "up" | "down") {
  const supabase = await createClient();
  const { data } = await supabase.from("checklist_items").select("id, position").order("position").order("created_at");
  const list = data ?? [];
  const i = list.findIndex((x) => x.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  // Re-number everything so positions are always unique and gap-free.
  const reordered = [...list];
  [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
  await Promise.all(reordered.map((x, idx) => supabase.from("checklist_items").update({ position: idx + 1 }).eq("id", x.id)));
  revalidatePath("/", "layout");
}

export async function seedDefaultRules() {
  const supabase = await createClient();
  const { count } = await supabase.from("checklist_items").select("id", { count: "exact", head: true });
  if (count) return;
  const { error } = await supabase.from("checklist_items").insert(DEFAULT_RULES.map(([title, description], i) => ({ title, description, position: i + 1 })));
  if (error) throw new Error(error.message);
  revalidatePath("/", "layout");
}
