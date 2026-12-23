import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { contests, ELECTIONS, OTHER_STATES, WARDS, type Election } from "@/lib/kogi";
import { tally, type Approved } from "@/lib/tally";
import { approvedResults, complete } from "@/lib/results";
import { getSettings } from "@/lib/settings";
import { saveSeats } from "./actions";
import Shell from "../Shell";
import Refresh from "../Refresh";

type Votes = Record<string, number>;
const n = (v: number) => v.toLocaleString("en-NG");
const addUp = (list: Votes[], into: Votes) => {
  for (const votes of list) for (const [p, v] of Object.entries(votes)) into[p] = (into[p] ?? 0) + v;
  return into;
};

const SEATS: Record<"senate" | "reps", number> = { senate: 109, reps: 360 };

function ElectionTabs({ here }: { here: Election }) {
  return (
    <nav className="tabs">
      {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/national?e=${k}`} aria-current={k === here ? "page" : undefined}>{v}</Link>)}
    </nav>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ kogi?: string; e?: string; msg?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const q = await searchParams;
  if (q.e === "senate" || q.e === "reps") return <Seats me={me} election={q.e} msg={q.msg} />;
  const useIrev = q.kogi === "irev";
  const db = await userClient();
  const rules = await getSettings(db);
  const [kogi, states, parties] = await Promise.all([
    useIrev
      ? db.from("irev_wards").select("lga, ward, ward_units, sheets, votes").eq("election", "president")
      : approvedResults(db, "president", rules.reporting_level).then((r) => ({ data: r.rows, error: r.error })),
    db.from("state_totals").select("state, votes, source").order("state"),
    db.from("parties").select("code").eq("active", true),
  ]);
  const kogiRows = (kogi.data ?? []) as { lga: string; ward: number; ward_units?: number; sheets?: number; votes: Votes }[];
  const stateRows = (states.data ?? []) as { state: string; votes: Votes; source: string }[];
  const all = useIrev ? Object.values(WARDS).reduce((a, b) => a + b, 0) : Object.keys(WARDS).length;
  const done = useIrev
    ? kogiRows.filter((r) => r.sheets === r.ward_units).length
    : kogiRows.length;

  const total = addUp([...kogiRows, ...stateRows].map((r) => r.votes), Object.fromEntries((parties.data ?? []).map((p) => [p.code, 0])));
  const ranked = Object.entries(total).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const valid = ranked.reduce((s, [, v]) => s + v, 0);

  return (
    <Shell me={me} title="National picture">
      <Refresh />
      <ElectionTabs here="president" />
      <p className="mut">Unofficial and only as complete as what has been entered. Only INEC declares results.</p>
      <h2>Presidential: national vote total</h2>
      <nav className="tabs">
        <Link href="/national" aria-current={useIrev ? undefined : "page"}>Kogi from field reports</Link>
        <Link href="/national?kogi=irev" aria-current={useIrev ? "page" : undefined}>Kogi from IReV</Link>
      </nav>
      {kogi.error || states.error || parties.error ? <p className="bad">Could not load the total. Reload the page.</p> : (
        <>
          <div className="grid" style={{ marginTop: 12 }}>
            <div className="card">Other states in<b>{stateRows.length}/{OTHER_STATES.length}</b></div>
            <div className="card">{useIrev ? "Kogi wards complete" : "Kogi LGAs in"}<b>{done}/{all}</b></div>
          </div>
          <div className="halves">
          <div className="card">
            <h2>{n(valid)} valid votes entered</h2>
            {ranked.map(([p, v]) => {
              const share = valid ? (v / valid) * 100 : 0;
              return (
                <div key={p}>
                  <div className="row"><b>{p}</b><span>{n(v)} · {share.toFixed(1)}%</span></div>
                  <div className="bar"><i style={{ width: `${share}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="card">
            <h2>States entered</h2>
            {stateRows.length === 0 && <p className="mut">None yet.</p>}
            {stateRows.map((s) => (
              <p key={s.state}>
                <b>{s.state}</b>: {Object.entries(s.votes).sort((a, b) => b[1] - a[1]).map(([p, v]) => `${p} ${n(v)}`).join(", ")}<br />
                <span className="mut">Source: {s.source}</span>
              </p>
            ))}
            <p className="mut">Not yet in: {OTHER_STATES.filter((s) => !stateRows.some((r) => r.state === s)).join(", ") || "none"}.</p>
          </div>
          </div>
        </>
      )}
    </Shell>
  );
}

const MESSAGES: Record<string, [string, boolean]> = {
  saved: ["Seat count saved.", true],
  bad: ["Enter whole numbers of seats and a source.", false],
  toomany: ["That is more seats than the chamber has.", false],
  failed: ["Could not save. Try again.", false],
};

