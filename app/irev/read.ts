"use server";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { aiReady, readFigures, type Sheet } from "@/lib/ai";

const TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

/** Reads an uploaded sheet to pre-fill the form. Nothing is saved until a person checks and presses Save. */
export async function readUpload(form: FormData): Promise<{ sheet?: Sheet; error?: string }> {
  await requireRole("agent", "supervisor", "admin");
  const file = form.get("file");
  if (!(await aiReady())) return { error: "AI reading is not set up yet." };
  if (!(file instanceof File) || !TYPES.includes(file.type) || file.size > 3_500_000) {
    return { error: "Choose a photo or a PDF under 3.5 MB." };
  }
  const db = await userClient();
  const { data } = await db.from("parties").select("code").eq("active", true).order("code");
  if (!data?.length) return { error: "No parties are set up." };
  try {
    return { sheet: await readFigures([{ mime: file.type, data: Buffer.from(await file.arrayBuffer()) }], data.map((p) => p.code as string)) };
  } catch (e) {
    console.error(e);
    return { error: "The AI could not read it just now. Type the figures in." };
  }
}
