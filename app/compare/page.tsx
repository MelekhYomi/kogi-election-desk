import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { compare, type FieldRow, type IrevWard } from "@/lib/compare";
import { ELECTIONS, WARDS, wardLabel, type Election } from "@/lib/kogi";
import Shell from "../Shell";
import Refresh from "../Refresh";

const LABEL = { mismatch: ["Mismatch", "bad"], incomplete: ["IReV incomplete", "mut"], "no-field": ["No approved field report", "mut"], match: ["Match", "ok"] };

export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const { e } = await searchParams;
  const election = (Object.hasOwn(ELECTIONS, e ?? "") ? e : "president") as Election;
  const db = await userClient();
  const [field, irev, parties] = await Promise.all([
    db.from("reports").select("lga, ward, votes").eq("election", election).eq("status", "approved"),
    db.from("irev_wards").select("*").eq("election", election),
    db.from("parties").select("code").order("code"),
  ]);
  const lines = compare((field.data ?? []) as FieldRow[], (irev.data ?? []) as IrevWard[], WARDS, (parties.data ?? []).map((p) => p.code as string));
  const count = (s: string) => lines.filter((l) => l.status === s).length;

  return (
    <Shell me={me} title="Field vs IReV">
      <Refresh />
      <nav className="tabs">
        {Object.entries(ELECTIONS).map(([k, v]) => <Link key={k} href={`/compare?e=${k}`} aria-current={k === election ? "page" : undefined}>{v}</Link>)}
      </nav>
      <p className="mut">Difference = field minus IReV. IReV sheets are typed in by staff, so check the sheet before drawing conclusions.</p>
      {field.error || irev.error || parties.error ? <p className="bad">Could not load the comparison. Reload the page.</p> : (
        <>
          <p><b className="bad">{count("mismatch")} mismatched</b> · <span className="ok">{count("match")} matched</span> · {count("incomplete")} waiting for IReV</p>
          {lines.length === 0 && <p className="mut">Nothing to compare yet.</p>}
          {lines.map((l) => (
            <div key={`${l.lga}-${l.ward}`} className="card">
              <b>{l.lga} · {wardLabel(l.ward)}</b>
              <div className={LABEL[l.status][1]}>{LABEL[l.status][0]}</div>
              <div className="mut">IReV: {l.progress}</div>
              {Object.entries(l.diff).map(([p, d]) => <div key={p}>{p}: {d > 0 ? "+" : ""}{d.toLocaleString("en-NG")}</div>)}
            </div>
          ))}
        </>
      )}
    </Shell>
  );
}
