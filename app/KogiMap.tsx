import Link from "next/link";

import { CELLS, MAP_H, MAP_W, centre, hexPoints as hex } from "@/lib/hexgrid";

export type Cell = { color?: string; strength?: "full" | "part"; line2?: string; tip: string };

export default function KogiMap({ cells, href, title = "Map of Kogi's 21 local governments", selected }: {
  cells: Record<string, Cell>; href?: (lga: string) => string; title?: string; selected?: string;
}) {
  const width = MAP_W, height = MAP_H;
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
