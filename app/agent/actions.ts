"use server";
import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { aiReady, canRead, readFigures, type Sheet, type Source } from "@/lib/ai";
import { ALL_ELECTIONS, SPLIT_LGAS, WARDS } from "@/lib/kogi";
import { extension, MEDIA } from "@/lib/media";

const MESSAGES: Record<string, string> = {
  MISSING: "Fill in every field.",
  BAD_VOTES: "The party list changed or a vote figure is invalid. Reload and try again.",
  OVER_REGISTERED: "Accredited voters cannot exceed registered voters.",
  OVER_ACCREDITED: "Party votes plus rejected votes exceed accredited voters.",
  DUPLICATE: "This local government (or seat) is already reported for this election. Ask your supervisor if it needs correcting.",
  NO_SEAT: "Choose which of the LGA's two assembly seats this is.",
  ASSEMBLY_OFF: "State House of Assembly reporting is switched off. Ask your admin.",
};

export type ReportInput = {
  election: string; lga: string; part?: number; registered: number; accredited: number; rejected: number;
  votes: Record<string, number>; fieldAgent: string; channel: string; sheetPath: string | null; message: string;
};

export async function submitReport(r: ReportInput): Promise<{ error?: string }> {
  await requireRole("agent", "admin");
  if (!Object.hasOwn(ALL_ELECTIONS, r.election) || !Object.hasOwn(WARDS, r.lga)) return { error: "Choose a valid election and area." };
  const part = r.election === "assembly" && SPLIT_LGAS[r.lga] ? r.part ?? 0 : 0;
  const db = await userClient();
  const { error } = await db.rpc("submit_report", {
    p_election: r.election, p_lga: r.lga, p_registered: r.registered, p_accredited: r.accredited,
    p_rejected: r.rejected, p_votes: r.votes, p_field_agent: r.fieldAgent, p_channel: r.channel,
    p_sheet_path: r.sheetPath, p_message: r.message, ...(part ? { p_part: part } : {}),
  });
  if (error) return { error: MESSAGES[error.message] ?? "Could not save. Check your connection and try again." };
  revalidatePath("/agent");
  return {};
}

/** Reads the field agent's message and attachment to pre-fill the form. A person checks before sending. */
export async function readMessage(input: { message: string; path: string | null }): Promise<{ sheet?: Sheet; error?: string }> {
  const me = await requireRole("agent", "admin", "field");
  if (!(await aiReady())) return { error: "AI reading is not set up yet." };
  const db = await userClient();
  const sources: Source[] = [];
  if (input.message.trim()) sources.push({ text: `Field agent's message:\n${input.message.slice(0, 4000)}` });
  if (input.path) {
    const mime = MEDIA[extension(input.path)];
    if (!input.path.startsWith(`${me.id}/`) || !mime) return { error: "That file cannot be read." };
    if (!(await canRead(mime))) return { error: "This AI cannot read audio or video. Type the figures in." };
    const file = await db.storage.from("sheets").download(input.path);
    if (!file.data) return { error: "Could not open the file. Try again." };
    sources.push({ mime, data: Buffer.from(await file.data.arrayBuffer()) });
  }
  if (!sources.length) return { error: "Paste the message or add a file first." };
  const { data } = await db.from("parties").select("code").eq("active", true).order("code");
  if (!data?.length) return { error: "No parties are set up." };
  try {
    return { sheet: await readFigures(sources, data.map((p) => p.code as string)) };
  } catch (e) {
    console.error(e);
    return { error: "The AI could not read it just now. Type the figures in." };
  }
}
