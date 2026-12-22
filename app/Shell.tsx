import NavLink from "./NavLink";
import { ROLES, type Role } from "@/lib/roles";
import { signOut } from "./actions";

const DASH = ["/client", "Dashboard"];
const NAV: Record<Role, string[][]> = {
  admin: [["/admin", "Users"], ["/agent", "Enter"], ["/supervisor", "Approvals"], DASH],
  supervisor: [["/supervisor", "Approvals"], DASH],
  agent: [],
  client: [],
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
