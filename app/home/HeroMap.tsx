"use client";
import { useState } from "react";
import { CELLS, MAP_H, MAP_W, centre, hexPoints } from "@/lib/hexgrid";

type Info = Record<string, { district: string; wards: number; units: number }>;

/**
 * The hero's Kogi map: a wave of light runs across the LGAs (decoration, not results).
 * Hover or tap an LGA to see its district, wards and polling units.
 */
export default function HeroMap({ info }: { info: Info }) {
  const [pick, setPick] = useState("Lokoja");
  const p = info[pick];
  return (
    <div className="heromap">
      <svg viewBox={`0 0 ${MAP_W.toFixed(0)} ${MAP_H.toFixed(0)}`} role="img" aria-label="Kogi State's 21 local governments">
        <defs>
          <radialGradient id="glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4cc38a" stopOpacity=".55" />
            <stop offset="100%" stopColor="#4cc38a" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* The Niger and the Benue meet at Lokoja: two drawn rivers for orientation. */}
        <path className="river" d={`M ${centre(3, 0)[0] - 40} -10 C ${centre(3, 1)[0] - 30} ${centre(3, 1)[1] - 30}, ${centre(3, 1)[0]} ${centre(3, 1)[1]}, ${centre(3, 1)[0] + 8} ${centre(3, 1)[1] + 10} S ${centre(4, 3)[0] - 10} ${centre(4, 3)[1]}, ${centre(4, 4)[0] - 20} ${MAP_H + 10}`} />
        <path className="river" d={`M ${MAP_W + 10} ${centre(5, 0)[1] - 20} C ${centre(5, 0)[0]} ${centre(5, 0)[1] + 20}, ${centre(4, 1)[0]} ${centre(4, 1)[1] - 20}, ${centre(3, 1)[0] + 8} ${centre(3, 1)[1] + 10}`} />
        {Object.entries(CELLS).map(([lga, [col, row, short]]) => {
          const [x, y] = centre(col, row);
          const on = lga === pick;
          return (
            <g key={lga} className={`hx${on ? " on" : ""}`} tabIndex={0} role="button" aria-label={`${lga}: ${info[lga]?.units ?? 0} polling units`}
              onMouseEnter={() => setPick(lga)} onFocus={() => setPick(lga)} onClick={() => setPick(lga)}
              style={{ animationDelay: `${(col * 0.35 + row * 0.5).toFixed(2)}s` }}>
              {on && <circle cx={x} cy={y} r={58} fill="url(#glow)" className="halo" />}
              <polygon points={hexPoints(x, y)} />
              <text x={x} y={y + 4} textAnchor="middle">{short}</text>
            </g>
          );
        })}
      </svg>
      <div className="heromap-card" aria-live="polite">
        <span className="mut-l">{p?.district}</span>
        <b>{pick}</b>
        <span><strong>{p?.wards ?? 0}</strong> wards · <strong>{(p?.units ?? 0).toLocaleString("en-NG")}</strong> polling units</span>
      </div>
    </div>
  );
}
