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
