"use server";
import { redirect } from "next/navigation";
import { adminClient, userClient } from "@/lib/supabase";

export async function signIn(form: FormData) {
  const db = await userClient();
  const { error } = await db.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) redirect("/login?error=bad");
  redirect("/desk");
}

export async function signOut() {
  const db = await userClient();
  await db.auth.signOut();
  redirect("/login");
}

/**
 * "Forgot password": flags the account so admins see it on their screens. It always gives the same answer,
 * so nobody can use it to find out which emails have accounts.
 */
export async function requestReset(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (email.includes("@") && email.length <= 200) {
    try {
      const db = adminClient();
      const { data } = await db.auth.admin.listUsers({ perPage: 1000 });
      const user = data?.users.find((u) => u.email?.toLowerCase() === email);
      if (user) await db.from("profiles").update({ reset_requested_at: new Date().toISOString() }).eq("id", user.id).eq("active", true);
    } catch {
      // Same answer either way.
    }
  }
  redirect("/login?sent=1");
}
