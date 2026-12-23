import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { compare, type FieldRow, type IrevWard } from "@/lib/compare";
import { ELECTIONS, WARDS, wardLabel, type Election, ALL_ELECTIONS, type AnyElection } from "@/lib/kogi";
import { registerIssue } from "@/lib/candidates";
import { unitCode, unitName } from "@/lib/units";
import Shell from "../Shell";
import Refresh from "../Refresh";

type Kind = "entry" | "approved" | "returned" | "irev";
type Item = { at: string; kind: Kind; title: string; detail: string; href: string };

const GPS_FLAG: Record<string, string> = { far: "far from the unit", outside: "outside Kogi", none: "no location" };
const KINDS: Record<string, [label: string, kinds: Kind[]]> = {
  all: ["Everything", ["entry", "approved", "returned", "irev"]],
  entries: ["New entries", ["entry"]],
  decisions: ["Approvals and returns", ["approved", "returned"]],
  irev: ["IReV sheets", ["irev"]],
};
const BADGE: Record<Kind, [string, string]> = {
  entry: ["New entry", "mut"], approved: ["Approved", "ok"], returned: ["Returned", "bad"], irev: ["IReV sheet", "mut"],
};
const time = (v: string) => new Date(v).toLocaleString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** A running feed of the desk's work, newest first, with what needs attention on top. */
export default async function Page({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const me = await requireRole("supervisor", "admin");
  const { show = "all" } = await searchParams;
  const filter = Object.hasOwn(KINDS, show) ? show : "all";
  const db = await userClient();
  const [entries, decisions, sheets, people, approved, irevWards, parties, reg, waiting] = await Promise.all([
    db.from("reports").select("id, election, lga, field_agent, channel, entered_by, entered_at").order("entered_at", { ascending: false }).limit(60),
    db.from("report_events").select("at, action, reason, by_user, reports(election, lga)").order("at", { ascending: false }).limit(60),
    db.from("irev_sheets").select("election, lga, ward, unit, entered_by, entered_at").order("entered_at", { ascending: false }).limit(60),
    db.from("profiles").select("id, full_name"),
    db.from("reports").select("election, lga, ward, votes").eq("status", "approved"),
    db.from("irev_wards").select("*"),
    db.from("parties").select("code"),
    db.from("lga_register").select("lga, registered"),
    db.from("reports").select("id, election, lga, registered, accredited").eq("status", "pending"),
  ]);
  // Polling unit results (none until 011_unit_reports.sql has run; errors are ignored).
  const [units, unitDecisions, unitWaiting, unitFlags] = await Promise.all([
    db.from("unit_reports").select("id, election, lga, ward, unit, gps_check, gps_distance_m, entered_by, entered_at").order("entered_at", { ascending: false }).limit(60),
    db.from("unit_report_events").select("at, action, reason, by_user, unit_reports(election, lga, ward, unit)").order("at", { ascending: false }).limit(60),
    db.from("unit_reports").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("unit_reports").select("id, election, lga, ward, unit, gps_check, gps_distance_m").eq("status", "pending").in("gps_check", ["far", "outside", "none"]).limit(30),
  ]);
  const unitTitle = (u: { election: string; lga: string; ward: number; unit: number }) =>
    `${ALL_ELECTIONS[u.election as AnyElection]} · ${unitCode(u.lga, u.ward, u.unit)} ${unitName(u.lga, u.ward, u.unit)}`;
  const name = (id: string) => (people.data ?? []).find((p) => p.id === id)?.full_name || "someone";

  // Needs attention: IReV mismatches, and waiting entries that do not match the register.
  const codes = (parties.data ?? []).map((p) => p.code as string);
  const mismatches = (Object.keys(ELECTIONS) as Election[]).flatMap((e) =>
    compare(((approved.data ?? []) as (FieldRow & { election: Election })[]).filter((r) => r.election === e),
      ((irevWards.data ?? []) as (IrevWard & { election: Election })[]).filter((w) => w.election === e), WARDS, codes)
      .filter((l) => l.status === "mismatch").map((l) => ({ e, l })));
  const register = Object.fromEntries((reg.data ?? []).map((r) => [r.lga as string, r.registered as number]));
  const offRegister = (waiting.data ?? []).map((r) => ({ r, issue: registerIssue(register, r.lga, r.registered, r.accredited) })).filter((x) => x.issue);

  const items: Item[] = [
    ...(entries.data ?? []).map((r): Item => ({
      at: r.entered_at, kind: "entry", title: `${ALL_ELECTIONS[r.election as AnyElection]} · ${r.lga}`,
      detail: `From ${r.field_agent} by ${r.channel}, entered by ${name(r.entered_by)}`, href: `/supervisor?lga=${encodeURIComponent(r.lga)}`,
    })),
    ...(decisions.data ?? []).map((d): Item => {
      const r = (Array.isArray(d.reports) ? d.reports[0] : d.reports) as { election: Election; lga: string } | null;
      return {
        at: d.at, kind: d.action === "approved" ? "approved" : "returned", title: r ? `${ALL_ELECTIONS[r.election as AnyElection]} · ${r.lga}` : "Report",
        detail: `By ${name(d.by_user)}${d.reason ? `: "${d.reason}"` : ""}`, href: `/supervisor${r ? `?lga=${encodeURIComponent(r.lga)}` : ""}`,
      };
    }),
    ...(units.data ?? []).map((u): Item => ({
      at: u.entered_at, kind: "entry", title: unitTitle(u),
      detail: `Polling unit result from ${name(u.entered_by)}${GPS_FLAG[u.gps_check] ? `, ${GPS_FLAG[u.gps_check]}` : ""}`,
      href: `/supervisor?kind=units&lga=${encodeURIComponent(u.lga)}`,
    })),
    ...(unitDecisions.data ?? []).map((d): Item => {
      const u = (Array.isArray(d.unit_reports) ? d.unit_reports[0] : d.unit_reports) as { election: string; lga: string; ward: number; unit: number } | null;
      return {
        at: d.at, kind: d.action === "approved" ? "approved" : "returned", title: u ? unitTitle(u) : "Polling unit",
        detail: `By ${name(d.by_user)}${d.reason ? `: "${d.reason}"` : ""}`, href: `/supervisor?kind=units${u ? `&lga=${encodeURIComponent(u.lga)}` : ""}`,
      };
    }),
    ...(sheets.data ?? []).map((s): Item => ({
      at: s.entered_at, kind: "irev", title: `${ALL_ELECTIONS[s.election as AnyElection]} · ${s.lga}`,
      detail: `${wardLabel(s.lga, s.ward)}, unit ${String(s.unit).padStart(3, "0")}, typed in by ${name(s.entered_by)}`, href: `/compare?e=${s.election}`,
    })),
  ].filter((i) => KINDS[filter][1].includes(i.kind)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
  const failed = entries.error || decisions.error || sheets.error;

  return (
    <Shell me={me} title="Activity" actions={<a className="btn" href="/export/log" download>Download decision log (CSV)</a>}>
      <Refresh />
      <div className="split">
        <section className="card" style={{ margin: 0 }} aria-labelledby="feed">
          <div className="row" style={{ alignItems: "center" }}>
            <h2 id="feed" style={{ margin: 0 }}>Latest</h2>
            <nav className="tabs" aria-label="Show" style={{ margin: 0 }}>
              {Object.entries(KINDS).map(([k, [label]]) => <Link key={k} href={`/activity?show=${k}`} aria-current={k === filter ? "page" : undefined}>{label}</Link>)}
            </nav>
          </div>
          {failed && <p className="bad">Part of the feed could not load. Reload the page.</p>}
          {!items.length && !failed && <p className="mut">Nothing yet.</p>}
          <ol className="feed">
            {items.map((i, k) => (
              <li key={`${i.kind}-${i.at}-${k}`}>
                <time className="mut">{time(i.at)}</time>
                <span className={`tag ${BADGE[i.kind][1]}`}>{BADGE[i.kind][0]}</span>
                <span><Link href={i.href}><b>{i.title}</b></Link><br /><span className="mut">{i.detail}</span></span>
              </li>
            ))}
          </ol>
          <p className="mut">Refreshes every 30 seconds. Shows the latest 60 of each kind.</p>
        </section>

        <section className="card" style={{ margin: 0 }} aria-labelledby="attention">
          <h2 id="attention">Needs attention</h2>
          <p><Link href="/supervisor"><b>{waiting.data?.length ?? 0}</b> LGA {waiting.data?.length === 1 ? "total is" : "totals are"} waiting for approval</Link></p>
          {!unitWaiting.error && <p><Link href="/supervisor?kind=units"><b>{unitWaiting.count ?? 0}</b> polling unit {unitWaiting.count === 1 ? "result is" : "results are"} waiting</Link></p>}
          {(unitFlags.data ?? []).length > 0 && <>
            <h3>Polling unit results with a location warning</h3>
            <ul>{(unitFlags.data ?? []).map((u) => (
              <li key={u.id}><Link href={`/supervisor?kind=units&lga=${encodeURIComponent(u.lga)}`}>{unitTitle(u)}</Link>{" "}
                <span className="bad">{GPS_FLAG[u.gps_check]}{u.gps_distance_m != null ? ` (${u.gps_distance_m.toLocaleString("en-NG")} m)` : ""}</span></li>
            ))}</ul>
          </>}
          <h3>Field figures that differ from IReV</h3>
          {mismatches.length ? (
            <ul>{mismatches.map(({ e, l }) => (
              <li key={`${e}-${l.lga}-${l.ward}`}>
                <Link href={`/compare?e=${e}`}>{ELECTIONS[e]} · {l.lga}</Link>{" "}
                <span className="mut">{Object.entries(l.diff).map(([p, d]) => `${p} ${d > 0 ? "+" : ""}${d.toLocaleString("en-NG")}`).join(", ")}</span>
              </li>
            ))}</ul>
          ) : <p className="mut">None so far.</p>}
          <h3>Waiting entries that do not match INEC&apos;s register</h3>
          {offRegister.length ? (
            <ul>{offRegister.map(({ r, issue }) => (
              <li key={r.id}><Link href={`/supervisor?lga=${encodeURIComponent(r.lga)}`}>{ALL_ELECTIONS[r.election as AnyElection]} · {r.lga}</Link> <span className="mut">{issue}</span></li>
            ))}</ul>
          ) : <p className="mut">{Object.keys(register).length ? "None." : "No register on file yet. Add it under Admin, Settings."}</p>}
        </section>
      </div>
    </Shell>
  );
}
