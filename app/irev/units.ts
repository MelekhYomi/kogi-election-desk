"use server";
import { requireRole } from "@/lib/auth";
import { WARDS } from "@/lib/kogi";
import list from "@/data/kogi-polling-units.json";

/** Polling units of one ward, as INEC lists them: [unit number, name]. Kept on the server so the page stays small. */
const UNITS = list as unknown as Record<string, Record<string, [number, string][]>>;

export async function unitsIn(lga: string, ward: number): Promise<[number, string][]> {
  await requireRole("agent", "supervisor", "admin");
  if (!Object.hasOwn(WARDS, lga)) return [];
  return UNITS[lga]?.[String(ward)] ?? [];
}
