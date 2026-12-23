import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ELECTIONS, WARDS, type Election, ALL_ELECTIONS, type AnyElection } from "@/lib/kogi";
import Shell from "../Shell";
import Refresh from "../Refresh";
import { review } from "./actions";
import { checkPhoto } from "./check";
import { aiReady } from "@/lib/ai";
import { registerIssue, seatOf } from "@/lib/candidates";
import { getSettings } from "@/lib/settings";
import Link from "next/link";
import UnitQueue from "./UnitQueue";

const MESSAGES: Record<string, string> = {
  approved: "Approved.",
  returned: "Returned to the agent.",
  CHANGED: "Someone else already dealt with that entry. The list is up to date now.",
  OWN_ENTRY: "You cannot approve your own entry. Another supervisor or admin must.",
  NO_REASON: "Type a reason before returning an entry.",
  failed: "That did not save. Try again.",
  checked: "AI check done. See the entry below.",
  checkfailed: "The AI check did not work. Check it yourself.",
};

type Row = {
  id: number; election: AnyElection; part?: number; lga: string; message: string | null; registered: number; accredited: number; rejected: number;
  votes: Record<string, number>; field_agent: string; channel: string; sheet_path: string | null;
  status: "pending" | "approved"; entered_by: string; entered_at: string;
};

const n = (v: number) => v.toLocaleString("en-NG");
const time = (v: string) => new Date(v).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

