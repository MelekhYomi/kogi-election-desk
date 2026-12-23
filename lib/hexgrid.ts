/**
 * Kogi's 21 LGAs on a hex grid, roughly where each sits (north at the top, the Niger-Benue confluence at Lokoja).
 * Schematic, not to scale: every LGA gets the same space, so small LGAs stay readable.
 */
export const CELLS: Record<string, [col: number, row: number, short: string]> = {
  "Yagba West": [0, 0, "Yagba W"], Mopamuro: [1, 0, "Mopamuro"], "Yagba East": [2, 0, "Yagba E"],
  "Kogi (KK)": [3, 0, "Kogi KK"], Bassa: [4, 0, "Bassa"], Omala: [6, 0, "Omala"],
  Ijumu: [0, 1, "Ijumu"], "Kabba-Bunu": [1, 1, "Kabba"], Lokoja: [3, 1, "Lokoja"], Dekina: [5, 1, "Dekina"], Ankpa: [6, 1, "Ankpa"],
  Okehi: [2, 2, "Okehi"], Adavi: [3, 2, "Adavi"], Ajaokuta: [4, 2, "Ajaokuta"], Ofu: [5, 2, "Ofu"], Olamaboro: [6, 2, "Olamaboro"],
  "Ogori-Magongo": [1, 3, "Ogori"], Okene: [2, 3, "Okene"], Idah: [4, 3, "Idah"], "Igalamela-Odolu": [5, 3, "Igalamela"],
  Ibaji: [4, 4, "Ibaji"],
};

export const R = 36, W = Math.sqrt(3) * R;
export const MAP_W = W * 7.5 + 8, MAP_H = R * 1.5 * 4 + R * 2 + 8;
export const centre = (col: number, row: number) => [W / 2 + 4 + col * W + (row % 2 ? W / 2 : 0), R + 4 + row * R * 1.5] as const;
export const hexPoints = (x: number, y: number, r = R - 1.5) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 90); return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`; }).join(" ");
