import { requireRole } from "@/lib/auth";
import Shell from "../Shell";

export default async function Page() {
  const me = await requireRole("supervisor", "admin");
  return (
    <Shell me={me} title="Approvals">
      <div className="card">The approval queue will appear here.</div>
    </Shell>
  );
}
