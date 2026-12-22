"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiReady, readSheet } from "@/lib/ai";
import { differences } from "@/lib/differences";
import { WARDS } from "@/lib/kogi";

export async function checkPhoto(form: FormData) {
  await requireRole("supervisor", "admin");
  const id = Number(form.get("id"));
  const lga = String(form.get("lga") ?? "");
  const back = (msg: string) => `/supervisor?msg=${msg}${Object.hasOwn(WARDS, lga) ? `&lga=${encodeURIComponent(lga)}` : ""}`;
  let msg = "checkfailed";
  try {
    const db = await userClient();
    const { data: r } = await db.from("reports").select("votes, registered, accredited, rejected, sheet_path").eq("id", id).single();
    if (aiReady && r?.sheet_path) {
      const photo = await db.storage.from("sheets").download(r.sheet_path);
      if (photo.data) {
        const sheet = await readSheet(Buffer.from(await photo.data.arrayBuffer()), "image/jpeg", Object.keys(r.votes).sort());
        const { error } = await adminClient().from("ai_checks").upsert({
          report_id: id, readable: sheet.readable, differences: differences(r, sheet), notes: sheet.notes.slice(0, 500),
          checked_at: new Date().toISOString(),
        });
        if (!error) msg = "checked";
      }
    }
  } catch (e) {
    console.error(e);
  }
  redirect(back(msg));
}
