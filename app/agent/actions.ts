"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ELECTIONS, WARDS } from "@/lib/kogi";

const MESSAGES: Record<string, string> = {
  MISSING: "Fill in every field.",
  BAD_VOTES: "The party list changed or a vote figure is invalid. Reload and try again.",
  OVER_REGISTERED: "Accredited voters cannot exceed registered voters.",
  OVER_ACCREDITED: "Party votes plus rejected votes exceed accredited voters.",
  DUPLICATE: "This area is already reported (as this ward or an LGA total). Ask your supervisor if it needs correcting.",
};

export type ReportInput = {
  election: string; lga: string; ward: number; registered: number; accredited: number;
  rejected: number; votes: Record<string, number>; fieldAgent: string; channel: string; sheetPath: string | null;
};

export async function submitReport(r: ReportInput): Promise<{ error?: string }> {
  await requireRole("agent", "admin");
  // The database checks the figures; the area names are checked here.
  if (!Object.hasOwn(ELECTIONS, r.election) || !Object.hasOwn(WARDS, r.lga) || !(r.ward >= 0 && r.ward <= WARDS[r.lga])) {
    return { error: "Choose a valid election and area." };
  }
  const db = await userClient();
  const { error } = await db.rpc("submit_report", {
    p_election: r.election, p_lga: r.lga, p_ward: r.ward, p_registered: r.registered,
    p_accredited: r.accredited, p_rejected: r.rejected, p_votes: r.votes,
    p_field_agent: r.fieldAgent, p_channel: r.channel, p_sheet_path: r.sheetPath,
  });
  if (error) return { error: MESSAGES[error.message] ?? "Could not save. Check your connection and try again." };
  revalidatePath("/agent");
  return {};
}
