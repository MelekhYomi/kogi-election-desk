import NavLink from "./NavLink";
import { ROLES, type Role } from "@/lib/roles";
import { signOut } from "./actions";

const DASH = ["/client", "Dashboard"], CMP = ["/compare", "Compare"], NAT = ["/national", "National"];
const ENTER = ["/agent", "Enter"], IREV = ["/irev", "IReV entry"], APPROVE = ["/supervisor", "Approvals"];
const NAV: Record<Role, string[][]> = {
  admin: [["/admin", "Users"], ENTER, APPROVE, IREV, DASH, CMP, NAT],
  supervisor: [APPROVE, DASH, CMP, NAT, IREV],
  agent: [ENTER, IREV],
  client: [DASH, CMP, NAT],
};

export default function Shell({ me, title, children }: { me: { name: string; role: Role }; title: string; children: React.ReactNode }) {
  return (
    <>
      <div className="row">
        <div><b>Kogi Election Desk</b><div className="mut">{me.name || "User"} · {ROLES[me.role]}</div></div>
        <form action={signOut}><button>Sign out</button></form>
      </div>
      <nav className="tabs">{NAV[me.role].map(([href, label]) => <NavLink key={href} href={href} label={label} />)}</nav>
      <h1>{title}</h1>
      {children}
    </>
  );
}
