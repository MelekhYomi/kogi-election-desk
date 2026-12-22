import NavLink from "./NavLink";
import { ROLES, type Role } from "@/lib/roles";
import Link from "next/link";
import { userClient } from "@/lib/supabase";
import { signOut } from "./actions";

const DASH = ["/client", "Dashboard"], CMP = ["/compare", "Compare"], NAT = ["/national", "National"];
const ENTER = ["/agent", "Enter"], IREV = ["/irev", "IReV entry"], APPROVE = ["/supervisor", "Approvals"];
const NAV: Record<Role, string[][]> = {
  admin: [["/admin", "Admin"], ENTER, APPROVE, IREV, DASH, CMP, NAT],
  supervisor: [APPROVE, DASH, CMP, NAT, IREV],
  agent: [ENTER, IREV],
  client: [DASH, CMP, NAT],
};

export default async function Shell({ me, title, children }: { me: { name: string; role: Role }; title: string; children: React.ReactNode }) {
  // Admins see password requests on every screen, not only on the Users page.
  let asked = 0;
  if (me.role === "admin") {
    const { count } = await (await userClient()).from("profiles")
      .select("id", { count: "exact", head: true }).not("reset_requested_at", "is", null).eq("active", true);
    asked = count ?? 0;
  }
  return (
    <>
      <div className="row">
        <div><b>Kogi Election Desk</b><div className="mut">{me.name || "User"} · {ROLES[me.role]}</div></div>
        <span className="row"><Link href="/account">My account</Link><form action={signOut}><button>Sign out</button></form></span>
      </div>
      <nav className="tabs">{NAV[me.role].map(([href, label]) => <NavLink key={href} href={href} label={label} />)}</nav>
      {asked > 0 && (
        <p className="alert card" role="alert">
          {asked} {asked === 1 ? "user is" : "users are"} waiting for a password reset. <Link href="/admin">Open Users</Link>
        </p>
      )}
      <h1>{title}</h1>
      {children}
    </>
  );
}
