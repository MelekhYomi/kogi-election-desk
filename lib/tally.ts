export type Approved = {
  lga: string; ward: number; registered: number; accredited: number; rejected: number; votes: Record<string, number>;
};

/** Adds up approved LGA reports. The database allows one per LGA and election. */
export function tally(rows: Approved[], lgas: string[], parties: string[]) {
  const votes: Record<string, number> = Object.fromEntries(parties.map((p) => [p, 0]));
  let registered = 0, accredited = 0, rejected = 0, lgasIn = 0;
  for (const r of rows) {
    if (!lgas.includes(r.lga)) continue;
    for (const [p, v] of Object.entries(r.votes)) votes[p] = (votes[p] ?? 0) + v;
    registered += r.registered;
    accredited += r.accredited;
    rejected += r.rejected;
    lgasIn += 1;
  }
  const ranked = Object.entries(votes).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const valid = ranked.reduce((s, [, v]) => s + v, 0);
  return { ranked, valid, registered, accredited, rejected, lgasIn, lgasAll: lgas.length };
}

export function summary(t: ReturnType<typeof tally>): string {
  if (t.lgasIn === 0) return "Nothing approved yet.";
  const [first, second] = t.ranked;
  const left = t.lgasAll - t.lgasIn;
  const partial = left > 0 ? ` with ${left} ${left === 1 ? "local government" : "local governments"} still to come` : "";
  if (second && first[1] === second[1]) return `${first[0]} and ${second[0]} are level${partial}.`;
  return `${first[0]} leads${second ? ` ${second[0]} by ${(first[1] - second[1]).toLocaleString("en-NG")} votes` : ""}${partial}.`;
}
