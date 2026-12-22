type Figures = { votes: Record<string, number | null>; registered: number | null; accredited: number | null; rejected: number | null };

/** Compares typed figures with what was read from the photo. Unread figures are reported, never treated as matching. */
export function differences(typed: Figures, read: Figures): string[] {
  const pairs: [string, number | null, number | null][] = [
    ...Object.keys(typed.votes).sort().map((p): [string, number | null, number | null] => [p, typed.votes[p], read.votes[p] ?? null]),
    ["Registered", typed.registered, read.registered],
    ["Accredited", typed.accredited, read.accredited],
    ["Rejected", typed.rejected, read.rejected],
  ];
  return pairs.flatMap(([name, t, r]) =>
    r === null ? [`${name}: not clear in what the agent sent`] : t === r ? [] : [`${name}: typed ${t}, agent sent ${r}`]);
}
