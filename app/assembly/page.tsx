import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { SPLIT_LGAS, WARDS } from "@/lib/kogi";
import { getSettings } from "@/lib/settings";
import { candidateBook, type CandidateRow } from "@/lib/candidates";
import { rank, seatComplete, seatResults } from "@/lib/assembly";
import Shell from "../Shell";
import Refresh from "../Refresh";
import KogiMap, { type Cell } from "../KogiMap";

const n = (v: number) => v.toLocaleString("en-NG");
const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : "–");

/** State House of Assembly: the 25 seats, who leads each, and how complete each count is. */
export default async function Page() {
  const me = await requireRole("client", "supervisor", "admin");
  const db = await userClient();
  const rules = await getSettings(db);
  if (!rules.state_assembly) {
    return (
      <Shell me={me} title="State House of Assembly">
        <div className="card">
          State House of Assembly results are switched off.
          {me.role === "admin" ? <> Switch them on under <Link href="/admin/settings">Settings, Reporting rules</Link>.</> : " Ask your admin."}
        </div>
      </Shell>
    );
  }
  const [res, partyList, cands] = await Promise.all([
    seatResults(db, rules.reporting_level),
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("candidates").select("election, contest, party, name").eq("election", "assembly"),
  ]);
  const parties = (partyList.data ?? []).map((p) => p.code as string);
  const color = (p: string) => { const i = parties.indexOf(p); return i >= 0 && i < 8 ? `var(--series-${i + 1})` : "var(--series-other)"; };
  const book = candidateBook(rules.show_candidates ? (cands.data ?? []) as CandidateRow[] : []);
  const byUnits = rules.reporting_level !== "lga";

  const rows = res.seats.map((s) => {
    const [a, b] = rank(s.figures);
    const valid = Object.values(s.figures?.votes ?? {}).reduce((x, y) => x + y, 0);
    const led = Boolean(s.figures && a && a[1] > (b?.[1] ?? 0));
    return { s, a, b, valid, led, done: seatComplete(s) };
  });
  const leads: Record<string, number> = {}, won: Record<string, number> = {};
  for (const r of rows) if (r.led) {
    leads[r.a[0]] = (leads[r.a[0]] ?? 0) + 1;
    if (r.done) won[r.a[0]] = (won[r.a[0]] ?? 0) + 1;
  }
  const done = rows.filter((r) => r.done).length;
  const unitsIn = res.seats.reduce((a, s) => a + s.units, 0);

  const cells = Object.fromEntries(Object.keys(WARDS).map((lga): [string, Cell] => {
    const mine = rows.filter((r) => r.s.lga === lga);
    const leaders = [...new Set(mine.filter((r) => r.led).map((r) => r.a[0]))];
    const tip = mine.map((r) => `${r.s.name}: ${r.led ? `${r.a[0]} leads by ${n(r.a[1] - (r.b?.[1] ?? 0))}` : r.s.figures ? "level" : "not in yet"}`).join("; ");
    if (!mine.some((r) => r.s.figures)) return [lga, { tip }];
    const part = mine.some((r) => !r.done);
    if (leaders.length === 1 && mine.every((r) => r.led)) return [lga, { color: color(leaders[0]), strength: part ? "part" : "full", line2: SPLIT_LGAS[lga] ? `${leaders[0]} ×2` : leaders[0], tip }];
    return [lga, { color: "var(--series-other)", strength: part ? "part" : "full", line2: SPLIT_LGAS[lga] ? "Split" : "Level", tip }];
  }));

  return (
    <Shell me={me} title="State House of Assembly" actions={<a className="btn" href="/export/results?e=assembly" download>Download CSV</a>}>
      <Refresh />
      <p className="mut">25 seats: one per LGA, two each in Ankpa, Dekina, Lokoja and Okene. Unofficial; only INEC declares results.</p>
      {res.error && <p className="bad card">Could not load results. Run 013 and 014 in Supabase if you have not.</p>}
      {res.splitUnmapped.length > 0 && (
        <p className="alert card">
          Wards not yet assigned to a seat in {res.splitUnmapped.join(", ")}. Polling unit results there cannot be counted to a seat
          until {me.role === "admin" ? <Link href="/admin/settings#seats">the admin assigns them</Link> : "the admin assigns them"}.
          {res.unassigned > 0 && <> {n(res.unassigned)} approved polling {res.unassigned === 1 ? "unit is" : "units are"} waiting for this.</>}
        </p>
      )}
      <div className="kpis">
        <div className="kpi"><div className="label">Seats complete</div><div className="value">{done} / 25</div>
          <div className="bar" aria-hidden="true"><i style={{ width: `${(done / 25) * 100}%` }} /></div></div>
        <div className="kpi"><div className="label">Seats led</div>
          <div className="value" style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            {Object.keys(leads).length ? Object.entries(leads).sort((a, b) => b[1] - a[1]).map(([p, k]) => (
              <span key={p} style={{ display: "flex", alignItems: "center" }}><span className="sw" style={{ background: color(p), width: 14, height: 14 }} />{p} {k}</span>
            )) : "–"}
          </div>
          <div className="sub">{Object.keys(won).length ? `Complete: ${Object.entries(won).map(([p, k]) => `${p} ${k}`).join(", ")}` : "No seat complete yet"}</div></div>
        {byUnits && <div className="kpi"><div className="label">Polling units in</div><div className="value">{n(unitsIn)}</div></div>}
      </div>

      <div className="halves">
        <section className="card" aria-labelledby="m">
          <h2 id="m">Who leads where</h2>
          <KogiMap cells={cells} title="Map of assembly seat leaders by LGA" />
          <p className="mut">Split LGAs show one party when it leads both seats, otherwise &quot;Split&quot;. Faded: still counting. Schematic, not to scale.</p>
        </section>
        <section className="card scroll" aria-labelledby="t">
          <h2 id="t">Seats</h2>
          <table>
            <thead><tr><th scope="col">Seat</th><th scope="col">Leading</th><th scope="col" className="n">Margin</th><th scope="col" className="n">Turnout</th><th scope="col">Count</th></tr></thead>
            {["Kogi Central", "Kogi East", "Kogi West"].map((d) => (
              <tbody key={d}>
                <tr><th colSpan={5} className="mut">{d}</th></tr>
                {rows.filter((r) => r.s.district === d).map(({ s, a, b, led, done: ok }) => {
                  const name = led ? book("assembly", s.name, a[0]) : "";
                  return (
                    <tr key={s.name}>
                      <th scope="row">{s.name}</th>
                      <td>{led ? <><span className="sw" style={{ background: color(a[0]) }} />{a[0]}{name && <span className="mut"> · {name}</span>}</> : s.figures ? "Level" : "–"}</td>
                      <td className="n">{led ? n(a[1] - (b?.[1] ?? 0)) : "–"}</td>
                      <td className="n">{s.figures ? pct(s.figures.accredited, s.figures.registered) : "–"}</td>
                      <td className={ok ? "ok" : "mut"}>
                        {!s.figures ? "Not in" : !s.fromUnits ? "Seat total" : s.unitsAll ? `${n(s.units)}/${n(s.unitsAll)} units` : `${n(s.units)} units`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            ))}
          </table>
        </section>
      </div>
    </Shell>
  );
}
