"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { WARDS } from "@/lib/kogi";

const CODES = ["CHANGED", "OWN_ENTRY", "NO_REASON"];

export async function review(form: FormData) {
  await requireRole("supervisor", "admin");
  const lga = String(form.get("lga") ?? "");
  const to = form.get("to") === "approved" ? "approved" : "returned";
  const db = await userClient();
  const { error } = await db.rpc("review_report", {
    p_id: Number(form.get("id")), p_from: String(form.get("from")), p_to: to,
    p_reason: String(form.get("reason") ?? ""),
  });
  const msg = !error ? to : CODES.includes(error.message) ? error.message : "failed";
  redirect(`/supervisor?msg=${msg}${Object.hasOwn(WARDS, lga) ? `&lga=${encodeURIComponent(lga)}` : ""}`);
}

export async function reviewUnit(form: FormData) {
  await requireRole("supervisor", "admin");
  const lga = String(form.get("lga") ?? "");
  const to = form.get("to") === "approved" ? "approved" : "returned";
  const db = await userClient();
  const { error } = await db.rpc("review_unit_report", {
    p_id: Number(form.get("id")), p_from: String(form.get("from")), p_to: to,
    p_reason: String(form.get("reason") ?? ""),
  });
  const msg = !error ? to : CODES.includes(error.message) ? error.message : "failed";
  redirect(`/supervisor?kind=units&msg=${msg}${Object.hasOwn(WARDS, lga) ? `&lga=${encodeURIComponent(lga)}` : ""}`);
}
