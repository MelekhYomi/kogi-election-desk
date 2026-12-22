"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiReady, writeBriefing } from "@/lib/ai";
import { compare, type FieldRow, type IrevWard } from "@/lib/compare";
import { contests, ELECTIONS, WARDS, wardLabel, type Election } from "@/lib/kogi";
import { tally, type Approved } from "@/lib/tally";

export async function refreshBriefing(form: FormData) {
  await requireRole("supervisor", "admin");
  const election = String(form.get("e")) as Election;
  if (!Object.hasOwn(ELECTIONS, election)) redirect("/client");
  let msg = "failed";
  try {
    const db = await userClient();
    const [reports, parties, irev] = await Promise.all([
      db.from("reports").select("lga, ward, registered, accredited, rejected, votes").eq("election", election).eq("status", "approved"),
      db.from("parties").select("code").eq("active", true),
      db.from("irev_wards").select("*").eq("election", election),
    ]);
    if (aiReady && !reports.error && !parties.error && !irev.error) {
      const rows = reports.data as Approved[];
      const codes = parties.data.map((p) => p.code as string);
      // All arithmetic is done here; the AI only puts it into words.
      const facts = Object.entries(contests(election)).map(([name, lgas]) => {
        const t = tally(rows, lgas, WARDS, codes);
        return `${ELECTIONS[election]}, ${name}: ${t.wardsIn} of ${t.wardsAll} wards reported. Votes: ${t.ranked.map(([p, v]) => `${p} ${v}`).join(", ")}.` +
          (t.ranked.length > 1 ? ` Margin between first and second: ${t.ranked[0][1] - t.ranked[1][1]}.` : "") +
          ` LGAs with nothing approved: ${lgas.filter((l) => !rows.some((r) => r.lga === l)).join(", ") || "none"}.`;
      });
      const bad = compare(rows as FieldRow[], irev.data as IrevWard[], WARDS, codes).filter((l) => l.status === "mismatch");
      facts.push(`Areas where field figures differ from IReV entries: ${bad.map((l) => `${l.lga} ${wardLabel(l.ward)}`).join(", ") || "none found so far"}.`);
      const body = await writeBriefing(facts.join("\n"));
      const { error } = await adminClient().from("briefings").upsert({ election, body, written_at: new Date().toISOString() });
      if (body && !error) msg = "written";
    }
  } catch (e) {
    console.error(e);
  }
  redirect(`/client?e=${election}&msg=${msg}`);
}
