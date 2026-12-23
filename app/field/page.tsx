import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { SUPABASE_URL } from "@/lib/env";
import { ALL_ELECTIONS, type AnyElection } from "@/lib/kogi";
import { getSettings } from "@/lib/settings";
import { UNIT_NAMES, unitCode, unitName } from "@/lib/units";
import { photoUrl } from "@/lib/candidates";
import { aiReady } from "@/lib/ai";
import Shell from "../Shell";
import UnitForm from "./UnitForm";

type Mine = { id: number; election: AnyElection; lga: string; ward: number; unit: number; status: string; return_reason: string | null; gps_check: string };
const GPS: Record<string, string> = { ok: "at the unit", far: "far from the unit", outside: "outside Kogi", no_unit_location: "location sent", none: "no location", desk: "desk entry" };

/** The field agent's phone screen: send each polling unit's result with a photo and location. */
export default async function Page() {
  const me = await requireRole("field", "agent", "admin");
  const db = await userClient();
  const [rules, profile, parties, cands, mine] = await Promise.all([
    getSettings(db),
    db.from("profiles").select("*").eq("id", me.id).single(),
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("candidates").select("*"),
    db.from("unit_reports").select("id, election, lga, ward, unit, status, return_reason, gps_check")
      .eq("entered_by", me.id).order("id", { ascending: false }).limit(30),
  ]);
  const desk = me.role !== "field";
  const p = profile.data as { assigned_lga?: string; assigned_ward?: number | null; assigned_unit?: number | null } | null;
  const lga = p?.assigned_lga ?? "";

  // Field agents only ever see their own LGA, ward or unit; desk staff see them all.
  let units: typeof UNIT_NAMES = {};
  if (desk) units = UNIT_NAMES;
  else if (lga && UNIT_NAMES[lga]) {
    const wards = Object.entries(UNIT_NAMES[lga]).filter(([w]) => !p?.assigned_ward || Number(w) === p.assigned_ward)
      .map(([w, list]) => [w, list.filter(([n]) => !p?.assigned_unit || n === p.assigned_unit)] as const);
    units = { [lga]: Object.fromEntries(wards) };
  }

  const people: Record<string, Record<string, { name: string; photo: string }>> = {};
  if (rules.show_candidates) for (const c of cands.data ?? []) {
    (people[`${c.election}|${c.contest}`] ??= {})[c.party] = {
      name: c.name, photo: rules.show_candidate_photos ? photoUrl(SUPABASE_URL, c.photo_path) : "",
    };
  }
  const reg = !desk && lga ? await db.from("unit_info").select("ward, unit, registered").eq("lga", lga).not("registered", "is", null) : null;
  const unitRegister = Object.fromEntries((reg?.data ?? []).map((u) => [`${lga}|${u.ward}|${u.unit}`, u.registered as number]));
  const codes = (parties.data ?? []).map((x) => x.code as string);
  const wardParts = rules.state_assembly ? (await db.from("assembly_wards").select("lga, ward, part")).data ?? [] : [];
  const parts = Object.fromEntries(wardParts.map((w) => [`${w.lga}|${w.ward}`, w.part as number]));
  const rows = (mine.data ?? []) as Mine[];

  let body: React.ReactNode;
  if (rules.reporting_level === "lga") {
    body = <div className="card">Polling unit reporting is switched off. Send your figures to the server room by phone or chat, as usual.</div>;
  } else if (!desk && !lga) {
    body = <div className="card">You are not assigned to a polling unit yet. Ask your admin to assign you, then reload this page.</div>;
  } else if (!codes.length) {
    body = <div className="card">No parties are set up yet. Ask your admin.</div>;
  } else {
    body = <UnitForm userId={me.id} units={units} parties={codes} candidates={people} gpsMode={rules.gps_mode}
      photoRequired={rules.photo_required} desk={desk} ai={await aiReady()} unitRegister={unitRegister} assembly={rules.state_assembly} parts={parts} />;
  }

  return (
    <Shell me={me} title={desk ? "Polling unit results" : "Send results"}>
      <div className="split">
        <div>
          {!desk && lga && (
            <p className="mut">
              You report for {lga}
              {p?.assigned_ward ? `, ward ${String(p.assigned_ward).padStart(2, "0")}` : ""}
              {p?.assigned_unit && p.assigned_ward ? `, unit ${unitCode(lga, p.assigned_ward, p.assigned_unit)} · ${unitName(lga, p.assigned_ward, p.assigned_unit)}` : ""}.
            </p>
          )}
          {body}
        </div>
        <div className="card">
          <h2>My recent results</h2>
          {!rows.length && <p className="mut">None yet.</p>}
          <table>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{ALL_ELECTIONS[r.election]}<br /><span className="mut">{unitCode(r.lga, r.ward, r.unit)} · {unitName(r.lga, r.ward, r.unit)}</span></td>
                  <td className={r.status === "approved" ? "ok" : r.status === "returned" ? "bad" : "mut"}>
                    {r.status === "approved" ? "Approved" : r.status === "returned" ? `Returned: ${r.return_reason ?? ""}` : "Waiting"}
                    <br /><span className="mut">{GPS[r.gps_check] ?? ""}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mut">A returned result can be sent again with the corrected figures.</p>
        </div>
      </div>
    </Shell>
  );
}
