import { ELECTIONS, type Election, ALL_ELECTIONS, type AnyElection } from "@/lib/kogi";
import { unitCode, unitName } from "@/lib/units";
import { userClient } from "@/lib/supabase";
import { reviewUnit } from "./actions";

type Row = {
  id: number; election: Election; lga: string; ward: number; unit: number; registered: number; accredited: number; rejected: number;
  votes: Record<string, number>; message: string | null; sheet_path: string | null; lat: number | null; lng: number | null;
  accuracy_m: number | null; gps_check: string; gps_distance_m: number | null; status: "pending" | "approved";
  entered_by: string; entered_at: string;
};
const n = (v: number) => v.toLocaleString("en-NG");
const time = (v: string) => new Date(v).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });
const GPS: Record<string, [string, string]> = {
  ok: ["At the polling unit", "ok"], far: ["Far from the polling unit", "bad"], outside: ["Sent from outside Kogi", "bad"],
  no_unit_location: ["Location sent; no GPS point on file for this unit", "mut"], none: ["No location sent", "bad"], desk: ["Typed at the desk", "mut"],
};

/** Polling unit results waiting for approval, and the latest approved, with the location check beside each. */
export default async function UnitQueue({ meId, area, unitRegister }: { meId: string; area: string; unitRegister: Map<string, number> }) {
  const db = await userClient();
  const list = (status: "pending" | "approved") => {
    let q = db.from("unit_reports").select("*", { count: "exact" }).eq("status", status);
    if (area) q = q.eq("lga", area);
    return status === "pending" ? q.order("id").limit(30) : q.order("reviewed_at", { ascending: false }).limit(10);
  };
  const [pending, approved, people] = await Promise.all([list("pending"), list("approved"), db.from("profiles").select("id, full_name")]);
  const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));
  const all = [...(pending.data ?? []), ...(approved.data ?? [])] as Row[];
  const paths = all.map((r) => r.sheet_path).filter(Boolean) as string[];
  const signed = paths.length ? (await db.storage.from("sheets").createSignedUrls(paths, 600)).data ?? [] : [];
  const urls = new Map(signed.map((s) => [s.path, s.signedUrl]));

  function card(r: Row) {
    const total = Object.values(r.votes).reduce((a, b) => a + b, 0);
    const url = r.sheet_path ? urls.get(r.sheet_path) : undefined;
    const [gpsText, gpsClass] = GPS[r.gps_check] ?? ["", "mut"];
    const official = unitRegister.get(`${r.lga}|${r.ward}|${r.unit}`);
    return (
      <form key={r.id} action={reviewUnit} className="card">
        <b>{ALL_ELECTIONS[r.election as AnyElection]} · {r.lga}</b>
        <div>{unitCode(r.lga, r.ward, r.unit)} · {unitName(r.lga, r.ward, r.unit)}</div>
        <div className="mut">By {names.get(r.entered_by) || "unknown"}, {time(r.entered_at)}.</div>
        <p className={gpsClass} style={{ margin: "6px 0" }}>
          {gpsText}{r.gps_distance_m != null ? ` (${n(r.gps_distance_m)} m away)` : ""}
          {r.lat != null && r.lng != null && <> · <a href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noreferrer">See on map</a>{r.accuracy_m ? <span className="mut"> (±{Math.round(r.accuracy_m)} m)</span> : null}</>}
        </p>
        <table><tbody>
          {Object.entries(r.votes).sort().map(([p, v]) => <tr key={p}><td>{p}</td><td>{n(v)}</td></tr>)}
          <tr><th>Valid votes</th><th>{n(total)}</th></tr>
          <tr><td>Rejected</td><td>{n(r.rejected)}</td></tr>
          <tr><td>Accredited</td><td>{n(r.accredited)}</td></tr>
          <tr><td>Registered</td><td>{n(r.registered)}</td></tr>
          {official != null && <tr><td>INEC register</td><td>{n(official)}</td></tr>}
        </tbody></table>
        {official != null && r.accredited > official && <p className="bad">Accredited is above INEC&apos;s register for this unit.</p>}
        {official != null && r.registered !== official && r.accredited <= official && <p className="bad">Registered differs from INEC&apos;s register for this unit.</p>}
        {r.message && <p style={{ whiteSpace: "pre-wrap" }}><span className="mut">Note:</span> {r.message}</p>}
        {url ? <a href={url} target="_blank" rel="noreferrer">Open the sheet photo</a> : <p className="bad">{r.sheet_path ? "The photo could not be loaded." : "No photo attached."}</p>}
        <input type="hidden" name="id" value={r.id} />
        <input type="hidden" name="from" value={r.status} />
        <input type="hidden" name="lga" value={area} />
        <label>{r.status === "approved" ? "Reason for reopening" : "Reason (only if returning)"}<input name="reason" maxLength={200} /></label>
        <div className="row">
          {r.status === "pending" && <button className="pri" name="to" value="approved" disabled={r.entered_by === meId}>Approve</button>}
          <button name="to" value="returned">{r.status === "approved" ? "Reopen for correction" : "Return"}</button>
        </div>
        {r.status === "pending" && r.entered_by === meId && <p className="mut">Your own entry: someone else must approve it.</p>}
      </form>
    );
  }

  return (
    <>
      {(pending.error || approved.error) && <p className="bad">Could not load polling unit results. Run 011_unit_reports.sql if you have not.</p>}
      <h2 style={{ marginTop: 8 }}>Waiting ({pending.count ?? 0})</h2>
      <div className="cards">{(pending.data as Row[] | null)?.map(card)}</div>
      {!pending.error && !pending.data?.length && <p className="mut">Nothing waiting.</p>}
      <h2 style={{ marginTop: 20 }}>Recently approved</h2>
      <div className="cards">{(approved.data as Row[] | null)?.map(card)}</div>
      {!approved.error && !approved.data?.length && <p className="mut">None yet.</p>}
    </>
  );
}
