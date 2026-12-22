"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient } from "@/lib/supabase";
import { isRole } from "@/lib/roles";

const back = (msg: string): never => redirect(`/admin?msg=${msg}`);

export async function createUser(form: FormData) {
  await requireRole("admin");
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const role = form.get("role");
  if (!name || !email || password.length < 10 || !isRole(role)) back("invalid");

  const db = adminClient();
  const { data, error } = await db.auth.admin.createUser({
    email, password, email_confirm: true, user_metadata: { full_name: name },
  });
  if (error || !data.user) back("failed");
  const saved = await db.from("profiles").update({ full_name: name, role, active: true }).eq("id", data.user!.id);
  back(saved.error ? "failed" : "created");
}

export async function updateUser(form: FormData) {
  const me = await requireRole("admin");
  const id = String(form.get("id") ?? "");
  const role = form.get("role");
  const active = form.get("active") === "yes";
  if (!id || !isRole(role)) back("invalid");
  // Stops an admin locking everyone out by demoting or disabling themselves.
  if (id === me.id) back("self");
  const { error } = await adminClient().from("profiles").update({ role, active }).eq("id", id);
  back(error ? "failed" : "saved");
}

export async function saveParty(form: FormData) {
  await requireRole("admin");
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{1,8}$/.test(code)) back("badparty");
  const { error } = await adminClient().from("parties").upsert({ code, active: form.get("active") !== "no" });
  back(error ? "failed" : "saved");
}
