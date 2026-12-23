import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ALL_ELECTIONS, electionsOn, races as racesOf, type AnyElection } from "@/lib/kogi";
import Shell from "../../Shell";
import AdminTabs from "../AdminTabs";
import { importCandidates, saveCandidatePhoto, saveCandidates } from "../actions";
import { photoUrl } from "@/lib/candidates";
import { getSettings } from "@/lib/settings";
import { SUPABASE_URL } from "@/lib/env";

const MESSAGES: Record<string, [string, boolean]> = {
  saved: ["Candidates saved.", true],
  imported: ["List imported. Names were added or updated; nothing was removed.", true],
  badimport: ["Put one candidate per line: a party code from the party list, a comma, then the name (up to 50 lines).", false],
  invalid: ["Choose an election and a race.", false],
  photo: ["Photo saved.", true],
  photoremoved: ["Photo removed.", true],
  badphoto: ["Choose a JPEG, PNG or WebP photo up to 2 MB.", false],
  noname: ["Save the candidate's name first, then add the photo.", false],
  failed: ["That did not work. Run 009_candidates_register.sql if you have not, then try again.", false],
};

/** Candidate names per race. Results show "APC · name" wherever one race is in view. */
export default async function Candidates({ searchParams }: { searchParams: Promise<{ e?: string; c?: string; msg?: string }> }) {
  const me = await requireRole("admin");
  const query = await searchParams;
  const election = (Object.hasOwn(ALL_ELECTIONS, query.e ?? "") ? query.e : "president") as AnyElection;
  const races = racesOf(election);
  const contest = races.includes(query.c ?? "") ? query.c! : races[0];
  const db = await userClient();
  const [parties, all, rules] = await Promise.all([
    db.from("parties").select("code, name").eq("active", true).order("code"),
    db.from("candidates").select("*").eq("election", election),
    getSettings(db),
  ]);
  const photos = new Map((all.data ?? []).filter((r) => r.contest === contest).map((r) => [r.party, photoUrl(SUPABASE_URL, r.photo_path)]));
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
        {!rules.show_candidates && <> <b>Names are switched off</b> under Settings, Reporting rules, so nobody else sees them yet.</>}
        {rules.show_candidates && !rules.show_candidate_photos && <> Photos are switched off under Settings, Reporting rules.</>}
      </div>
      {(parties.error || all.error) && <p className="bad">Could not load candidates. Run 009_candidates_register.sql if you have not.</p>}
      <nav className="tabs" aria-label="Election">
        {electionsOn(rules.state_assembly || election === "assembly").map(([k, v]) => <Link key={k} href={href(k)} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      <div className="split">
        <div>
          <form action={saveCandidates} className="card" style={{ margin: 0 }}>
            <h2>{ALL_ELECTIONS[election]} · {contest}</h2>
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
          <div className="card">
            <h2>Photos for this race</h2>
            <p className="mut">A clear head-and-shoulders photo, JPEG, PNG or WebP, up to 2 MB. Save the name first.</p>
            {parties.data?.filter((p) => here.has(p.code)).map((p) => (
              <form key={p.code} action={saveCandidatePhoto} className="row photo-row">
                <input type="hidden" name="e" value={election} />
                <input type="hidden" name="c" value={contest} />
                <input type="hidden" name="party" value={p.code} />
                {photos.get(p.code) ? <img className="face" src={photos.get(p.code)} alt={`${here.get(p.code)}`} width={44} height={44} /> : <span className="face blank" aria-hidden="true" />}
                <span><b>{p.code}</b> {here.get(p.code)}</span>
                <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" aria-label={`Photo of ${here.get(p.code)}`} />
                <button>Upload</button>
                {photos.get(p.code) && <button name="remove" value="yes">Remove</button>}
              </form>
            ))}
            {!here.size && <p className="mut">No names saved for this race yet.</p>}
          </div>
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
