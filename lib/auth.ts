import { redirect } from "next/navigation";
import { configured } from "./env";
import { userClient } from "./supabase";
import { isRole, type Role } from "./roles";

/** The signed-in user. Until they replace their first password, every page except /account sends them there. */
export async function getProfile(opts: { passwordPage?: boolean } = {}) {
  if (!configured) redirect("/setup");
  const db = await userClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await db.from("profiles")
    .select("full_name, first_name, surname, role, active, must_change_password").eq("id", user.id).single();
  if (!data?.active || !isRole(data.role)) redirect("/login?error=noaccess");
  if (data.must_change_password && !opts.passwordPage) redirect("/account?first=1");
  return {
    id: user.id, email: user.email ?? "", name: data.full_name as string, role: data.role as Role,
    first: (data.first_name as string) ?? "", surname: (data.surname as string) ?? "", mustChange: Boolean(data.must_change_password),
  };
}

export async function requireRole(...allowed: Role[]) {
  const me = await getProfile();
  if (!allowed.includes(me.role)) redirect(`/${me.role}`);
  return me;
}
