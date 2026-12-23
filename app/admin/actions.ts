"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient } from "@/lib/supabase";
import { isRole } from "@/lib/roles";
import { cleanPhone, defaultPassword, phoneOk } from "@/lib/accounts";
import { ALL_ELECTIONS, races, SPLIT_LGAS, WARDS, type AnyElection } from "@/lib/kogi";
import { DEFAULT_MODEL, testConnection, type Provider } from "@/lib/ai";
import { parseCode, unitExists, UNIT_NAMES } from "@/lib/units";
import type { GpsMode, Level } from "@/lib/settings";

const go = (page: string, msg: string): never => redirect(`/admin${page}?msg=${msg}`);
const back = (msg: string): never => go("", msg);

const text = (v: unknown, max = 60) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** A field agent's LGA, ward and unit from the form; anything not in INEC's list is dropped. */
function fieldPlace(form: FormData, role: unknown) {
  if (role !== "field") return { assigned_lga: "", assigned_ward: null, assigned_unit: null };
  const lga = String(form.get("assigned_lga") ?? "");
  if (!Object.hasOwn(UNIT_NAMES, lga)) return { assigned_lga: "", assigned_ward: null, assigned_unit: null };
  const ward = Number(form.get("assigned_ward")) || null;
  const okWard = ward && Object.hasOwn(UNIT_NAMES[lga], String(ward)) ? ward : null;
  const unit = Number(form.get("assigned_unit")) || null;
  const okUnit = okWard && unit && unitExists(lga, okWard, unit) ? unit : null;
  return { assigned_lga: lga, assigned_ward: okWard, assigned_unit: okUnit };
}

/** Creates an account with the default password @FirstName!Surname. The user must change it at first sign-in. */
export async function createUser(form: FormData) {
  await requireRole("admin");
  const first = text(form.get("first")), surname = text(form.get("surname"));
  const email = text(form.get("email"), 200).toLowerCase();
  const phone = cleanPhone(form.get("phone"));
  const assignment = text(form.get("assignment"), 80);
  const role = form.get("role");
  if (!first || !surname || !email.includes("@") || !isRole(role)) back("invalid");
  if (!phoneOk(phone)) back("badphone");

  const db = adminClient();
  const name = `${first} ${surname}`;
  const { data, error } = await db.auth.admin.createUser({
    email, password: defaultPassword(first, surname), email_confirm: true, user_metadata: { full_name: name },
  });
  if (error || !data.user) back("failed");
  const saved = await db.from("profiles").update({
    full_name: name, first_name: first, surname, phone, assignment, role, active: true, must_change_password: true,
    ...(role === "field" ? fieldPlace(form, role) : {}),
  }).eq("id", data.user!.id);
  back(saved.error ? "failed" : "created");
}

export async function updateUser(form: FormData) {
  const me = await requireRole("admin");
  const id = String(form.get("id") ?? "");
  const first = text(form.get("first")), surname = text(form.get("surname"));
  const phone = cleanPhone(form.get("phone"));
  const role = form.get("role");
  if (!id || !first || !surname || !isRole(role)) back("invalid");
  if (!phoneOk(phone)) back("badphone");
  const row: Record<string, unknown> = {
    first_name: first, surname, full_name: `${first} ${surname}`, phone, assignment: text(form.get("assignment"), 80),
  };
  // Stops an admin locking everyone out by demoting or disabling themselves.
  if (id === me.id) {
    if (role !== me.role || form.get("active") !== "yes") back("self");
  } else {
    row.role = role;
    row.active = form.get("active") === "yes";
    if (role === "field" || form.has("assigned_lga")) Object.assign(row, fieldPlace(form, role));
  }
  const { error } = await adminClient().from("profiles").update(row).eq("id", id);
  back(error ? "failed" : "saved");
}

/** Sets the password back to @FirstName!Surname and makes the user choose a new one at next sign-in. */
export async function resetPassword(form: FormData) {
  await requireRole("admin");
  const id = String(form.get("id") ?? "");
  const db = adminClient();
  const { data: p } = await db.from("profiles").select("first_name, surname").eq("id", id).maybeSingle();
  if (!p?.first_name || !p?.surname) back("noname");
  const { error } = await db.auth.admin.updateUserById(id, { password: defaultPassword(p!.first_name, p!.surname) });
  if (error) back("failed");
  const saved = await db.from("profiles").update({ must_change_password: true, reset_requested_at: null }).eq("id", id);
  back(saved.error ? "failed" : "reset");
}

