import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ELECTIONS, type Election } from "@/lib/kogi";
import Shell from "../Shell";
import EntryForm from "./EntryForm";
import { aiReady } from "@/lib/ai";

type Row = { id: number; election: Election; lga: string; status: string; return_reason: string | null; sheet_path: string | null };

export default async function Page() {
  const me = await requireRole("agent", "admin");
  const db = await userClient();
  const [parties, reports, reg] = await Promise.all([
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("reports").select("id, election, lga, status, return_reason, sheet_path")
      .eq("entered_by", me.id).order("id", { ascending: false }).limit(30),
    db.from("lga_register").select("lga, registered"),
  ]);
  const register = Object.fromEntries((reg.data ?? []).map((x) => [x.lga as string, x.registered as number]));
  const codes = (parties.data ?? []).map((p) => p.code as string);
  const rows = (reports.data ?? []) as Row[];

  return (
    <Shell me={me} title="Enter results">
      <div className="split">
      <div>
      {codes.length === 0
        ? <div className="card">{parties.error ? "Could not load the party list. Reload the page." : "No parties yet. Ask your admin to add them."}</div>
        : <EntryForm userId={me.id} parties={codes} ai={await aiReady()} register={register} />}
      </div>
      <div className="card">
        <h2>My recent entries</h2>
        {reports.error && <p className="bad">Could not load your entries.</p>}
        {!reports.error && rows.length === 0 && <p className="mut">Nothing yet.</p>}
        {rows.map((r) => (
          <p key={r.id}>
            <b>{ELECTIONS[r.election]} · {r.lga}</b><br />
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