/** Senate or House of Reps: Kogi's own seats from field reports, plus seats declared nationwide. */
async function Seats({ me, election, msg }: { me: Awaited<ReturnType<typeof requireRole>>; election: "senate" | "reps"; msg?: string }) {
  const db = await userClient();
  const rules = await getSettings(db);
  const [results, partyList, declared] = await Promise.all([
    approvedResults(db, election, rules.reporting_level),
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("seat_totals").select("seats, source, entered_at").eq("election", election).maybeSingle(),
  ]);
  const parties = (partyList.data ?? []).map((p) => p.code as string);
  const rows: Approved[] = results.rows;
  const seats = Object.entries(contests(election)).map(([name, lgas]) => ({ name, t: tally(rows, lgas, parties), done: lgas.every((l) => complete(results, l)) }));
  // A seat counts as led only when every LGA in it has reported; otherwise it is still open.
  const leading: Votes = {};
  for (const { t, done } of seats) {
    const [first, second] = t.ranked;
    if (done && first && first[1] > (second?.[1] ?? 0)) leading[first[0]] = (leading[first[0]] ?? 0) + 1;
  }
  const national = (declared.data?.seats ?? {}) as Votes;
  const declaredCount = Object.values(national).reduce((a, b) => a + b, 0);
  const note = msg ? MESSAGES[msg] : undefined;
  const chamber = election === "senate" ? "Senate" : "House of Reps";

  return (
    <Shell me={me} title="National picture">
      <Refresh />
      <ElectionTabs here={election} />
      <p className="mut">Unofficial. Kogi seats come from approved field reports; seats elsewhere are entered from INEC declarations.</p>
      {note && <p role="status" className={note[1] ? "ok" : "bad"}>{note[0]}</p>}
      {results.error || partyList.error ? <p className="bad">Could not load the figures. Reload the page.</p> : (
        <>
          <div className="grid" style={{ marginTop: 12 }}>
            <div className="card">Kogi seats fully reported<b>{seats.filter((x) => x.t.lgasIn === x.t.lgasAll).length}/{seats.length}</b></div>
            <div className="card">Seats declared nationwide<b>{declaredCount}/{SEATS[election]}</b></div>
          </div>
          <div className="halves">
          <div className="card">
            <h2>Kogi&apos;s {seats.length} {chamber} seats</h2>
            {seats.map(({ name, t }) => {
              const [first, second] = t.ranked;
              const done = t.lgasIn === t.lgasAll;
              return (
                <p key={name}>
                  <b>{name}</b>: {t.lgasIn === 0 ? <span className="mut">no approved reports yet</span>
                    : first[1] === (second?.[1] ?? -1) ? <>{first[0]} and {second![0]} level</>
                    : <>{first[0]} {done ? "won on field reports" : "leading"} by {n(first[1] - (second?.[1] ?? 0))}</>}
                  <br /><span className="mut">LGAs in: {t.lgasIn}/{t.lgasAll}</span>
                </p>
              );
            })}
            <p className="mut">Fully reported seats by party: {Object.entries(leading).map(([p, c]) => `${p} ${c}`).join(", ") || "none yet"}.</p>
          </div>
          <div className="card">
            <h2>Seats won nationwide ({chamber}, {SEATS[election]} seats)</h2>
            {declaredCount === 0 ? <p className="mut">Nothing entered yet.</p> : Object.entries(national).filter(([, c]) => c > 0)
              .sort((a, b) => b[1] - a[1]).map(([p, c]) => (
                <div key={p}>
                  <div className="row"><b>{p}</b><span>{c} seats</span></div>
                  <div className="bar"><i style={{ width: `${(c / SEATS[election]) * 100}%` }} /></div>
                </div>
              ))}
            {declared.data && <p className="mut">Source: {declared.data.source}</p>}
          </div>
          </div>
          {me.role !== "client" && (
            <form action={saveSeats} className="card">
              <h2>Update seats won nationwide</h2>
              <input type="hidden" name="election" value={election} />
              <p className="mut">Enter the running count as INEC declares seats, including Kogi&apos;s once declared.</p>
              <div className="grid">
                {parties.map((p) => (
                  <label key={p}>{p}<input name={`s-${p}`} type="number" inputMode="numeric" min={0} max={SEATS[election]} step={1} defaultValue={national[p] ?? 0} /></label>
                ))}
              </div>
              <label>Source<input name="source" required maxLength={200} defaultValue={declared.data?.source ?? ""} placeholder="e.g. INEC declarations as of 6pm, 17 January" /></label>
              <button className="pri">Save seat count</button>
            </form>
          )}
        </>
      )}
    </Shell>
  );
}
