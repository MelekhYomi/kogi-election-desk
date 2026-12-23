import Link from "next/link";

/**
 * Kogi's 21 LGAs as a hex map, roughly where each sits (north at the top, the Niger-Benue confluence at Lokoja).
 * Schematic, not to scale: every LGA gets the same space, so small LGAs stay readable.
 */
const CELLS: Record<string, [col: number, row: number, short: string]> = {
  "Yagba West": [0, 0, "Yagba W"], Mopamuro: [1, 0, "Mopamuro"], "Yagba East": [2, 0, "Yagba E"],
  "Kogi (KK)": [3, 0, "Kogi KK"], Bassa: [4, 0, "Bassa"], Omala: [6, 0, "Omala"],
  Ijumu: [0, 1, "Ijumu"], "Kabba-Bunu": [1, 1, "Kabba"], Lokoja: [3, 1, "Lokoja"], Dekina: [5, 1, "Dekina"], Ankpa: [6, 1, "Ankpa"],
  Okehi: [2, 2, "Okehi"], Adavi: [3, 2, "Adavi"], Ajaokuta: [4, 2, "Ajaokuta"], Ofu: [5, 2, "Ofu"], Olamaboro: [6, 2, "Olamaboro"],
  "Ogori-Magongo": [1, 3, "Ogori"], Okene: [2, 3, "Okene"], Idah: [4, 3, "Idah"], "Igalamela-Odolu": [5, 3, "Igalamela"],
  Ibaji: [4, 4, "Ibaji"],
};

export type Cell = { color?: string; strength?: "full" | "part"; line2?: string; tip: string };

const R = 36, W = Math.sqrt(3) * R;
const centre = (col: number, row: number) => [W / 2 + 4 + col * W + (row % 2 ? W / 2 : 0), R + 4 + row * R * 1.5] as const;
const hex = (x: number, y: number) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * (60 * i - 90); return `${(x + (R - 1.5) * Math.cos(a)).toFixed(1)},${(y + (R - 1.5) * Math.sin(a)).toFixed(1)}`; }).join(" ");

export default function KogiMap({ cells, href, title = "Map of Kogi's 21 local governments", selected }: {
  cells: Record<string, Cell>; href?: (lga: string) => string; title?: string; selected?: string;
}) {
  const width = W * 7.5 + 8, height = R * 1.5 * 4 + R * 2 + 8;
  return (
    <svg className="kogimap" viewBox={`0 0 ${width.toFixed(0)} ${height.toFixed(0)}`} role="img" aria-label={title}>
      {Object.entries(CELLS).map(([lga, [col, row, short]]) => {
        const [x, y] = centre(col, row);
        const c = cells[lga];
        const fill = c?.color ? `color-mix(in srgb, ${c.color} ${c.strength === "part" ? 28 : 62}%, var(--card))` : "var(--bg)";
        const body = (
          <g className={lga === selected ? "sel" : undefined}>
            <title>{c?.tip ?? lga}</title>
            <polygon points={hex(x, y)} fill={fill} stroke={c?.color ?? "var(--line)"} strokeWidth={c?.color ? 2.5 : 1.5}
              strokeDasharray={c?.color ? undefined : "4 3"} />
            <text x={x} y={y - (c?.line2 ? 4 : -4)} textAnchor="middle" className="hx-name">{short}</text>
            {c?.line2 && <text x={x} y={y + 12} textAnchor="middle" className="hx-sub">{c.line2}</text>}
          </g>
        );
        return href ? <Link key={lga} href={href(lga)} aria-label={c?.tip ?? lga}>{body}</Link> : <g key={lga}>{body}</g>;
      })}
    </svg>
  );
}
