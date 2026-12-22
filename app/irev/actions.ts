"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ELECTIONS, OTHER_STATES, WARDS } from "@/lib/kogi";

const MESSAGES: Record<string, string> = {
  BAD_VOTES: "Check the vote figures. If the party list changed, reload the page.",
  DUPLICATE: "Already entered. Tick “Correct an earlier entry” to replace it.",
  UNITS_DIFFER: "Other sheets in this ward give a different number of polling units. Check it.",
  TOO_MANY: "That is more sheets than the ward has polling units.",
  NOT_ALLOWED: "Your role cannot save this.",
};
export type Result = { error?: string };

async function call(fn: string, args: Record<string, unknown>): Promise<Result> {
  const db = await userClient();
  const { error } = await db.rpc(fn, args);
  if (error) return { error: MESSAGES[error.message] ?? "Could not save. Check the figures and your connection." };
  revalidatePath("/irev");
  return {};
}

export async function saveSheet(r: { election: string; lga: string; ward: number; unit: number; wardUnits: number; votes: Record<string, number>; replace: boolean }) {
  await requireRole("agent", "supervisor", "admin");
  if (!Object.hasOwn(ELECTIONS, r.election) || !Object.hasOwn(WARDS, r.lga) || !(r.ward >= 1 && r.ward <= WARDS[r.lga])) {
    return { error: "Choose a valid election and ward." };
  }
  return call("save_irev_sheet", { p_election: r.election, p_lga: r.lga, p_ward: r.ward, p_unit: r.unit, p_ward_units: r.wardUnits, p_votes: r.votes, p_replace: r.replace });
}

export async function saveState(r: { state: string; votes: Record<string, number>; source: string; replace: boolean }) {
  await requireRole("supervisor", "admin");
  if (!OTHER_STATES.includes(r.state)) return { error: "Choose a state." };
  return call("save_state_total", { p_state: r.state, p_votes: r.votes, p_source: r.source, p_replace: r.replace });
}
