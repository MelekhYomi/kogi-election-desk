import { KOGI_WARDS } from "./wards";

/** Wards per LGA, from INEC's current list (see lib/wards.ts). */
export const WARDS: Record<string, number> = Object.fromEntries(Object.entries(KOGI_WARDS).map(([l, w]) => [l, w.length]));
export const ELECTIONS = { president: "Presidential", senate: "Senate", reps: "House of Reps" } as const;
export type Election = keyof typeof ELECTIONS;
const two = (n: number) => String(n).padStart(2, "0");
/** INEC ward name, or "" if the number is outside the list. */
export const wardName = (lga: string, w: number) => KOGI_WARDS[lga]?.[w - 1]?.[0] ?? "";
/** Polling units in a ward, by INEC's list. */
export const wardUnits = (lga: string, w: number) => KOGI_WARDS[lga]?.[w - 1]?.[1] ?? 0;
/** e.g. "Ward 03 · IRUVUCHEBA", with the INEC ward code first so it matches the sheets. */
export const wardLabel = (lga: string, w: number) =>
  w === 0 ? "LGA total" : wardName(lga, w) ? `Ward ${two(w)} · ${wardName(lga, w)}` : `Ward ${two(w)}`;

export const SENATE_DISTRICTS: Record<string, string[]> = {
  "Kogi Central": ["Adavi", "Ajaokuta", "Ogori-Magongo", "Okehi", "Okene"],
  "Kogi East": ["Ankpa", "Bassa", "Dekina", "Ibaji", "Idah", "Igalamela-Odolu", "Ofu", "Olamaboro", "Omala"],
  "Kogi West": ["Ijumu", "Kabba-Bunu", "Kogi (KK)", "Lokoja", "Mopamuro", "Yagba East", "Yagba West"],
};
export const CONSTITUENCIES: Record<string, string[]> = Object.fromEntries(
  [["Adavi", "Okehi"], ["Ajaokuta"], ["Ankpa", "Omala", "Olamaboro"], ["Bassa", "Dekina"],
   ["Idah", "Igalamela-Odolu", "Ibaji", "Ofu"], ["Ijumu", "Kabba-Bunu"], ["Lokoja", "Kogi (KK)"],
   ["Okene", "Ogori-Magongo"], ["Yagba East", "Yagba West", "Mopamuro"]].map((l) => [l.join(" / "), l]),
);
/** The contests in an election: one for President, one per seat for the National Assembly. */
export const contests = (e: Election): Record<string, string[]> =>
  e === "president" ? { "Kogi State": Object.keys(WARDS) } : e === "senate" ? SENATE_DISTRICTS : CONSTITUENCIES;

/** The other 35 states and the FCT. Kogi is added from our own figures. */
export const OTHER_STATES = [
  "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo",
  "Ekiti", "Enugu", "FCT", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kwara", "Lagos", "Nasarawa",
  "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara",
];
