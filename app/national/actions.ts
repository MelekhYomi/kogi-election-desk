"use server";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";

const MAX = { senate: 109, reps: 360 } as const;

export async function saveSeats(form: FormData) {
  const me = await requireRole("supervisor", "admin");
  const election = form.get("election");
  if (election !== "senate" && election !== "reps") redirect("/national");
  const back = (msg: string): never => redirect(`/national?e=${election}&msg=${msg}`);
  const source = String(form.get("source") ?? "").trim().slice(0, 200);
  const { data: parties } = await (await userClient()).from("parties").select("code").eq("active", true);
  const seats: Record<string, number> = {};
  for (const { code } of parties ?? []) {
    const raw = String(form.get(`s-${code}`) ?? "0").trim() || "0";
    if (!/^[0-9]{1,3}$/.test(raw)) back("bad");
    if (Number(raw) > 0) seats[code] = Number(raw);
  }
  if (!source) back("bad");
  if (Object.values(seats).reduce((a, b) => a + b, 0) > MAX[election as "senate" | "reps"]) back("toomany");
  const { error } = await adminClient().from("seat_totals")
    .upsert({ election, seats, source, entered_by: me.id, entered_at: new Date().toISOString() });
  back(error ? "failed" : "saved");
}
