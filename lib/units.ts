import UNITS from "@/data/kogi-polling-units.json";

/** Polling units by LGA and ward, from INEC's locator: { lga: { ward: [[unit, name], ...] } }. */
export const UNIT_NAMES = UNITS as unknown as Record<string, Record<string, [number, string][]>>;

/** INEC's two-digit LGA codes follow alphabetical order: 01 Adavi ... 21 Yagba West. */
export const LGA_CODES: Record<string, string> = Object.fromEntries(
  Object.keys(UNIT_NAMES).map((l, i) => [l, String(i + 1).padStart(2, "0")]),
);
const BY_CODE = Object.fromEntries(Object.entries(LGA_CODES).map(([l, c]) => [c, l]));

export const TOTAL_UNITS = Object.values(UNIT_NAMES).reduce((s, w) => s + Object.values(w).reduce((a, u) => a + u.length, 0), 0);
export const unitsInLga = (lga: string) => Object.values(UNIT_NAMES[lga] ?? {}).reduce((a, u) => a + u.length, 0);

export const unitName = (lga: string, ward: number, unit: number) =>
  UNIT_NAMES[lga]?.[String(ward)]?.find(([n]) => n === unit)?.[1] ?? "";
export const unitExists = (lga: string, ward: number, unit: number) => Boolean(unitName(lga, ward, unit));

/** INEC's code, e.g. 22/01/03/012 (22 is Kogi). */
export const unitCode = (lga: string, ward: number, unit: number) =>
  `22/${LGA_CODES[lga] ?? "??"}/${String(ward).padStart(2, "0")}/${String(unit).padStart(3, "0")}`;

/** Reads "22/01/03/012" or "01/03/012" back into LGA, ward and unit. */
export function parseCode(code: string): { lga: string; ward: number; unit: number } | null {
  const parts = code.trim().split(/[/\-.]/).map((p) => p.trim()).filter(Boolean);
  const [l, w, u] = parts.length === 4 && parts[0] === "22" ? parts.slice(1) : parts;
  const lga = BY_CODE[String(Number(l)).padStart(2, "0")];
  const ward = Number(w), unit = Number(u);
  return lga && Number.isInteger(ward) && Number.isInteger(unit) && unitExists(lga, ward, unit) ? { lga, ward, unit } : null;
}