/* Parties */

const CODE = /^[A-Z0-9]{1,8}$/;
const cleanName = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
const parties = (msg: string): never => go("/parties", msg);

/** Adds a party, or changes the name of one. The code itself never changes once votes use it. */
export async function saveParty(form: FormData) {
  await requireRole("admin");
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!CODE.test(code)) parties("badparty");
  const row: { code: string; name: string; active?: boolean } = { code, name: cleanName(form.get("name")) };
  if (form.has("active")) row.active = form.get("active") === "yes";
  const { error } = await adminClient().from("parties").upsert(row);
  parties(error ? "failed" : "saved");
}

/** Deletes a party only if no report, IReV sheet or state total has votes for it. */
export async function deleteParty(form: FormData) {
  await requireRole("admin");
  const code = String(form.get("code") ?? "");
  if (!CODE.test(code)) parties("badparty");
  const db = adminClient();
  const used = await Promise.all(["reports", "irev_sheets", "state_totals"].map((t) =>
    db.from(t).select("*", { count: "exact", head: true }).not(`votes->>${code}`, "is", null)));
  if (used.some((u) => u.error)) parties("failed");
  if (used.some((u) => (u.count ?? 0) > 0)) parties("inuse");
  const { error } = await db.from("parties").delete().eq("code", code);
  parties(error ? "failed" : "deleted");
}

/** One party per line: "APC, All Progressives Congress". Adds new ones and updates names; deletes nothing. */
export async function importParties(form: FormData) {
  await requireRole("admin");
  const rows = String(form.get("list") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const [code, ...rest] = line.split(/[,\t;|]/);
    return { code: code.trim().toUpperCase(), name: cleanName(rest.join(" ")), active: true };
  });
  if (!rows.length || rows.length > 100 || rows.some((r) => !CODE.test(r.code))) parties("badimport");
  const { error } = await adminClient().from("parties").upsert(rows);
  parties(error ? "failed" : "imported");
}

/* Settings */

const settings = (msg: string): never => go("/settings", msg);

/** The admin's switches: reporting level, GPS, photos and candidate display. */
export async function saveRules(form: FormData) {
  const me = await requireRole("admin");
  const level = String(form.get("reporting_level")) as Level;
  const gps = String(form.get("gps_mode")) as GpsMode;
  const radius = Number(form.get("gps_radius_m"));
  if (!["lga", "unit", "both"].includes(level) || !["off", "record", "require"].includes(gps)) settings("invalid");
  if (!Number.isInteger(radius) || radius < 50 || radius > 50000) settings("badradius");
  const on = (k: string) => form.get(k) === "yes";
  const { error } = await adminClient().from("app_settings").upsert({
    id: true, reporting_level: level, gps_mode: gps, gps_radius_m: radius, photo_required: on("photo_required"),
    show_candidates: on("show_candidates"), show_candidate_photos: on("show_candidate_photos"), state_assembly: on("state_assembly"),
    updated_by: me.id, updated_at: new Date().toISOString(),
  });
  settings(error ? "failed" : "rules");
}

export async function savePriority(form: FormData) {
  await requireRole("admin");
  const chosen = form.getAll("lga").map(String).filter((l) => Object.hasOwn(WARDS, l));
  const db = adminClient();
  const cleared = await db.from("priority_lgas").delete().neq("lga", "");
  const added = chosen.length ? await db.from("priority_lgas").insert(chosen.map((lga) => ({ lga }))) : { error: null };
  settings(cleared.error || added.error ? "failed" : "priority");
}

