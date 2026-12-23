import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ELECTIONS, SENATE_DISTRICTS, type Election } from "@/lib/kogi";
import { candidateBook, seatOf, type CandidateRow } from "@/lib/candidates";
import { getSettings } from "@/lib/settings";
import { unitCode, unitName } from "@/lib/units";

type Cell = string | number | null | undefined;

/** Spreadsheet-safe CSV: quotes every field, and stops a cell being read as a formula. */
function csv(rows: Cell[][]): string {
  const cell = (v: Cell) => {
    let s = v == null ? "" : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}

const lagos = (v: string | null) => (v ? new Date(v).toLocaleString("en-GB", { timeZone: "Africa/Lagos" }) : "");
const district = (lga: string) => Object.entries(SENATE_DISTRICTS).find(([, l]) => l.includes(lga))?.[0] ?? "";

function file(name: string, body: string) {
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Downloads. results: approved field reports for one election (every role that sees the report).
 * irev: IReV sheets typed in. log: every approval and return. The last two are for supervisors and admins.
 */
export async function GET(request: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  const url = new URL(request.url);
  const election = (Object.hasOwn(ELECTIONS, url.searchParams.get("e") ?? "") ? url.searchParams.get("e") : "president") as Election;
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
  const db = await userClient();

  if (kind === "results") {
    await requireRole("client", "supervisor", "admin");
    const [reports, parties, cands, reg] = await Promise.all([
      db.from("reports").select("lga, registered, accredited, rejected, votes, field_agent, channel, entered_at, reviewed_at")
        .eq("election", election).eq("status", "approved").order("lga"),
      db.from("parties").select("code").eq("active", true).order("code"),
      db.from("candidates").select("election, contest, party, name").eq("election", election),
      db.from("lga_register").select("lga, registered"),
    ]);
    if (reports.error || parties.error) return new Response("Could not load the results.", { status: 500 });
    const codes = parties.data.map((p) => p.code as string);
    const book = candidateBook((await getSettings(db)).show_candidates ? (cands.data ?? []) as CandidateRow[] : []);
    const register = Object.fromEntries((reg.data ?? []).map((r) => [r.lga, r.registered]));
    const head = ["Election", "LGA", "Senatorial district", election === "president" ? "Race" : "Seat",
      "Registered (report)", "INEC register", "Accredited", "Rejected", "Valid votes",
      ...codes.flatMap((p) => [`${p} votes`, `${p} candidate`]), "Field agent", "Received by", "Entered", "Approved"];
    const rows = reports.data.map((r) => {
      const votes = r.votes as Record<string, number>;
      const seat = seatOf(election, r.lga);
      return [ELECTIONS[election], r.lga, district(r.lga), seat, r.registered, register[r.lga] ?? "", r.accredited, r.rejected,
        Object.values(votes).reduce((a, b) => a + b, 0), ...codes.flatMap((p) => [votes[p] ?? 0, book(election, seat, p)]),
        r.field_agent, r.channel, lagos(r.entered_at), lagos(r.reviewed_at)];
    });
    return file(`kogi-${election}-results-${stamp}.csv`, csv([head, ...rows]));
  }

  if (kind === "units") {
    await requireRole("client", "supervisor", "admin");
    const rules = await getSettings(db);
    const [units, parties, cands] = await Promise.all([
      db.from("unit_reports").select("lga, ward, unit, registered, accredited, rejected, votes, gps_check, gps_distance_m, lat, lng, entered_at, reviewed_at")
        .eq("election", election).eq("status", "approved").order("lga").order("ward").order("unit"),
      db.from("parties").select("code").eq("active", true).order("code"),
      db.from("candidates").select("election, contest, party, name").eq("election", election),
    ]);
    if (units.error || parties.error) return new Response("Could not load the polling unit results.", { status: 500 });
    const codes = parties.data.map((p) => p.code as string);
    const book = candidateBook(rules.show_candidates ? (cands.data ?? []) as CandidateRow[] : []);
    const head = ["Election", "LGA", "Senatorial district", "Ward", "Polling unit code", "Polling unit", "Registered", "Accredited", "Rejected", "Valid votes",
      ...codes.flatMap((p) => [`${p} votes`, `${p} candidate`]), "Location check", "Distance (m)", "Latitude", "Longitude", "Entered", "Approved"];
    const rows = units.data.map((r) => {
      const votes = r.votes as Record<string, number>;
      const seat = seatOf(election, r.lga);
      return [ELECTIONS[election], r.lga, district(r.lga), r.ward, unitCode(r.lga, r.ward, r.unit), unitName(r.lga, r.ward, r.unit),
        r.registered, r.accredited, r.rejected, Object.values(votes).reduce((a, b) => a + b, 0),
        ...codes.flatMap((p) => [votes[p] ?? 0, book(election, seat, p)]), r.gps_check, r.gps_distance_m ?? "",
        r.lat ?? "", r.lng ?? "", lagos(r.entered_at), lagos(r.reviewed_at)];
    });
    return file(`kogi-${election}-polling-units-${stamp}.csv`, csv([head, ...rows]));
  }

  if (kind === "irev") {
    await requireRole("supervisor", "admin");
    const [sheets, parties] = await Promise.all([
      db.from("irev_sheets").select("lga, ward, unit, ward_units, votes, entered_at").eq("election", election)
        .order("lga").order("ward").order("unit"),
      db.from("parties").select("code").eq("active", true).order("code"),
    ]);
    if (sheets.error || parties.error) return new Response("Could not load the IReV sheets.", { status: 500 });
    const codes = parties.data.map((p) => p.code as string);
    const head = ["Election", "LGA", "Ward", "Polling unit", "Units in ward", ...codes, "Entered"];
    const rows = sheets.data.map((s) => {
      const votes = s.votes as Record<string, number>;
      return [ELECTIONS[election], s.lga, s.ward, s.unit, s.ward_units, ...codes.map((p) => votes[p] ?? 0), lagos(s.entered_at)];
    });
    return file(`kogi-${election}-irev-${stamp}.csv`, csv([head, ...rows]));
  }

  if (kind === "log") {
    await requireRole("supervisor", "admin");
    const [events, people] = await Promise.all([
      db.from("report_events").select("at, action, reason, by_user, report_id, reports(election, lga, entered_by, entered_at)")
        .order("at", { ascending: false }).limit(5000),
      db.from("profiles").select("id, full_name"),
    ]);
    if (events.error) return new Response("Could not load the decision log.", { status: 500 });
    const names = new Map((people.data ?? []).map((p) => [p.id, p.full_name]));
    const head = ["When", "Decision", "Election", "LGA", "Report", "Decided by", "Reason", "Entered by", "Entered"];
    const rows = events.data.map((e) => {
      const r = (Array.isArray(e.reports) ? e.reports[0] : e.reports) as { election: Election; lga: string; entered_by: string; entered_at: string } | null;
      return [lagos(e.at), e.action === "approved" ? "Approved" : "Returned", r ? ELECTIONS[r.election] : "", r?.lga ?? "", e.report_id,
        names.get(e.by_user) ?? "", e.reason ?? "", r ? names.get(r.entered_by) ?? "" : "", lagos(r?.entered_at ?? null)];
    });
    return file(`kogi-decision-log-${stamp}.csv`, csv([head, ...rows]));
  }

  return new Response("Not found", { status: 404 });
}
