import { assemblySeat, contests, type AnyElection } from "./kogi";

/**
 * The contest an LGA votes in: "Kogi State" for President, else its district, constituency or assembly seat.
 * For the assembly in a split LGA, part (1 or 2) picks the seat; without it there is no single answer.
 */
export function seatOf(election: AnyElection, lga: string, part = 0): string {
  if (election === "assembly") return assemblySeat(lga, part);
  return Object.entries(contests(election)).find(([, list]) => list.includes(lga))?.[0] ?? "";
}

export type CandidateRow = { election: AnyElection; contest: string; party: string; name: string };

/** Looks up a candidate's name by contest and party. */
export function candidateBook(rows: CandidateRow[]) {
  const book = new Map(rows.map((r) => [`${r.election}|${r.contest}|${r.party}`, r.name]));
  return (election: AnyElection, contest: string, party: string) => book.get(`${election}|${contest}|${party}`) ?? "";
}

/** "APC · Ahmed Musa", or just "APC" when no name is on file. */
export const withName = (party: string, name: string) => (name ? `${party} · ${name}` : party);

/** Registered voters per LGA from INEC's register, as the admin entered them. */
export type Register = Record<string, number>;

/** What is wrong with a report's registered and accredited figures, measured against the register. */
export function registerIssue(register: Register, lga: string, registered: number, accredited: number): string {
  const official = register[lga];
  if (!official) return "";
  if (accredited > official) return `Accredited (${accredited.toLocaleString("en-NG")}) is above INEC's register (${official.toLocaleString("en-NG")}).`;
  if (registered !== official) return `Registered (${registered.toLocaleString("en-NG")}) differs from INEC's register (${official.toLocaleString("en-NG")}).`;
  return "";
}

/** Public address of a candidate photo in the candidate-photos bucket. */
export const photoUrl = (base: string, path: string | null | undefined) =>
  path ? `${base}/storage/v1/object/public/candidate-photos/${path.split("/").map(encodeURIComponent).join("/")}` : "";
