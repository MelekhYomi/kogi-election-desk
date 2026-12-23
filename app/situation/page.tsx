import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { contests, ELECTIONS, WARDS, type Election } from "@/lib/kogi";
import { tally } from "@/lib/tally";
import { approvedResults, complete } from "@/lib/results";
import { getSettings } from "@/lib/settings";
import { TOTAL_UNITS, unitCode, unitName, unitsInLga } from "@/lib/units";
import Shell from "../Shell";
import Refresh from "../Refresh";
import KogiMap, { type Cell } from "../KogiMap";
import FullScreen from "./FullScreen";

const n = (v: number) => v.toLocaleString("en-NG");
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "–");
const time = (v: string) => new Date(v).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" });

/** The situation room: one screen for the wall, refreshed every 15 seconds. */
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const q = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, q.e ?? "") ? q.e : "president") as Election;
  const desk = me.role !== "client";
  const db = await userClient();
  const rules = await getSettings(db);
  const [results, partyList, lgaWaiting, unitWaiting, flags, latestLga, latestUnits] = await Promise.all([
    approvedResults(db, election, rules.reporting_level),
    db.from("parties").select("code").eq("active", true).order("code"),
    desk ? db.from("reports").select("id", { count: "exact", head: true }).eq("status", "pending") : null,
    desk && rules.reporting_level !== "lga" ? db.from("unit_reports").select("id", { count: "exact", head: true }).eq("status", "pending") : null,
    desk && rules.reporting_level !== "lga" ? db.from("unit_reports").select("id", { count: "exact", head: true }).eq("status", "pending").in("gps_check", ["far", "outside", "none"]) : null,
    db.from("reports").select("lga, status, reviewed_at, entered_at").eq("election", election).order("entered_at", { ascending: false }).limit(8),
    rules.reporting_level !== "lga"
      ? db.from("unit_reports").select("lga, ward, unit, status, gps_check, entered_at").eq("election", election).order("entered_at", { ascending: false }).limit(8)
      : null,
  ]);
  const parties = (partyList.data ?? []).map((p) => p.code as string);
  const color = (p: string) => { const i = parties.indexOf(p); return i >= 0 && i < 8 ? `var(--series-${i + 1})` : "var(--series-other)"; };
  const lgas = Object.keys(WARDS);
  const t = tally(results.rows, lgas, parties);
  const done = lgas.filter((l) => complete(results, l)).length;
  const unitsIn = Object.values(results.units).reduce((a, b) => a + b, 0);
  const byUnits = rules.reporting_level !== "lga";
  const top = t.ranked.filter(([, v]) => v > 0).slice(0, 6);
  const seats = election === "president" ? [] : Object.entries(contests(election)).map(([name, list]) => {
    const x = tally(results.rows, list, parties);
    return { name, x, done: list.every((l) => complete(results, l)) };
  });

  const cells = Object.fromEntries(lgas.map((l): [string, Cell] => {
    const x = tally(results.rows, [l], parties);
    const [a, b] = x.ranked;
    if (!x.lgasIn || !a) return [l, { tip: `${l}: not in yet` }];
    const level = a[1] === (b?.[1] ?? 0);
    const part = results.fromUnits.has(l) && (results.units[l] ?? 0) < unitsInLga(l);
    return [l, {
      color: level ? "var(--series-other)" : color(a[0]), strength: part ? "part" : "full",
      line2: part ? `${results.units[l] ?? 0}/${unitsInLga(l)}` : level ? "Level" : a[0],
      tip: `${l}: ${level ? "level" : `${a[0]} leads by ${n(a[1] - (b?.[1] ?? 0))}`}`,
    }];
  }));

  const feed = [
    ...(latestLga?.data ?? []).map((r) => ({ at: r.entered_at as string, what: `${r.lga} LGA total`, status: r.status as string, flag: "" })),
    ...(latestUnits?.data ?? []).map((r) => ({
      at: r.entered_at as string, what: `${unitCode(r.lga, r.ward, r.unit)} ${unitName(r.lga, r.ward, r.unit)}`, status: r.status as string,
      flag: ["far", "outside", "none"].includes(r.gps_check) ? "location" : "",
    })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10);

  return (
    <Shell me={me} title="Situation room" actions={<FullScreen />}>
      <Refresh every={15} />
      <nav className="tabs" aria-label="Election">
        {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/situation?e=${k}`} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      {results.error && <p className="bad card">Could not load results. Reload the page.</p>}
      <div className="sit">
        <div className="sit-kpis">
          <div className="kpi"><div className="label">LGAs complete</div><div className="value">{done}<small>/21</small></div>
            <div className="bar" aria-hidden="true"><i style={{ width: `${(done / 21) * 100}%` }} /></div></div>
          {byUnits && <div className="kpi"><div className="label">Polling units in</div><div className="value">{n(unitsIn)}<small>/{n(TOTAL_UNITS)}</small></div>
            <div className="bar" aria-hidden="true"><i style={{ width: `${(unitsIn / TOTAL_UNITS) * 100}%` }} /></div></div>}
          <div className="kpi"><div className="label">Valid votes</div><div className="value">{n(t.valid)}</div></div>
          <div className="kpi"><div className="label">Turnout</div><div className="value">{pct(t.accredited, t.registered)}</div>
            <div className="sub">{n(t.accredited)} accredited</div></div>
          {desk && <div className="kpi"><div className="label">Waiting for approval</div>
            <div className="value">{n((lgaWaiting?.count ?? 0) + (unitWaiting?.count ?? 0))}</div>
            <div className="sub">{(flags?.count ?? 0) > 0 ? <span className="bad">{flags!.count} with a location warning</span> : <Link href="/supervisor">Open approvals</Link>}</div></div>}
        </div>

        <section className="card sit-race" aria-labelledby="race">
          <h2 id="race">{election === "president" ? "Kogi State: presidential" : `${ELECTIONS[election]}: seats`}</h2>
          {election === "president" ? (
            top.length ? top.map(([p, v]) => (
              <div key={p} className="sit-bar">
                <b><span className="sw" style={{ background: color(p) }} />{p}</b>
                <div className="track"><div className="fill" style={{ width: `${t.valid ? (v / t.valid) * 100 : 0}%`, background: color(p) }} /></div>
                <span>{pct(v, t.valid)}<br /><span className="mut">{n(v)}</span></span>
              </div>
            )) : <p className="mut">No approved results yet.</p>
          ) : (
            <table>
              <thead><tr><th scope="col">Seat</th><th scope="col">Leading</th><th scope="col" className="n">Margin</th><th scope="col">State</th></tr></thead>
              <tbody>{seats.map(({ name, x, done: d }) => {
                const [a, b] = x.ranked;
                const led = x.lgasIn > 0 && a && a[1] > (b?.[1] ?? 0);
                return (
                  <tr key={name}>
                    <th scope="row">{name}</th>
                    <td>{led ? <><span className="sw" style={{ background: color(a[0]) }} />{a[0]}</> : x.lgasIn ? "Level" : "–"}</td>
                    <td className="n">{led ? n(a[1] - (b?.[1] ?? 0)) : "–"}</td>
                    <td className={d ? "ok" : "mut"}>{d ? "All in" : `${x.lgasIn}/${x.lgasAll} LGAs`}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </section>

        <section className="card sit-map" aria-labelledby="m">
          <h2 id="m">Who leads where</h2>
          <KogiMap cells={cells} href={(l) => `/client?e=${election}&area=${encodeURIComponent(l)}`} />
          <p className="mut">Faded: polling units still coming in. Dashed: nothing yet. Schematic, not to scale.</p>
        </section>

        <section className="card sit-feed" aria-labelledby="f">
          <h2 id="f">Latest in</h2>
          {!feed.length && <p className="mut">Nothing yet.</p>}
          <ol className="feed sit-list">
            {feed.map((f, i) => (
              <li key={`${f.at}-${i}`}>
                <time className="mut">{time(f.at)}</time>
                <span>{f.what}{f.flag && <span className="bad"> · location warning</span>}</span>
                <span className={f.status === "approved" ? "ok" : f.status === "returned" ? "bad" : "mut"}>
                  {f.status === "approved" ? "Approved" : f.status === "returned" ? "Returned" : "Waiting"}
                </span>
              </li>
            ))}
          </ol>
          <p className="mut">Unofficial. Only INEC declares results. Refreshes every 15 seconds.</p>
        </section>
      </div>
    </Shell>
  );
}
