export type FieldRow = { lga: string; ward: number; votes: Record<string, number> };
export type IrevWard = { lga: string; ward: number; ward_units: number; sheets: number; votes: Record<string, number> };
export type Line = {
  lga: string; ward: number; status: "match" | "mismatch" | "incomplete" | "no-field";
  progress: string; diff: Record<string, number>;
};

/** Compares each approved field report with IReV sheets. Judged only when every sheet for that area is in. */
export function compare(field: FieldRow[], irev: IrevWard[], wards: Record<string, number>, parties: string[]): Line[] {
  const judge = (lga: string, ward: number, mine: Record<string, number> | null, theirs: IrevWard[]): Line => {
    const wanted = ward === 0 ? wards[lga] : 1;
    const whole = theirs.filter((w) => w.sheets === w.ward_units).length;
    const progress = ward === 0 ? `${whole}/${wanted} wards complete`
      : theirs[0] ? `${theirs[0].sheets}/${theirs[0].ward_units} sheets` : "no sheets";
    const diff: Record<string, number> = {};
    if (!mine) return { lga, ward, status: "no-field", progress, diff };
    if (whole < wanted) return { lga, ward, status: "incomplete", progress, diff };
    for (const p of parties) {
      const d = (mine[p] ?? 0) - theirs.reduce((s, w) => s + (w.votes[p] ?? 0), 0);
      if (d) diff[p] = d;
    }
    return { lga, ward, status: Object.keys(diff).length ? "mismatch" : "match", progress, diff };
  };
  const lines = field.map((f) =>
    judge(f.lga, f.ward, f.votes, irev.filter((w) => w.lga === f.lga && (f.ward === 0 || w.ward === f.ward))));
  for (const w of irev) {
    if (!field.some((f) => f.lga === w.lga && (f.ward === 0 || f.ward === w.ward))) lines.push(judge(w.lga, w.ward, null, [w]));
  }
  const order = { mismatch: 0, incomplete: 1, "no-field": 2, match: 3 };
  return lines.sort((a, b) => order[a.status] - order[b.status] || a.lga.localeCompare(b.lga) || a.ward - b.ward);
}
