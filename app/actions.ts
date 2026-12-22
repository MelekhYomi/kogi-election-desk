"use server";
import { redirect } from "next/navigation";
import { userClient } from "@/lib/supabase";

export async function signIn(form: FormData) {
  const db = await userClient();
  const { error } = await db.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) redirect("/login?error=bad");
  redirect("/");
}

export async function signOut() {
  const db = await userClient();
  await db.auth.signOut();
  redirect("/login");
}
