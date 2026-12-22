import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { ROLES } from "@/lib/roles";
import Shell from "../Shell";
import { createUser, updateUser } from "./actions";

const MESSAGES: Record<string, string> = {
  created: "User created.",
  saved: "Changes saved.",
  invalid: "Fill every field. Passwords need at least 10 characters.",
  failed: "That did not work. The email may already be in use.",
  self: "You cannot change your own role or access.",
};

const roleOptions = Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>);

export default async function Admin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requireRole("admin");
  const { msg } = await searchParams;
  const db = await userClient();
  const { data: users } = await db.from("profiles").select("id, full_name, role, active").order("created_at");

  return (
    <Shell me={me} title="Users">
      {msg && MESSAGES[msg] && <p role="status" className={msg === "created" || msg === "saved" ? "ok" : "bad"}>{MESSAGES[msg]}</p>}
      <form action={createUser} className="card">
        <h2>Add a user</h2>
        <label>Full name<input name="name" required /></label>
        <label>Email<input name="email" type="email" required /></label>
        <label>Temporary password<input name="password" type="text" minLength={10} autoComplete="off" required /></label>
        <label>Role<select name="role" defaultValue="agent">{roleOptions}</select></label>
        <button className="pri">Create user</button>
      </form>
      {users?.map((u) => (
        <form key={`${u.id}-${u.role}-${u.active}`} action={updateUser} className="card">
          <b>{u.full_name || "Unnamed"}</b>{u.id === me.id && <span className="mut"> (you)</span>}
          <input type="hidden" name="id" value={u.id} />
          <label>Role<select name="role" defaultValue={u.role}>{roleOptions}</select></label>
          <label>Access<select name="active" defaultValue={u.active ? "yes" : "no"}><option value="yes">Active</option><option value="no">Disabled</option></select></label>
          <button disabled={u.id === me.id}>Save</button>
        </form>
      ))}
    </Shell>
  );
}
