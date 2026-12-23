import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { contests, ELECTIONS, type Election } from "@/lib/kogi";
import Shell from "../../Shell";
import AdminTabs from "../AdminTabs";
import { importCandidates, saveCandidates } from "../actions";

const MESSAGES: Record<string, [string, boolean]> = {
  saved: ["Candidates saved.", true],
  imported: ["List imported. Names were added or updated; nothing was removed.", true],
  badimport: ["Put one candidate per line: a party code from the party list, a comma, then the name (up to 50 lines).", false],
  invalid: ["Choose an election and a race.", false],
  failed: ["That did not work. Run 009_candidates_register.sql if you have not, then try again.", false],
};

/** Candidate names per race. Results show "APC · name" wherever one race is in view. */
export default async function Candidates({ searchParams }: { searchParams: Promise<{ e?: string; c?: string; msg?: string }> }) {
  const me = await requireRole("admin");
  const query = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, query.e ?? "") ? query.e : "president") as Election;
  const races = Object.keys(contests(election));
  const contest = races.includes(query.c ?? "") ? query.c! : races[0];
  const db = await userClient();
  const [parties, all] = await Promise.all([
    db.from("parties").select("code, name").eq("active", true).order("code"),
    db.from("candidates").select("contest, party, name").eq("election", election),
  ]);
  const here = new Map((all.data ?? []).filter((r) => r.contest === contest).map((r) => [r.party, r.name]));
  const done = (c: string) => (all.data ?? []).filter((r) => r.contest === c).length;
  const shown = parties.data?.length ?? 0;
  const href = (e: string, c?: string) => `/admin/candidates?e=${e}${c ? `&c=${encodeURIComponent(c)}` : ""}`;

  return (
    <Shell me={me} title="Candidates">
      <AdminTabs msg={query.msg} messages={MESSAGES} />
      <div className="card mut">
        Each Senate district and House of Reps constituency is its own race with its own candidates. Names appear beside
        party colours on the results report and in briefings. Votes are still entered by party.
      </div>
      {(parties.error || all.error) && <p className="bad">Could not load candidates. Run 009_candidates_register.sql if you have not.</p>}
      <nav className="tabs" aria-label="Election">
        {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={href(k)} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      <div className="split">
        <div>
          <form action={saveCandidates} className="card" style={{ margin: 0 }}>
            <h2>{ELECTIONS[election]} · {contest}</h2>
            <input type="hidden" name="e" value={election} />
            <input type="hidden" name="c" value={contest} />
            <p className="mut">One name per party on the ballot. Leave a box blank if that party has no candidate here.</p>
            <div className="fields">
              {parties.data?.map((p) => (
                <label key={p.code}>{p.code} <span className="mut">{p.name}</span>
                  <input name={`n-${p.code}`} defaultValue={here.get(p.code) ?? ""} maxLength={80} placeholder="Candidate name" />
                </label>
              ))}
            </div>
            <button className="pri">Save candidates</button>
          </form>
          <form action={importCandidates} className="card">
            <h2>Paste a list for this race</h2>
            <p className="mut">One per line: party code, a comma, then the name. You can paste from a spreadsheet.</p>
            <input type="hidden" name="e" value={election} />
            <input type="hidden" name="c" value={contest} />
            <textarea name="list" rows={4} required aria-label="Candidate list" placeholder={"APC, Ahmed Musa\nPDP, Grace Adejo"} />
            <p><button className="pri">Import</button></p>
          </form>
        </div>
        <div className="card" style={{ margin: 0 }}>
          <h2>Races</h2>
          <table>
            <thead><tr><th scope="col">Race</th><th scope="col" className="n">Names entered</th></tr></thead>
            <tbody>
              {races.map((c) => (
                <tr key={c}>
                  <th scope="row">{c === contest ? <b>{c}</b> : <Link href={href(election, c)}>{c}</Link>}</th>
                  <td className={`n ${done(c) >= shown && shown ? "ok" : "mut"}`}>{done(c)} of {shown}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Shell>
  );
}