/** Keys are only ever written here, never sent back to a browser. A blank key field keeps the saved key. */
export async function saveAi(form: FormData) {
  const me = await requireRole("admin");
  const provider = form.get("provider");
  if (provider !== "gemini" && provider !== "anthropic") settings("invalid");
  const row: Record<string, unknown> = {
    id: true, provider, updated_by: me.id, updated_at: new Date().toISOString(),
    gemini_model: cleanName(form.get("gemini_model")), anthropic_model: cleanName(form.get("anthropic_model")),
  };
  for (const p of ["gemini", "anthropic"] as Provider[]) {
    const key = String(form.get(`${p}_key`) ?? "").trim();
    if (form.get(`${p}_clear`) === "yes") row[`${p}_key`] = "";
    else if (key) row[`${p}_key`] = key;
  }
  const { error } = await adminClient().from("ai_settings").upsert(row);
  settings(error ? "failed" : "aisaved");
}

export async function testAi(form: FormData) {
  await requireRole("admin");
  const provider = form.get("test") === "anthropic" ? "anthropic" : "gemini";
  const { data } = await adminClient().from("ai_settings").select("*").maybeSingle();
  const env = provider === "gemini" ? process.env.GEMINI_API_KEY : process.env.ANTHROPIC_API_KEY;
  const key = (data?.[`${provider}_key`] as string) || env || "";
  if (!key) settings("nokey");
  const model = (data?.[`${provider}_model`] as string) || DEFAULT_MODEL[provider];
  let ok = false;
  try {
    ok = /ok/i.test(await testConnection({ provider, key, model, from: "admin" }));
  } catch {
    ok = false;
  }
  settings(ok ? `testok-${provider}` : `testbad-${provider}`);
}

/* Candidates */

const candidatesPage = (e: string, c: string, msg: string): never =>
  redirect(`/admin/candidates?e=${e}&c=${encodeURIComponent(c)}&msg=${msg}`);

function race(form: FormData) {
  const election = String(form.get("e") ?? "") as AnyElection;
  const contest = String(form.get("c") ?? "");
  if (!Object.hasOwn(ALL_ELECTIONS, election) || !races(election).includes(contest)) redirect("/admin/candidates?msg=invalid");
  return { election, contest };
}

/** Saves every name typed for one contest. A blank name removes that party's candidate. */
export async function saveCandidates(form: FormData) {
  await requireRole("admin");
  const { election, contest } = race(form);
  const db = adminClient();
  const { data: list, error: listError } = await db.from("parties").select("code").eq("active", true);
  if (listError) candidatesPage(election, contest, "failed");
  const codes = (list ?? []).map((p) => p.code as string);
  const named = codes.map((party) => ({ party, name: cleanName(form.get(`n-${party}`)) }));
  const keep = named.filter((r) => r.name).map((r) => ({ election, contest, party: r.party, name: r.name, updated_at: new Date().toISOString() }));
  const drop = named.filter((r) => !r.name).map((r) => r.party);
  const saved = keep.length ? await db.from("candidates").upsert(keep) : { error: null };
  const removed = drop.length ? await db.from("candidates").delete().eq("election", election).eq("contest", contest).in("party", drop) : { error: null };
  candidatesPage(election, contest, saved.error || removed.error ? "failed" : "saved");
}

/** One candidate per line for the chosen contest: "APC, Ahmed Musa". Parties must be on the list. */
export async function importCandidates(form: FormData) {
  await requireRole("admin");
  const { election, contest } = race(form);
  const db = adminClient();
  const { data: list } = await db.from("parties").select("code");
  const known = new Set((list ?? []).map((p) => p.code as string));
  const rows = String(form.get("list") ?? "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((line) => {
    const [code, ...rest] = line.split(/[,\t;|]/);
    return { election, contest, party: code.trim().toUpperCase(), name: cleanName(rest.join(" ")), updated_at: new Date().toISOString() };
  });
  if (!rows.length || rows.length > 50 || rows.some((r) => !known.has(r.party) || !r.name)) candidatesPage(election, contest, "badimport");
  const { error } = await db.from("candidates").upsert(rows);
  candidatesPage(election, contest, error ? "failed" : "imported");
}

/* Register of voters */

