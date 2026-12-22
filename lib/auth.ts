import { redirect } from "next/navigation";
import { configured } from "./env";
import { userClient } from "./supabase";
import { isRole, type Role } from "./roles";

export async function getProfile() {
  if (!configured) redirect("/setup");
  const db = await userClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data } = await db.from("profiles").select("full_name, role, active").eq("id", user.id).single();
  if (!data?.active || !isRole(data.role)) redirect("/login?error=noaccess");
  return { id: user.id, name: data.full_name as string, role: data.role as Role };
}

export async function requireRole(...allowed: Role[]) {
  const me = await getProfile();
  if (!allowed.includes(me.role)) redirect(`/${me.role}`);
  return me;
}
