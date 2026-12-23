"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiReady, writeBriefing } from "@/lib/ai";
import { compare, type FieldRow, type IrevWard } from "@/lib/compare";
import { contests, ELECTIONS, WARDS, type Election } from "@/lib/kogi";
import { tally, type Approved } from "@/lib/tally";
import { candidateBook, type CandidateRow } from "@/lib/candidates";
import { approvedResults } from "@/lib/results";
import { getSettings } from "@/lib/settings";

export async function refreshBriefing(form: FormData) {
  await requireRole("supervisor", "admin");
  const election = String(form.get("e")) as Election;
  if (!Object.hasOwn(ELECTIONS, election)) redirect("/client");
  let msg = "failed";
  try {
    const db = await userClient();
    const rules = await getSettings(db);
    const [reports, parties, irev, cands] = await Promise.all([
      approvedResults(db, election, rules.reporting_level),
      db.from("parties").select("code").eq("active", true),
      db.from("irev_wards").select("*").eq("election", election),
      db.from("candidates").select("election, contest, party, name").eq("election", election),
    ]);
    const book = candidateBook(rules.show_candidates ? (cands.data ?? []) as CandidateRow[] : []);
    if ((await aiReady()) && !reports.error && !parties.error && !irev.error) {
      const rows: Approved[] = reports.rows;
      const codes = parties.data.map((p) => p.code as string);
      // All arithmetic is done here; the AI only puts it into words.
      const facts = Object.entries(contests(election)).map(([name, lgas]) => {
        const t = tally(rows, lgas, codes);
        return `${ELECTIONS[election]}, ${name}: ${t.lgasIn} of ${t.lgasAll} local governments reported. Votes: ${t.ranked.map(([p, v]) => `${p}${book(election, name, p) ? ` (${book(election, name, p)})` : ""} ${v}`).join(", ")}.` +
          (t.ranked.length > 1 ? ` Margin between first and second: ${t.ranked[0][1] - t.ranked[1][1]}.` : "") +
          ` LGAs with nothing approved: ${lgas.filter((l) => !rows.some((r) => r.lga === l)).join(", ") || "none"}.`;
      });
      const bad = compare(rows as FieldRow[], irev.data as IrevWard[], WARDS, codes).filter((l) => l.status === "mismatch");
      facts.push(`Areas where field figures differ from IReV entries: ${bad.map((l) => `${l.lga} LGA total`).join(", ") || "none found so far"}.`);
      const body = await writeBriefing(facts.join("\n"));
      const { error } = await adminClient().from("briefings").upsert({ election, body, written_at: new Date().toISOString() });
      if (body && !error) msg = "written";
    }
  } catch (e) {
    console.error(e);
  }
  redirect(`/client?e=${election}&msg=${msg}`);
}