export default async function Page({ searchParams }: { searchParams: Promise<{ msg?: string; lga?: string; kind?: string }> }) {
  const me = await requireRole("supervisor", "admin");
  const { msg, lga = "", kind } = await searchParams;
  const area = Object.hasOwn(WARDS, lga) ? lga : "";
  const db = await userClient();
  const rules = await getSettings(db);
  // Polling unit results by default when the desk works by polling unit.
  const units = kind === "units" || (kind !== "lga" && rules.reporting_level === "unit");
  const ai = await aiReady();

  const list = (status: "pending" | "approved") => {
    let q = db.from("reports").select("*", { count: "exact" }).eq("status", status);
    if (area) q = q.eq("lga", area);
    return status === "pending" ? q.order("id").limit(20) : q.order("reviewed_at", { ascending: false }).limit(10);
  };
  const [pending, approved, people, reg] = await Promise.all([
    list("pending"), list("approved"), db.from("profiles").select("id, full_name"), db.from("lga_register").select("lga, registered"),
  ]);
  const register = Object.fromEntries((reg.data ?? []).map((x) => [x.lga as string, x.registered as number]));
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));

  const checks = await db.from("ai_checks").select("report_id, readable, differences, notes")
    .in("report_id", [...(pending.data ?? []), ...(approved.data ?? [])].map((r) => r.id));
  const checked = new Map((checks.data ?? []).map((c) => [c.report_id, c]));

  const paths = [...(pending.data ?? []), ...(approved.data ?? [])].map((r) => r.sheet_path).filter(Boolean) as string[];
  const signed = paths.length ? (await db.storage.from("sheets").createSignedUrls(paths, 600)).data ?? [] : [];
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]));

  function card(r: Row) {
    const total = Object.values(r.votes).reduce((a, b) => a + b, 0);
    const url = r.sheet_path ? urls.get(r.sheet_path) : undefined;
    const ai = checked.get(r.id);
    return (
      <form key={r.id} action={review} className="card">
        <b>{ALL_ELECTIONS[r.election]} · {r.part ? seatOf("assembly", r.lga, r.part) : r.lga}</b>
        <div className="mut">From {r.field_agent} by {r.channel}. Entered by {names.get(r.entered_by) || "unknown"}, {time(r.entered_at)}.</div>
        <table><tbody>
          {Object.entries(r.votes).sort().map(([p, v]) => <tr key={p}><td>{p}</td><td>{n(v)}</td></tr>)}
          <tr><th>Valid votes</th><th>{n(total)}</th></tr>
          <tr><td>Rejected</td><td>{n(r.rejected)}</td></tr>
          <tr><td>Accredited</td><td>{n(r.accredited)}</td></tr>
          <tr><td>Registered</td><td>{n(r.registered)}</td></tr>
          {register[r.lga] && !r.part ? <tr><td>INEC register</td><td>{n(register[r.lga])}</td></tr> : null}
        </tbody></table>
        {(() => { const issue = r.part ? "" : registerIssue(register, r.lga, r.registered, r.accredited); return issue ? <p className="bad">{issue} Confirm with the field agent before approving.</p> : null; })()}
        {r.message && <p style={{ whiteSpace: "pre-wrap" }}><span className="mut">Agent&apos;s message:</span><br />{r.message}</p>}
        {url ? <a href={url} target="_blank" rel="noreferrer">Open the agent&apos;s file</a>
          : <p className="bad">{r.sheet_path ? "The file could not be loaded." : "No file attached. Confirm the figures against the message or by phone."}</p>}
        {ai && (
          <div>
            <b className={ai.readable && ai.differences.length === 0 ? "ok" : "bad"}>
              AI check: {!ai.readable ? "no figures found" : ai.differences.length === 0 ? "figures match" : "look again"}
            </b>
            {ai.readable && ai.differences.map((d: string) => <div key={d}>{d}</div>)}
            {ai.notes && <div className="mut">{ai.notes}</div>}
          </div>
        )}
        {(url || r.message) && ai && <p><button formAction={checkPhoto}>Check with AI</button></p>}
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="from" value={r.status} />
        <input type="hidden" name="lga" value={area} />
        <label>{r.status === "approved" ? "Reason for reopening" : "Reason (only if returning)"}<input name="reason" maxLength={200} /></label>
        <div className="row">
          {r.status === "pending" && <button className="pri" name="to" value="approved" disabled={r.entered_by === me.id}>Approve</button>}
          <button name="to" value="returned">{r.status === "approved" ? "Reopen for correction" : "Return"}</button>
        </div>
        {r.status === "pending" && r.entered_by === me.id && <p className="mut">Your own entry: someone else must approve it.</p>}
      </form>
    );
  }

  return (
    <Shell me={me} title="Approvals">
      <Refresh />
      {msg && MESSAGES[msg] && <p role="status" className={["approved", "returned", "checked"].includes(msg) ? "ok" : "bad"}>{MESSAGES[msg]}</p>}
      {rules.reporting_level === "both" || kind === "units" || units ? (
        <nav className="tabs" aria-label="Kind">
          <Link href={`/supervisor?kind=lga${area ? `&lga=${encodeURIComponent(area)}` : ""}`} aria-current={!units ? "page" : undefined}>LGA totals</Link>
          <Link href={`/supervisor?kind=units${area ? `&lga=${encodeURIComponent(area)}` : ""}`} aria-current={units ? "page" : undefined}>Polling units</Link>
        </nav>
      ) : null}
      <form className="row">
        <input type="hidden" name="kind" value={units ? "units" : "lga"} />
        <select name="lga" defaultValue={area} key={area} aria-label="Local government">
          <option value="">All local governments</option>
          {Object.keys(WARDS).map((l) => <option key={l}>{l}</option>)}
        </select>
        <button>Show</button>
      </form>
      {units ? await UnitQueue({ meId: me.id, area, unitRegister: new Map(
        ((await db.from("unit_info").select("lga, ward, unit, registered").not("registered", "is", null).limit(5000)).data ?? [])
          .map((u) => [`${u.lga}|${u.ward}|${u.unit}`, u.registered as number])) }) : <>
      {(pending.error || approved.error) && <p className="bad">Could not load entries. Reload the page.</p>}
      <h2 style={{ marginTop: 8 }}>Waiting ({pending.count ?? 0})</h2>
      <div className="cards">{(pending.data as Row[] | null)?.map(card)}</div>
      {!pending.error && !pending.data?.length && <p className="mut">Nothing waiting.</p>}
      <h2 style={{ marginTop: 20 }}>Recently approved</h2>
      <div className="cards">{(approved.data as Row[] | null)?.map(card)}</div>
      {!approved.error && !approved.data?.length && <p className="mut">None yet.</p>}
      </>}
    </Shell>
  );
}
