import { requireRole } from "@/lib/auth";
import Shell from "../Shell";

export default async function Page() {
  const me = await requireRole("agent", "admin");
  return (
    <Shell me={me} title="Enter results">
      <div className="card">The entry screen with result sheet photo comes next.</div>
    </Shell>
  );
}
