"use client";
import { useState } from "react";
import { UNIT_NAMES } from "@/lib/units";

/** Where a field agent reports from: an LGA, optionally one ward, optionally one polling unit. */
export default function AssignPicker({ lga = "", ward = null, unit = null }: { lga?: string; ward?: number | null; unit?: number | null }) {
  const [l, setL] = useState(lga);
  const [w, setW] = useState(ward ? String(ward) : "");
  const [u, setU] = useState(unit ? String(unit) : "");
  const wards = l ? Object.entries(UNIT_NAMES[l] ?? {}) : [];
  const units = l && w ? UNIT_NAMES[l]?.[w] ?? [] : [];
  return (
    <fieldset className="assign">
      <legend className="mut">Field agents report from (leave blank for other roles)</legend>
      <label>LGA
        <select name="assigned_lga" value={l} onChange={(e) => { setL(e.target.value); setW(""); setU(""); }}>
          <option value="">Not assigned</option>
          {Object.keys(UNIT_NAMES).map((x) => <option key={x}>{x}</option>)}
        </select>
      </label>
      <label>Ward
        <select name="assigned_ward" value={w} onChange={(e) => { setW(e.target.value); setU(""); }} disabled={!l}>
          <option value="">Any ward in the LGA</option>
          {wards.map(([n, list]) => <option key={n} value={n}>Ward {n.padStart(2, "0")} ({list.length} units)</option>)}
        </select>
      </label>
      <label>Polling unit
        <select name="assigned_unit" value={u} onChange={(e) => setU(e.target.value)} disabled={!w}>
          <option value="">Any unit in the ward</option>
          {units.map(([n, name]) => <option key={n} value={n}>{String(n).padStart(3, "0")} · {name}</option>)}
        </select>
      </label>
    </fieldset>
  );
}