/** Registered voters per LGA from INEC. A blank box removes that LGA's figure. */
export async function saveRegister(form: FormData) {
  await requireRole("admin");
  const source = text(form.get("source"), 200);
  const keep: { lga: string; registered: number; source: string; updated_at: string }[] = [];
  const drop: string[] = [];
  for (const lga of Object.keys(WARDS)) {
    const raw = String(form.get(`r-${lga}`) ?? "").replace(/[,\s]/g, "");
    if (!raw) { drop.push(lga); continue; }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 5000000) settings("badregister");
    keep.push({ lga, registered: n, source, updated_at: new Date().toISOString() });
  }
  if (keep.length && !source) settings("nosource");
  const db = adminClient();
  const saved = keep.length ? await db.from("lga_register").upsert(keep) : { error: null };
  const removed = drop.length ? await db.from("lga_register").delete().in("lga", drop) : { error: null };
  settings(saved.error || removed.error ? "failed" : "register");
}

/* Polling unit GPS points and registered voters */

/** Reads a CSV export of INEC's polling unit workbook and stores GPS points and registered voters by unit code. */
export async function importUnits(form: FormData) {
  await requireRole("admin");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0 || file.size > 3_900_000) settings("badunits");
  const lines = (await (file as File).text()).split(/\r?\n/).filter((l) => l.trim());
  const split = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, "").replace(/^"|"$/g, "").replace(/""/g, '"').trim());
  const head = split(lines[0] ?? "").map((h) => h.toLowerCase());
  const col = (...names: RegExp[]) => head.findIndex((h) => names.some((n) => n.test(h)));
  const iCode = col(/^(pu[ _]?)?code$/, /polling.?unit.?code/, /delimitation/, /^full_code$/);
  const iLat = col(/^lat(itude)?$/), iLng = col(/^(lng|lon|long|longitude)$/), iReg = col(/regist/, /voters/);
  if (iCode < 0 || (iLat < 0 && iLng < 0 && iReg < 0)) settings("badunits");
  const num = (v: string | undefined) => (v && v.trim() !== "" && Number.isFinite(Number(v.replace(/,/g, ""))) ? Number(v.replace(/,/g, "")) : null);
  const rows = new Map<string, { lga: string; ward: number; unit: number; lat: number | null; lng: number | null; registered: number | null }>();
  for (const line of lines.slice(1)) {
    const c = split(line);
    const at = parseCode(c[iCode] ?? "");
    if (!at) continue;
    const lat = iLat >= 0 ? num(c[iLat]) : null, lng = iLng >= 0 ? num(c[iLng]) : null, reg = iReg >= 0 ? num(c[iReg]) : null;
    rows.set(`${at.lga}|${at.ward}|${at.unit}`, {
      ...at,
      lat: lat != null && Math.abs(lat) <= 90 ? lat : null,
      lng: lng != null && Math.abs(lng) <= 180 ? lng : null,
      registered: reg != null && reg >= 0 && Number.isInteger(reg) ? reg : null,
    });
  }
  if (!rows.size) settings("badunits");
  const db = adminClient();
  const all = [...rows.values()];
  for (let i = 0; i < all.length; i += 500) {
    const { error } = await db.from("unit_info").upsert(all.slice(i, i + 500));
    if (error) settings("failed");
  }
  settings("units");
}

/** A candidate's photo, stored in the public candidate-photos bucket. Only names already saved can have a photo. */
export async function saveCandidatePhoto(form: FormData) {
  await requireRole("admin");
  const { election, contest } = race(form);
  const party = String(form.get("party") ?? "");
  const db = adminClient();
  const { data: row } = await db.from("candidates").select("photo_path").eq("election", election).eq("contest", contest).eq("party", party).maybeSingle();
  if (!row) candidatesPage(election, contest, "noname");
  const old = row!.photo_path as string | null;
  if (form.get("remove") === "yes") {
    if (old) await db.storage.from("candidate-photos").remove([old]);
    const { error } = await db.from("candidates").update({ photo_path: null }).eq("election", election).eq("contest", contest).eq("party", party);
    candidatesPage(election, contest, error ? "failed" : "photoremoved");
  }
  const file = form.get("photo");
  const types: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  if (!(file instanceof File) || !types[file.type] || file.size === 0 || file.size > 2_000_000) candidatesPage(election, contest, "badphoto");
  const f = file as File;
  const path = `${election}/${crypto.randomUUID()}.${types[f.type]}`;
  const up = await db.storage.from("candidate-photos").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type });
  if (up.error) candidatesPage(election, contest, "failed");
  const { error } = await db.from("candidates").update({ photo_path: path }).eq("election", election).eq("contest", contest).eq("party", party);
  if (!error && old) await db.storage.from("candidate-photos").remove([old]);
  candidatesPage(election, contest, error ? "failed" : "photo");
}

