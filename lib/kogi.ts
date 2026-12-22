/** Ward counts per LGA from an older published list; confirm against INEC's current one. */
export const WARDS: Record<string, number> = {
  Adavi: 11, Ajaokuta: 14, Ankpa: 13, Bassa: 10, Dekina: 12, Ibaji: 10, Idah: 10,
  "Igalamela-Odolu": 10, Ijumu: 15, "Kabba-Bunu": 15, "Kogi (KK)": 11, Lokoja: 10,
  Mopamuro: 10, Ofu: 11, "Ogori-Magongo": 10, Okehi: 11, Okene: 11, Olamaboro: 10,
  Omala: 11, "Yagba East": 10, "Yagba West": 14,
};
export const ELECTIONS = { president: "Presidential", senate: "Senate", reps: "House of Reps" } as const;
export type Election = keyof typeof ELECTIONS;
export const wardLabel = (w: number) => (w === 0 ? "LGA total" : `Ward ${w}`);
