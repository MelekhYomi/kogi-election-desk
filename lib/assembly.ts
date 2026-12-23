import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSEMBLY_SEATS, SPLIT_LGAS } from "./kogi";
import { UNIT_NAMES, unitsInLga } from "./units";
import type { Level } from "./settings";

type Figures = { registered: number; accredited: number; rejected: number; votes: Record<string, number> };
export type SeatResult = (typeof ASSEMBLY_SEATS)[number] & {
  figures: Figures | null;   // approved figures for the seat, or null
  fromUnits: boolean;        // added up from polling units
  units: number;             // polling units counted
  unitsAll: number;          // polling units in the seat (0 = not known: split LGA wards not assigned)
};

/** Which seat (1 or 2) each ward of the four split LGAs belongs to, as the admin set it. */
export async function wardParts(db: SupabaseClient) {
  const { data, error } = await db.from("assembly_wards").select("lga, ward, part");
  return { parts: Object.fromEntries((data ?? []).map((w) => [`${w.lga}|${w.ward}`, w.part as number])), error: Boolean(error) };
}

const unitsInSeat = (lga: string, part: number, parts: Record<string, number>) =>
  !SPLIT_LGAS[lga] ? unitsInLga(lga)
    : Object.entries(UNIT_NAMES[lga] ?? {}).filter(([w]) => parts[`${lga}|${w}`] === part).reduce((a, [, u]) => a + u.length, 0);

/**
 * Approved results for the 25 assembly seats, by the admin's reporting level (same rule as the national
 * elections: in "both", an approved LGA or seat total takes the place of its polling units).
 */
export async function seatResults(db: SupabaseClient, level: Level) {
  const [lga, unit, { parts }] = await Promise.all([
    level !== "unit" ? db.from("reports").select("lga, part, registered, accredited, rejected, votes").eq("election", "assembly").eq("status", "approved") : null,
    level !== "lga" ? db.from("unit_seat_totals").select("*") : null,
    wardParts(db),
  ]);
  const totals = (lga?.data ?? []) as (Figures & { lga: string; part: number })[];
  const units = (unit?.data ?? []) as (Figures & { lga: string; part: number; units: number })[];
  const seats: SeatResult[] = ASSEMBLY_SEATS.map((s) => {
    const t = totals.find((r) => r.lga === s.lga && r.part === s.part);
    const u = units.find((r) => r.lga === s.lga && r.part === s.part);
    const unitsAll = unitsInSeat(s.lga, s.part, parts);
    if (t) return { ...s, figures: t, fromUnits: false, units: u?.units ?? 0, unitsAll };
    if (u) return { ...s, figures: { registered: Number(u.registered), accredited: Number(u.accredited), rejected: Number(u.rejected), votes: u.votes }, fromUnits: true, units: u.units, unitsAll };
    return { ...s, figures: null, fromUnits: false, units: 0, unitsAll };
  });
  // Approved polling units in a split LGA whose ward has no seat yet.
  const unassigned = units.filter((u) => u.part === 0 && SPLIT_LGAS[u.lga]).reduce((a, u) => a + u.units, 0);
  const splitUnmapped = Object.keys(SPLIT_LGAS).filter((l) => Object.keys(UNIT_NAMES[l] ?? {}).some((w) => !parts[`${l}|${w}`]));
  return { seats, unassigned, splitUnmapped, parts, error: Boolean(lga?.error || unit?.error) };
}

/** Parties ranked by votes in a seat. */
export const rank = (f: Figures | null) => Object.entries(f?.votes ?? {}).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

/** A seat is complete with an approved seat total, or once every polling unit in it is approved. */
export const seatComplete = (s: SeatResult) => Boolean(s.figures) && (!s.fromUnits || (s.unitsAll > 0 && s.units >= s.unitsAll));
