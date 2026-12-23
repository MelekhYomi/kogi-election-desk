import Link from "next/link";
import NavLink from "./NavLink";
import SideToggle from "./SideToggle";
import { ROLES, type Role } from "@/lib/roles";
import { userClient } from "@/lib/supabase";
import { signOut } from "./actions";
import { getSettings } from "@/lib/settings";

type Item = [href: string, label: string, sub?: boolean];
const REPORT: Item = ["/client", "Results report"], CMP: Item = ["/compare", "Field vs IReV"], NAT: Item = ["/national", "National picture"];
const ENTER: Item = ["/agent", "Enter results"], IREV: Item = ["/irev", "IReV entry"], APPROVE: Item = ["/supervisor", "Approvals"];
const SIT: Item = ["/situation", "Situation room"];
const FEED: Item = ["/activity", "Activity"], UNITS: Item = ["/field", "Polling unit results"];
const ADMIN: Item[] = [["/admin", "Users", true], ["/admin/parties", "Parties", true], ["/admin/candidates", "Candidates", true], ["/admin/settings", "Settings", true]];

/** The side menu, grouped by what each role does. */
const NAV: Record<Role, [group: string, items: Item[]][]> = {
  admin: [["Results", [SIT, REPORT, CMP, NAT]], ["Desk work", [ENTER, UNITS, APPROVE, IREV, FEED]], ["Admin", ADMIN]],
  supervisor: [["Desk work", [APPROVE, IREV, FEED]], ["Results", [SIT, REPORT, CMP, NAT]]],
  agent: [["Desk work", [ENTER, UNITS, IREV]]],
  client: [["Results", [SIT, REPORT, CMP, NAT]]],
  field: [["Report", [["/field", "Send results"]]]],
};

export default async function Shell({ me, title, actions, children }: {
  me: { name: string; role: Role }; title: string; actions?: React.ReactNode; children: React.ReactNode;
}) {
  // Admins see password requests on every screen, not only on the Users page.
  let asked = 0;
  const db = await userClient();
  // The State House of Assembly page appears under Results only when the admin has switched it on.
  const assembly = me.role !== "agent" && me.role !== "field" && (await getSettings(db)).state_assembly;
  if (me.role === "admin") {
    const { count } = await db.from("profiles")
      .select("id", { count: "exact", head: true }).not("reset_requested_at", "is", null).eq("active", true);
    asked = count ?? 0;
  }
  return (
    <div className="app">
      <aside className="side">
        <div>
          <div className="brand">Kogi Election Desk</div>
          <div className="who">{me.name || "User"} · {ROLES[me.role]}</div>
        </div>
        <nav aria-label="Screens">
          {NAV[me.role].map(([group, items]) => (
            <div key={group} style={{ display: "contents" }}>
              <div className="group">{group}</div>
              {(group === "Results" && assembly ? [...items, ["/assembly", "State Assembly"] as Item] : items).map(([href, label, sub]) => <NavLink key={href} href={href} label={label} sub={sub} exact={href === "/admin"} />)}
            </div>
          ))}
        </nav>
        <div className="foot">
          <Link href="/account">My account</Link>
          <form action={signOut}><button>Sign out</button></form>
        </div>
      </aside>
      <main className="content">
        {asked > 0 && (
          <p className="alert card" role="alert">
            {asked} {asked === 1 ? "user is" : "users are"} waiting for a password reset. <Link href="/admin">Open Users</Link>
          </p>
        )}
        <div className="top"><div className="row" style={{ alignItems: "center", gap: 12 }}><SideToggle /><h1>{title}</h1></div>{actions}</div>
        {children}
      </main>
    </div>
  );
}
