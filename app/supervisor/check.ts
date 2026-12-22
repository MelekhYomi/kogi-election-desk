"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiReady, canRead, readFigures, type Source } from "@/lib/ai";
import { differences } from "@/lib/differences";
import { WARDS } from "@/lib/kogi";
import { extension, MEDIA } from "@/lib/media";

export async function checkPhoto(form: FormData) {
  await requireRole("supervisor", "admin");
  const id = Number(form.get("id"));
  const lga = String(form.get("lga") ?? "");
  const back = (msg: string) => `/supervisor?msg=${msg}${Object.hasOwn(WARDS, lga) ? `&lga=${encodeURIComponent(lga)}` : ""}`;
  let msg = "checkfailed";
  try {
    const db = await userClient();
    const { data: r } = await db.from("reports").select("votes, registered, accredited, rejected, sheet_path, message").eq("id", id).single();
    const sources: Source[] = [];
    if (r?.message) sources.push({ text: `Field agent's message:\n${r.message}` });
    if (r?.sheet_path) {
      const mime = MEDIA[extension(r.sheet_path)];
      const file = mime && (await canRead(mime)) ? await db.storage.from("sheets").download(r.sheet_path) : null;
      // Never report a check as done if the attachment was left out of it.
      if (!file?.data) sources.length = 0;
      else sources.push({ mime, data: Buffer.from(await file.data.arrayBuffer()) });
    }
    if ((await aiReady()) && r && sources.length) {
      const sheet = await readFigures(sources, Object.keys(r.votes).sort());
      const { error } = await adminClient().from("ai_checks").upsert({
        report_id: id, readable: sheet.readable, differences: differences(r, sheet), notes: sheet.notes.slice(0, 500),
        checked_at: new Date().toISOString(),
      });
      if (!error) msg = "checked";
    }
  } catch (e) {
    console.error(e);
  }
  redirect(back(msg));
}
