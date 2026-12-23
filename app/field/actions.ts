"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ALL_ELECTIONS } from "@/lib/kogi";
import { unitExists } from "@/lib/units";

const MESSAGES: Record<string, string> = {
  NOT_ALLOWED: "Your account cannot send polling unit results.",
  UNITS_OFF: "Polling unit reporting is switched off. Send your figures to the server room as usual.",
  NOT_ASSIGNED: "That polling unit is not the one you are assigned to. Ask your admin if this is wrong.",
  MISSING: "Fill in every figure.",
  BAD_VOTES: "The party list changed or a vote figure is invalid. Reload and try again.",
  OVER_REGISTERED: "Accredited voters cannot exceed registered voters.",
  OVER_ACCREDITED: "Party votes plus rejected votes exceed accredited voters.",
  PHOTO_REQUIRED: "Take a photo of the result sheet before sending.",
  GPS_REQUIRED: "Your location is needed. Allow location for this site, then press Get my location.",
  BAD_PHOTO: "The photo did not upload properly. Take it again.",
  ASSEMBLY_OFF: "State House of Assembly reporting is switched off. Ask your admin.",
  DUPLICATE: "This polling unit already has a result for this election. Ask your supervisor if it needs correcting.",
};

export type UnitInput = {
  election: string; lga: string; ward: number; unit: number; registered: number; accredited: number; rejected: number;
  votes: Record<string, number>; sheetPath: string | null; message: string;
  lat: number | null; lng: number | null; accuracy: number | null;
};

/** Sends one polling unit result. The database checks the assignment, the figures and the location. */
export async function submitUnitReport(r: UnitInput): Promise<{ error?: string; gps?: string }> {
  await requireRole("field", "agent", "admin");
  if (!Object.hasOwn(ALL_ELECTIONS, r.election) || !unitExists(r.lga, r.ward, r.unit)) return { error: "Choose a valid election and polling unit." };
  const db = await userClient();
  const { data: id, error } = await db.rpc("submit_unit_report", {
    p_election: r.election, p_lga: r.lga, p_ward: r.ward, p_unit: r.unit, p_registered: r.registered,
    p_accredited: r.accredited, p_rejected: r.rejected, p_votes: r.votes, p_sheet_path: r.sheetPath,
    p_message: r.message, p_lat: r.lat, p_lng: r.lng, p_accuracy: r.accuracy,
  });
  if (error) return { error: MESSAGES[error.message] ?? "Could not send. Your figures are kept on this phone; try again when you have signal." };
  const { data } = await db.from("unit_reports").select("gps_check").eq("id", id).maybeSingle();
  revalidatePath("/field");
  revalidatePath("/agent");
  return { gps: (data?.gps_check as string) ?? "" };
}
