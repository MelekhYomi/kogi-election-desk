import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { contests, ELECTIONS, WARDS, wardLabel, type Election } from "@/lib/kogi";
import { summary, tally, type Approved } from "@/lib/tally";
import Shell from "../Shell";
import Refresh from "../Refresh";
import { aiReady } from "@/lib/ai";
import { refreshBriefing } from "./brief";

const n = (v: number) => v.toLocaleString("en-NG");

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; area?: string; msg?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const query = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, query.e ?? "") ? query.e : "president") as Election;
  const area = query.area ?? "";
  const seats = contests(election);
  const lga = Object.hasOwn(WARDS, area) ? area : "";
  const seat = Object.hasOwn(seats, area) ? area : "";

  const db = await userClient();
  // At most one row per ward per election, so this stays under the API's row limit.
  const [reports, partyList, briefing] = await Promise.all([
    db.from("reports").select("lga, ward, registered, accredited, rejected, votes").eq("election", election).eq("status", "approved"),
    db.from("parties").select("code").eq("active", true),
    db.from("briefings").select("body, written_at").eq("election", election).maybeSingle(),
  ]);
  const rows = (reports.data ?? []) as Approved[];
  const parties = (partyList.data ?? []).map((p) => p.code as string);
  const href = (a: string) => `/client?e=${election}${a ? `&area=${encodeURIComponent(a)}` : ""}`;

  // Each seat is its own contest, so Senate and Reps votes are never added across the state.
  const shown: [string, string[]][] = lga ? [[lga, [lga]]] : seat ? [[seat, seats[seat]]] : Object.entries(seats);
  const lgas = shown.flatMap(([, l]) => l);

  return (
    <Shell me={me} title="Dashboard">
      <Refresh />
      <p className="mut">Unofficial. Approved field reports only. Only INEC declares results.</p>
      <nav className="tabs">
        {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/client?e=${k}`} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      <form className="row" action="/client">
        <input type="hidden" name="e" value={election} />
        <select name="area" defaultValue={lga || seat} key={`${election}-${area}`} aria-label="Area">
          <option value="">{election === "president" ? "Kogi State" : election === "senate" ? "All districts" : "All constituencies"}</option>
          {election !== "president" && Object.keys(seats).map((s) => <option key={s}>{s}</option>)}
          {Object.keys(WARDS).map((l) => <option key={l} value={l}>LGA: {l}</option>)}
        </select>
        <button>Show</button>
      </form>

      {!area && (
        <div className="card">
          <h2>AI briefing</h2>
          {briefing.data ? (
            <>
              <p style={{ whiteSpace: "pre-wrap" }}>{briefing.data.body}</p>
              <p className="mut">Written by AI at {new Date(briefing.data.written_at).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos" })}. Newer entries are not in it. Check figures against the totals below.</p>
            </>
          ) : <p className="mut">No briefing yet.</p>}
          {query.msg === "failed" && <p className="bad" role="alert">The briefing could not be written. Try again.</p>}
          {me.role !== "client" && aiReady && (
            <form action={refreshBriefing}><input type="hidden" name="e" value={election} /><button>Write a new briefing</button></form>
          )}
        </div>
      )}

      {reports.error || partyList.error ? <p className="bad">Could not load the results. Reload the page.</p> : (
        <>
          {shown.map(([name, list]) => {
            const t = tally(rows, list, WARDS, parties);
            return (
              <section key={name} className="card">
                <h2>{ELECTIONS[election]} · {name}</h2>
                {lga && election !== "president" && <p className="mut">This LGA&apos;s share of the seat only.</p>}
                <p><b>{summary(t)}</b></p>
                <div className="grid">
                  <div className="card">Wards in<b>{t.wardsIn}/{t.wardsAll}</b></div>
                  <div className="card">Valid votes<b>{n(t.valid)}</b></div>
                  <div className="card">Accredited<b>{n(t.accredited)}</b></div>
                  <div className="card">Rejected<b>{n(t.rejected)}</b></div>
                </div>
                <p />
                {t.ranked.map(([p, v]) => {
                  const share = t.valid ? (v / t.valid) * 100 : 0;
                  return (
                    <div key={p}>
                      <div className="row"><b>{p}</b><span>{n(v)} · {share.toFixed(1)}%</span></div>
                      <div className="bar"><i style={{ width: `${share}%` }} /></div>
                    </div>
                  );
                })}
                <p className="mut">Totals and shares cover only the areas reported so far.</p>
              </section>
            );
          })}

          <div className="card scroll">
            <h2>{lga ? "By ward" : "By local government"}</h2>
            <table>
              <thead><tr><th>{lga ? "Ward" : "LGA"}</th>{!lga && <th>Wards in</th>}{parties.sort().map((p) => <th key={p}>{p}</th>)}</tr></thead>
              <tbody>
                {lga
                  ? rows.filter((r) => r.lga === lga).sort((a, b) => a.ward - b.ward).map((r) => (
                      <tr key={r.ward}><td>{wardLabel(r.ward)}</td>{parties.map((p) => <td key={p}>{n(r.votes[p] ?? 0)}</td>)}</tr>
                    ))
                  : lgas.map((l) => {
                      const t = tally(rows, [l], WARDS, parties);
                      const by = Object.fromEntries(t.ranked);
                      return (
                        <tr key={l}>
                          <td><Link href={href(l)}>{l}</Link></td><td>{t.wardsIn}/{t.wardsAll}</td>
                          {parties.map((p) => <td key={p}>{n(by[p])}</td>)}
                        </tr>
                      );
                    })}
              </tbody>
            </table>
            {lga && !rows.some((r) => r.lga === lga) && <p className="mut">Nothing approved for this LGA yet.</p>}
          </div>
        </>
      )}
    </Shell>
  );
}
