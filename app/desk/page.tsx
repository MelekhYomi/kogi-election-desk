import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";

/** After sign-in: each role's own desk (or the password screen on first sign-in). */
export default async function Desk() {
  redirect(`/${(await getProfile()).role}`);
}
