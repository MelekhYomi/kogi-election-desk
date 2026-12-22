import { requireRole } from "@/lib/auth";
import Shell from "../Shell";

export default async function Page() {
  const me = await requireRole("client", "supervisor", "admin");
  return (
    <Shell me={me} title="Dashboard">
      <div className="card">The live dashboard will appear here.</div>
    </Shell>
  );
}
