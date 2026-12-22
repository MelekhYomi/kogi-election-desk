import { ROLES, type Role } from "@/lib/roles";
import { signOut } from "./actions";

export default function Shell({ me, title, children }: { me: { name: string; role: Role }; title: string; children: React.ReactNode }) {
  return (
    <>
      <div className="row">
        <div><b>Kogi Election Desk</b><div className="mut">{me.name || "User"} · {ROLES[me.role]}</div></div>
        <form action={signOut}><button>Sign out</button></form>
      </div>
      <h1>{title}</h1>
      {children}
    </>
  );
}
