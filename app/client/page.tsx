import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { contests, ELECTIONS, SENATE_DISTRICTS, WARDS, type Election } from "@/lib/kogi";
import { summary, tally, type Approved } from "@/lib/tally";
import Shell from "../Shell";
import Refresh from "../Refresh";
import Present from "./Present";
import { aiReady } from "@/lib/ai";
import { refreshBriefing } from "./brief";
import { candidateBook, registerIssue, seatOf, photoUrl, type CandidateRow } from "@/lib/candidates";
import { approvedResults } from "@/lib/results";
import { getSettings } from "@/lib/settings";
import { TOTAL_UNITS, unitsInLga } from "@/lib/units";
import { SUPABASE_URL } from "@/lib/env";
import KogiMap, { type Cell } from "../KogiMap";

const n = (v: number) => v.toLocaleString("en-NG");
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "–");

/**
 * Results report: one screen, read like a BI report. Party colours follow the party (its place in the
 * party list), never its rank, so a party keeps its colour as figures change. Past eight parties, grey.
 */
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; area?: string; msg?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const query = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, query.e ?? "") ? query.e : "president") as Election;
  const area = query.area ?? "";
  const seats = contests(election);
  const lga = Object.hasOwn(WARDS, area) ? area : "";
  const seat = Object.hasOwn(seats, area) ? area : "";

  const db = await userClient();
  const rules = await getSettings(db);
  const [results, partyList, briefing, cands, reg] = await Promise.all([
    approvedResults(db, election, rules.reporting_level),
    db.from("parties").select("code, name").eq("active", true).order("code"),
    db.from("briefings").select("body, written_at").eq("election", election).maybeSingle(),
    db.from("candidates").select("*").eq("election", election),
    db.from("lga_register").select("lga, registered"),
  ]);
  const book = candidateBook(rules.show_candidates ? (cands.data ?? []) as CandidateRow[] : []);
  const photos = new Map(rules.show_candidates && rules.show_candidate_photos
    ? (cands.data ?? []).filter((c) => c.photo_path).map((c) => [`${c.contest}|${c.party}`, photoUrl(SUPABASE_URL, c.photo_path)]) : []);
  const byUnits = rules.reporting_level !== "lga";
  const unitsIn = Object.values(results.units).reduce((a, b) => a + b, 0);
  const register = Object.fromEntries((reg.data ?? []).map((r) => [r.lga as string, r.registered as number]));
  const rows: Approved[] = results.rows;
  const parties = (partyList.data ?? []).map((p) => p.code as string);
  const names = Object.fromEntries((partyList.data ?? []).map((p) => [p.code, p.name || p.code]));
  const color = (p: string) => { const i = parties.indexOf(p); return i >= 0 && i < 8 ? `var(--series-${i + 1})` : "var(--series-other)"; };
  const href = (a: string) => `/client?e=${election}${a ? `&area=${encodeURIComponent(a)}` : ""}`;

  // The area in view, and how it breaks down: districts for President, seats for the National Assembly.
  const lgas = lga ? [lga] : seat ? seats[seat] : Object.keys(WARDS);
  const groups: Record<string, string[]> = election === "president" ? SENATE_DISTRICTS : seats;
  const breakdown = Object.entries(groups)
    .map(([name, list]) => [name, list.filter((l) => lgas.includes(l))] as [string, string[]]).filter(([, l]) => l.length);
  const scopeName = lga ? `${lga} LGA` : seat || (election === "president" ? "Kogi State" : election === "senate" ? "All 3 districts" : "All 9 constituencies");
  const t = tally(rows, lgas, parties);
  const [first, second] = t.ranked;
  const leads = t.lgasIn > 0 && first && first[1] > (second?.[1] ?? 0);
  // Senate and Reps are separate contests per seat: with no seat chosen, count seats led instead of adding votes up.
  const manySeats = election !== "president" && !lga && !seat;
  // One race in view: its candidates' names go beside the parties.
  const race = election === "president" ? "Kogi State" : seat || (lga ? seatOf(election, lga) : "");
  const who = (p: string, inRace = race) => (inRace ? book(election, inRace, p) : "");
  const named = !manySeats && t.ranked.some(([p]) => who(p));
  const seatWord = election === "senate" ? "districts" : "constituencies";
  const seatLeads: Record<string, number> = {};
  if (manySeats) for (const [, list] of breakdown) {
    const [x, y] = tally(rows, list, parties).ranked;
    if (x && x[1] > (y?.[1] ?? 0)) seatLeads[x[0]] = (seatLeads[x[0]] ?? 0) + 1;
  }
  const seatLine = Object.entries(seatLeads).sort((a, b) => b[1] - a[1]);
  const perLga = lgas.map((l) => ({ l, t: tally(rows, [l], parties), row: rows.find((r) => r.lga === l) }));
  const updated = new Date().toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" });
  const ai = await aiReady();

  return (
    <Shell me={me} title="Results report" actions={<span className="row"><span className="mut">Updated {updated} · refreshes every 30 s</span>{rules.reporting_level !== "unit" && <a className="btn" href={`/export/results?e=${election}`} download>Download CSV</a>}{byUnits && <a className="btn" href={`/export/units?e=${election}`} download>Polling units (CSV)</a>}<Present /></span>}>
      <Refresh />
      <div className="report">
        <div className="slicers">
          <nav className="tabs" aria-label="Election">
            {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/client?e=${k}`} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
          </nav>
          <form action="/client">
            <input type="hidden" name="e" value={election} />
            <select name="area" defaultValue={lga || seat} key={`${election}-${area}`} aria-label="Area">
              <option value="">{election === "president" ? "Kogi State" : election === "senate" ? "All districts" : "All constituencies"}</option>
              {election !== "president" && <optgroup label={election === "senate" ? "Districts" : "Constituencies"}>{Object.keys(seats).map((s) => <option key={s}>{s}</option>)}</optgroup>}
              <optgroup label="Local governments">{Object.keys(WARDS).map((l) => <option key={l} value={l}>{l}</option>)}</optgroup>
            </select>
            <button>Apply</button>
          </form>
          <span className="mut">Unofficial · approved {rules.reporting_level === "unit" ? "polling unit results" : rules.reporting_level === "both" ? "LGA totals and polling unit results" : "field reports"} only · only INEC declares results</span>
        </div>

        {results.error || partyList.error ? <p className="bad card">Could not load the results. Reload the page.</p> : (
          <>
            <div className="kpis">
              <div className="kpi"><div className="label">LGAs reported</div><div className="value">{t.lgasIn}/{t.lgasAll}</div>
                <div className="bar" aria-hidden="true"><i style={{ width: `${(t.lgasIn / t.lgasAll) * 100}%` }} /></div></div>
              {manySeats ? (
                <div className="kpi"><div className="label">{seatWord} led</div>
                  <div className="value" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>{seatLine.length ? seatLine.map(([p, k]) => <span key={p} style={{ display: "flex", alignItems: "center" }}><span className="sw" style={{ background: color(p), width: 14, height: 14 }} />{p} {k}</span>) : "–"}</div>
                  <div className="sub">of {breakdown.length} {seatWord}; each is its own contest</div></div>
              ) : (
              <div className="kpi"><div className="label">Leading</div>
                <div className="value" style={{ display: "flex", alignItems: "center" }}>{leads ? <><span className="sw" style={{ background: color(first[0]), width: 14, height: 14 }} />{first[0]}</> : "–"}</div>
                <div className="sub">{leads ? `${who(first[0]) ? `${who(first[0])}, ` : ""}by ${n(first[1] - (second?.[1] ?? 0))} votes` : t.lgasIn ? "level" : "no approved reports yet"}</div></div>
              )}
              {byUnits && (
                <div className="kpi"><div className="label">Polling units in</div><div className="value">{n(unitsIn)}</div>
                  <div className="bar" aria-hidden="true"><i style={{ width: `${(unitsIn / TOTAL_UNITS) * 100}%` }} /></div>
                  <div className="sub">of {n(TOTAL_UNITS)} ({pct(unitsIn, TOTAL_UNITS)})</div></div>
              )}
              <div className="kpi"><div className="label">Valid votes</div><div className="value">{n(t.valid)}</div><div className="sub">in reported LGAs</div></div>
              <div className="kpi"><div className="label">Turnout</div><div className="value">{pct(t.accredited, t.registered)}</div><div className="sub">{n(t.accredited)} of {n(t.registered)} registered</div></div>
              <div className="kpi"><div className="label">Rejected</div><div className="value">{pct(t.rejected, t.accredited)}</div><div className="sub">{n(t.rejected)} ballots</div></div>
            </div>

            <div className="panels">
              <div className="s7">
              <section className="card" aria-labelledby="share">
                <h2 id="share">{manySeats ? "Combined vote share" : "Vote share"} · {ELECTIONS[election]} · {scopeName}</h2>
                <p style={{ margin: "0 0 6px" }}><b>{manySeats ? `Votes added up across all ${breakdown.length} ${seatWord}, for context only. Each of the ${breakdown.length} is won separately: see the breakdown below.` : summary(t)}</b></p>
                {t.ranked.map(([p, v]) => {
                  const share = t.valid ? (v / t.valid) * 100 : 0;
                  return (
                    <div key={p} className={named ? "hbar named" : "hbar"} data-tip={`${who(p) ? `${who(p)}\n` : ""}${names[p] ?? p}\n${n(v)} votes · ${share.toFixed(1)}%`}>
                      <b>{photos.get(`${race}|${p}`) ? <img className="face" src={photos.get(`${race}|${p}`)} alt="" width={22} height={22} /> : <span className="sw" style={{ background: color(p) }} />}{p}{named && <span className="who">{who(p) || "No name on file"}</span>}</b>
                      <div className="track"><div className="fill" style={{ width: `${share}%`, background: color(p) }} /></div>
                      <span className="val">{n(v)} · {share.toFixed(1)}%</span>
                    </div>
                  );
                })}
                <p className="mut">Shares cover only the LGAs reported so far.</p>
              </section>
              {!lga && (
                <section className="card" aria-labelledby="by">
                  <h2 id="by">{election === "president" ? "By senatorial district" : election === "senate" ? "By district (each its own contest)" : "By constituency (each its own contest)"}</h2>
                  {breakdown.map(([g, list]) => {
                    const x = tally(rows, list, parties);
                    const top = x.lgasIn && x.ranked[0][1] > (x.ranked[1]?.[1] ?? 0) && election !== "president" ? who(x.ranked[0][0], g) : "";
                    return (
                      <div key={g} style={{ margin: "10px 0 14px" }}>
                        <div className="row" style={{ marginBottom: 4 }}>
                          <Link href={election === "president" ? href("") : href(g)}><b>{g}</b></Link>
                          <span className="mut">{summary(x)}{top && ` (${top})`} · LGAs {x.lgasIn}/{x.lgasAll}</span>
                        </div>
                        <div className="stack" role="img" aria-label={`${g}: ${x.ranked.map(([p, v]) => `${p} ${n(v)}`).join(", ")}`}>
                          {x.valid > 0 && x.ranked.filter(([, v]) => v > 0).map(([p, v]) => (
                            <i key={p} data-tip={`${p}: ${n(v)} · ${pct(v, x.valid)}`} style={{ width: `${(v / x.valid) * 100}%`, background: color(p) }} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  <div className="legend">{parties.slice(0, 8).map((p) => <span key={p}><span className="sw" style={{ background: color(p) }} />{p}</span>)}{parties.length > 8 && <span><span className="sw" style={{ background: "var(--series-other)" }} />Others</span>}</div>
                </section>
              )}
              <section className="card" aria-labelledby="brief">
                <h2 id="brief">Briefing</h2>
                {briefing.data ? (
                  <>
                    <p style={{ whiteSpace: "pre-wrap", marginTop: 0 }}>{briefing.data.body}</p>
                    <p className="mut">Written by AI at {new Date(briefing.data.written_at).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos" })}. Newer entries are not in it.</p>
                  </>
                ) : <p className="mut">No briefing yet.</p>}
                {query.msg === "failed" && <p className="bad" role="alert">The briefing could not be written. Try again.</p>}
                {me.role !== "client" && ai && (
                  <form action={refreshBriefing}><input type="hidden" name="e" value={election} /><button>Write a new briefing</button></form>
                )}
              </section>
              </div>
              <section className="card s5" aria-labelledby="map">
                <h2 id="map">Who leads where</h2>
                <KogiMap selected={lga} href={href} cells={Object.fromEntries(Object.keys(WARDS).map((l): [string, Cell] => {
                  const x = tally(rows, [l], parties);
                  const [a, b] = x.ranked;
                  if (!x.lgasIn || !a) return [l, { tip: `${l}: not reported` }];
                  const level = a[1] === (b?.[1] ?? 0);
                  const part = results.fromUnits.has(l) && (results.units[l] ?? 0) < unitsInLga(l);
                  const share = x.valid ? Math.round((a[1] / x.valid) * 100) : 0;
                  return [l, {
                    color: level ? "var(--series-other)" : color(a[0]), strength: part ? "part" : "full",
                    line2: level ? "Level" : `${a[0]} ${share}%`,
                    tip: `${l}: ${level ? `level, ${a[0]} and ${b![0]}` : `${a[0]} leads with ${share}% (${n(a[1])} votes)`}${part ? `, ${results.units[l] ?? 0} of ${unitsInLga(l)} polling units in` : ""}`,
                  }];
                }))} />
                <div className="maplegend">
                  <span><i style={{ background: "var(--bg)", borderStyle: "dashed" }} />Not in yet</span>
                  {byUnits && <span><i style={{ background: "color-mix(in srgb, var(--mut) 28%, var(--card))" }} />Some polling units in</span>}
                  <span><i style={{ background: "color-mix(in srgb, var(--mut) 62%, var(--card))" }} />Complete</span>
                  <span>Colour shows the leading party · schematic, not to scale</span>
                </div>
                {breakdown.map(([g, list]) => (
                  <div key={g} style={{ marginBottom: 10 }}>
                    {breakdown.length > 1 && <div className="mut" style={{ margin: "4px 0" }}>{g}</div>}
                    <div className="tilemap">
                      {list.map((l) => {
                        const x = perLga.find((r) => r.l === l)!.t;
                        const [a, b] = x.ranked;
                        const lead = who(a[0], seatOf(election, l));
                        const tip = x.lgasIn ? `${l}: ${a[0]}${lead ? ` (${lead})` : ""} ${n(a[1])}${b ? `, ${b[0]} ${n(b[1])}` : ""}` : `${l}: not reported`;
                        const level = x.lgasIn > 0 && a[1] === (b?.[1] ?? 0);
                        return (
                          <Link key={l} href={href(l)} className="tile" data-tip={tip}
                            style={x.lgasIn && !level ? { borderColor: color(a[0]), boxShadow: `inset 0 -5px 0 ${color(a[0])}` } : undefined}>
                            <b>{l}</b>
                            {results.fromUnits.has(l) && <span className="mut">{results.units[l] ?? 0}/{unitsInLga(l)} units</span>}
                            {level ? <span className="lead">Level: {a[0]} and {b[0]}</span>
                              : x.lgasIn ? <span className="lead"><span className="sw" style={{ background: color(a[0]) }} />{a[0]} +{n(a[1] - (b?.[1] ?? 0))}</span>
                              : <span className="mut">Not in</span>}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>




              <section className="card s12 scroll" aria-labelledby="tbl">
                <h2 id="tbl">Results by local government</h2>
                {(() => {
                  const flagged = perLga.filter(({ l, row }) => row && registerIssue(register, l, row.registered, row.accredited)).length;
                  return flagged ? <p className="bad">{flagged} reported {flagged === 1 ? "LGA does" : "LGAs do"} not match INEC&apos;s register. Hover over &quot;Check&quot; for details.</p> : null;
                })()}
                <table>
                  <thead><tr>
                    <th scope="col">LGA</th><th scope="col">Status</th><th scope="col">Leader</th><th scope="col" className="n">Margin</th><th scope="col" className="n">Turnout</th><th scope="col">Register check</th>
                    {parties.map((p) => <th key={p} scope="col" className="n">{p}</th>)}
                    <th scope="col" className="n">Rejected</th>
                  </tr></thead>
                  <tbody>
                    {perLga.map(({ l, t: x, row }) => {
                      const by = Object.fromEntries(x.ranked);
                      const [a, b] = x.ranked;
                      const level = x.lgasIn > 0 && a[1] === (b?.[1] ?? 0);
                      return (
                        <tr key={l}>
                          <th scope="row"><Link href={href(l)}>{l}</Link></th>
                          <td className={x.lgasIn ? (results.fromUnits.has(l) && (results.units[l] ?? 0) < unitsInLga(l) ? "mut" : "ok") : "mut"}>
                            {!x.lgasIn ? "Waiting" : results.fromUnits.has(l) ? `${results.units[l] ?? 0}/${unitsInLga(l)} units` : "Reported"}
                          </td>
                          <td>{level ? "Level" : x.lgasIn ? <><span className="sw" style={{ background: color(a[0]) }} />{a[0]}</> : "–"}</td>
                          <td className="n">{x.lgasIn ? n(a[1] - (b?.[1] ?? 0)) : "–"}</td>
                          <td className="n">{row ? pct(row.accredited, row.registered) : "–"}</td>
                          {(() => {
                            const issue = row ? registerIssue(register, l, row.registered, row.accredited) : "";
                            return <td className={issue ? "bad" : "mut"} data-tip={issue || undefined}>{!row ? "–" : !register[l] ? "No register" : issue ? "Check" : "OK"}</td>;
                          })()}
                          {parties.map((p) => <td key={p} className="n">{x.lgasIn ? n(by[p] ?? 0) : "–"}</td>)}
                          <td className="n">{row ? n(row.rejected) : "–"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
