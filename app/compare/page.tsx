import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { compare, type FieldRow, type IrevWard } from "@/lib/compare";
import { ELECTIONS, WARDS, wardLabel, type Election } from "@/lib/kogi";
import Shell from "../Shell";
import Refresh from "../Refresh";
import { approvedResults } from "@/lib/results";
import { getSettings } from "@/lib/settings";

const LABEL = { mismatch: ["Mismatch", "bad"], incomplete: ["IReV incomplete", "mut"], "no-field": ["No approved field report", "mut"], match: ["Match", "ok"] };

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; all?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const { e, all } = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, e ?? "") ? e : "president") as Election;
  const db = await userClient();
  const rules = await getSettings(db);
  const [results, irev, parties, priority] = await Promise.all([
    approvedResults(db, election, rules.reporting_level),
    db.from("irev_wards").select("*").eq("election", election),
    db.from("parties").select("code").order("code"),
    db.from("priority_lgas").select("lga"),
  ]);
  // Only priority LGAs by default, since IReV sheets are entered for those first.
  const chosen = new Set((priority.data ?? []).map((p) => p.lga as string));
  const focus = chosen.size > 0 && all !== "1";
  const every = compare(results.rows as FieldRow[], (irev.data ?? []) as IrevWard[], WARDS, (parties.data ?? []).map((p) => p.code as string));
  const lines = focus ? every.filter((l) => chosen.has(l.lga)) : every;
  const count = (s: string) => lines.filter((l) => l.status === s).length;

  return (
    <Shell me={me} title="Field vs IReV" actions={me.role !== "client" ? <a className="btn" href={`/export/irev?e=${election}`} download>Download IReV sheets (CSV)</a> : undefined}>
      <Refresh />
      <nav className="tabs">
        {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/compare?e=${k}${all === "1" ? "&all=1" : ""}`} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      <p className="mut">Difference = field minus IReV. IReV sheets are typed in by staff, so check the sheet before drawing conclusions.</p>
      {results.error || irev.error || parties.error ? <p className="bad">Could not load the comparison. Reload the page.</p> : (
        <>
          {chosen.size > 0 && (
            <p className="mut">
              {focus ? `Showing the ${chosen.size} priority LGAs. ` : "Showing all 21 LGAs. "}
              <Link href={`/compare?e=${election}${focus ? "&all=1" : ""}`}>{focus ? "Show all LGAs" : "Show priority LGAs only"}</Link>
            </p>
          )}
          <p><b className="bad">{count("mismatch")} mismatched</b> · <span className="ok">{count("match")} matched</span> · {count("incomplete")} waiting for IReV</p>
          {lines.length === 0 && <p className="mut">Nothing to compare yet.</p>}
          <div className="cards">
          {lines.map((l) => (
            <div key={`${l.lga}-${l.ward}`} className="card">
              <b>{l.lga} · {wardLabel(l.lga, l.ward)}</b>
              <div className={LABEL[l.status][1]}>{LABEL[l.status][0]}</div>
              <div className="mut">IReV: {l.progress}</div>
              {Object.entries(l.diff).map(([p, d]) => <div key={p}>{p}: {d > 0 ? "+" : ""}{d.toLocaleString("en-NG")}</div>)}
            </div>
          ))}
          </div>
        </>
      )}
    </Shell>
  );
}
