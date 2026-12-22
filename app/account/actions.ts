"use server";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { getProfile } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/env";
import { passwordProblem } from "@/lib/accounts";

const back = (msg: string, first: boolean): never => redirect(`/account?msg=${msg}${first ? "&first=1" : ""}`);

export async function changePassword(form: FormData) {
  const me = await getProfile({ passwordPage: true });
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next !== String(form.get("again") ?? "")) back("nomatch", me.mustChange);
  if (next === current) back("same", me.mustChange);
  const problem = passwordProblem(next, me.first, me.surname);
  if (problem) redirect(`/account?msg=rule&why=${encodeURIComponent(problem)}${me.mustChange ? "&first=1" : ""}`);

  // Check the current password on a separate client, so a wrong guess cannot disturb this session.
  const check = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { error: wrong } = await check.auth.signInWithPassword({ email: me.email, password: current });
  if (wrong) back("wrong", me.mustChange);

  const { error } = await (await userClient()).auth.updateUser({ password: next });
  if (error) back("failed", me.mustChange);
  await adminClient().from("profiles")
    .update({ must_change_password: false, password_changed_at: new Date().toISOString(), reset_requested_at: null })
    .eq("id", me.id);
  redirect(me.mustChange ? `/${me.role}` : "/account?msg=changed");
}
