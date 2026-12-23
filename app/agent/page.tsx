import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ALL_ELECTIONS, ELECTIONS, type Election } from "@/lib/kogi";
import { seatOf } from "@/lib/candidates";
import Shell from "../Shell";
import EntryForm from "./EntryForm";
import { aiReady } from "@/lib/ai";
import { getSettings } from "@/lib/settings";
import Link from "next/link";

type Row = { id: number; election: Election | "assembly"; part?: number; lga: string; status: string; return_reason: string | null; sheet_path: string | null };

export default async function Page() {
  const me = await requireRole("agent", "admin");
  const db = await userClient();
  const [parties, reports, reg, rules] = await Promise.all([
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("reports").select("*")
      .eq("entered_by", me.id).order("id", { ascending: false }).limit(30),
    db.from("lga_register").select("lga, registered"),
    getSettings(db),
  ]);
  const register = Object.fromEntries((reg.data ?? []).map((x) => [x.lga as string, x.registered as number]));
  const codes = (parties.data ?? []).map((p) => p.code as string);
  const rows = (reports.data ?? []) as Row[];

  return (
    <Shell me={me} title="Enter results">
      <div className="split">
      <div>
      {rules.reporting_level === "unit" ? <div className="card">LGA totals are switched off: results come in by polling unit. <Link href="/field">Enter a polling unit result</Link>.</div>
        : codes.length === 0
        ? <div className="card">{parties.error ? "Could not load the party list. Reload the page." : "No parties yet. Ask your admin to add them."}</div>
        : <EntryForm userId={me.id} parties={codes} ai={await aiReady()} register={register} assembly={rules.state_assembly} />}
      </div>
      <div className="card">
        <h2>My recent entries</h2>
        {reports.error && <p className="bad">Could not load your entries.</p>}
        {!reports.error && rows.length === 0 && <p className="mut">Nothing yet.</p>}
        {rows.map((r) => (
          <p key={r.id}>
            <b>{ALL_ELECTIONS[r.election]} · {r.election === "assembly" && r.part ? seatOf("assembly", r.lga, r.part) : r.lga}</b><br />
            <span className={r.status === "returned" ? "bad" : r.status === "approved" ? "ok" : "mut"}>
              {r.status === "returned" ? `Returned: ${r.return_reason}` : r.status === "approved" ? "Approved" : "Waiting for supervisor"}
            </span>
            {!r.sheet_path && <span className="mut"> · no file</span>}
          </p>
        ))}
      </div>
      </div>
    </Shell>
  );
}
