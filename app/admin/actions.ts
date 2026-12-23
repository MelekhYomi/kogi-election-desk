"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient } from "@/lib/supabase";
import { isRole } from "@/lib/roles";
import { cleanPhone, defaultPassword, phoneOk } from "@/lib/accounts";
import { contests, ELECTIONS, WARDS, type Election } from "@/lib/kogi";
import { DEFAULT_MODEL, testConnection, type Provider } from "@/lib/ai";

const go = (page: string, msg: string): never => redirect(`/admin${page}?msg=${msg}`);
const back = (msg: string): never => go("", msg);

const text = (v: unknown, max = 60) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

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
  const election = String(form.get("e") ?? "") as Election;
  const contest = String(form.get("c") ?? "");
  if (!Object.hasOwn(ELECTIONS, election) || !Object.hasOwn(contests(election), contest)) redirect("/admin/candidates?msg=invalid");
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