/* Election timetable (public home page) */

export async function saveTimetable(form: FormData) {
  await requireRole("admin");
  const db = adminClient();
  const ids = form.getAll("id").map(String);
  const rows: { id?: number; title: string; day: string; note: string; is_poll: boolean; updated_at: string }[] = [];
  const drop: number[] = [];
  const now = new Date().toISOString();
  for (const key of [...ids, "new"]) {
    const title = text(form.get(`t-${key}`), 120), day = String(form.get(`d-${key}`) ?? ""), note = text(form.get(`n-${key}`), 200);
    if (key !== "new" && form.get(`x-${key}`) === "yes") { drop.push(Number(key)); continue; }
    if (key === "new" && !title && !day) continue;
    if (title.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day))) settings("badtimetable");
    rows.push({ ...(key === "new" ? {} : { id: Number(key) }), title, day, note, is_poll: form.get(`p-${key}`) === "yes", updated_at: now });
  }
  const old = rows.filter((r) => r.id), fresh = rows.filter((r) => !r.id);
  const results = await Promise.all([
    old.length ? db.from("timetable").upsert(old) : { error: null },
    fresh.length ? db.from("timetable").insert(fresh) : { error: null },
    drop.length ? db.from("timetable").delete().in("id", drop) : { error: null },
  ]);
  settings(results.some((r) => r.error) ? "failed" : "timetable");
}

/** For Ankpa, Dekina, Lokoja and Okene: which assembly seat each ward belongs to. */
export async function saveSeatWards(form: FormData) {
  await requireRole("admin");
  const keep: { lga: string; ward: number; part: number }[] = [];
  const clear: { lga: string; ward: number }[] = [];
  for (const lga of Object.keys(SPLIT_LGAS)) {
    for (let ward = 1; ward <= (WARDS[lga] ?? 0); ward++) {
      const v = Number(form.get(`s-${lga}-${ward}`));
      if (v === 1 || v === 2) keep.push({ lga, ward, part: v }); else clear.push({ lga, ward });
    }
  }
  const db = adminClient();
  const saved = keep.length ? await db.from("assembly_wards").upsert(keep) : { error: null };
  const removed = await Promise.all(Object.keys(SPLIT_LGAS).map((lga) => {
    const wards = clear.filter((c) => c.lga === lga).map((c) => c.ward);
    return wards.length ? db.from("assembly_wards").delete().eq("lga", lga).in("ward", wards) : Promise.resolve({ error: null });
  }));
  settings(saved.error || removed.some((r) => r.error) ? "failed" : "seats");
}

/* Privacy clean-up (NDPA 2023): delete sheet photos and agents' locations entered before a date. Figures and decisions stay. */

export async function purgeMedia(form: FormData) {
  const me = await requireRole("admin");
  const day = String(form.get("before") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || form.get("confirm") !== "DELETE") settings("badpurge");
  const before = `${day}T00:00:00+01:00`;
  const db = adminClient();
  let photos = 0, locations = 0;
  for (const table of ["reports", "unit_reports"] as const) {
    // Photos: remove the files, then the links to them, a batch at a time.
    for (;;) {
      const { data, error } = await db.from(table).select("id, sheet_path").lt("entered_at", before).not("sheet_path", "is", null).limit(500);
      if (error) { if (table === "unit_reports") break; settings("failed"); }
      if (!data?.length) break;
      const paths = data.map((r) => r.sheet_path as string);
      const removed = await db.storage.from("sheets").remove(paths);
      if (removed.error) settings("failed");
      const { error: upd } = await db.from(table).update({ sheet_path: null }).in("id", data.map((r) => r.id));
      if (upd) settings("failed");
      photos += data.length;
    }
  }
  const loc = await db.from("unit_reports").update({ lat: null, lng: null, accuracy_m: null }, { count: "exact" })
    .lt("entered_at", before).not("lat", "is", null);
  locations = loc.count ?? 0;
  await db.from("privacy_log").insert({ action: "photos and locations deleted", before_day: day, photos, locations, by_user: me.id });
  settings("purged");
}
