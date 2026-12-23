import type { Election } from "./kogi";
import type { Approved } from "./tally";
import type { Level } from "./settings";
import type { SupabaseClient } from "@supabase/supabase-js";
import { unitsInLga } from "./units";

export type Results = {
  rows: Approved[];                 // one row per LGA with approved figures
  units: Record<string, number>;    // polling units counted per LGA (unit reports only)
  fromUnits: Set<string>;           // LGAs whose figures are added up from polling units
  error: boolean;
};

/** An LGA is complete with an approved LGA total, or once every one of its polling units is approved. */
export const complete = (r: Results, lga: string) =>
  r.rows.some((x) => x.lga === lga) && (!r.fromUnits.has(lga) || (r.units[lga] ?? 0) >= unitsInLga(lga));

/**
 * Approved results per LGA, by the admin's reporting level:
 * LGA totals; polling units added up per LGA (in the database); or both, where an approved
 * LGA total wins and polling units fill in LGAs that have none.
 */
export async function approvedResults(db: SupabaseClient, election: Election, level: Level): Promise<Results> {
  const wantLga = level !== "unit", wantUnits = level !== "lga";
  const [lga, unit] = await Promise.all([
    wantLga ? db.from("reports").select("lga, ward, registered, accredited, rejected, votes").eq("election", election).eq("status", "approved") : null,
    wantUnits ? db.from("unit_totals").select("lga, units, registered, accredited, rejected, votes").eq("election", election) : null,
  ]);
  const lgaRows = (lga?.data ?? []) as Approved[];
  const unitRows = (unit?.data ?? []) as (Approved & { units: number })[];
  const units = Object.fromEntries(unitRows.map((u) => [u.lga, u.units]));
  const have = new Set(lgaRows.map((r) => r.lga));
  const fromUnits = new Set<string>();
  const rows = [...lgaRows];
  for (const u of unitRows) {
    if (have.has(u.lga)) continue;
    fromUnits.add(u.lga);
    rows.push({ lga: u.lga, ward: 0, registered: Number(u.registered), accredited: Number(u.accredited), rejected: Number(u.rejected), votes: u.votes });
  }
  return { rows, units, fromUnits, error: Boolean(lga?.error || unit?.error) };
}
