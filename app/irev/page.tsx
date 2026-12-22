import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import Shell from "../Shell";
import { SheetForm, StateForm } from "./Forms";
import { aiReady } from "@/lib/ai";

export default async function Page() {
  const me = await requireRole("agent", "supervisor", "admin");
  const db = await userClient();
  const [parties, priority] = await Promise.all([
    db.from("parties").select("code").eq("active", true).order("code"),
    db.from("priority_lgas").select("lga").order("lga"),
  ]);
  const codes = (parties.data ?? []).map((p) => p.code as string);
  return (
    <Shell me={me} title="IReV entry">
      {codes.length === 0
        ? <div className="card">{parties.error ? "Could not load the party list. Reload the page." : "No parties yet. Ask your admin to add them."}</div>
        : <div className="halves"><SheetForm parties={codes} ai={await aiReady()} priority={(priority.data ?? []).map((p) => p.lga as string)} />{me.role !== "agent" && <StateForm parties={codes} />}</div>}
    </Shell>
  );
}
