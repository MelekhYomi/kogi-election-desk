import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { ROLES } from "@/lib/roles";
import AssignPicker from "./AssignPicker";
import Shell from "../Shell";
import AdminTabs from "./AdminTabs";
import { createUser, resetPassword, updateUser } from "./actions";

const MESSAGES: Record<string, [string, boolean]> = {
  created: ["User created. Their first password is @FirstName!Surname (for example @Abayomi!Dele). Tell them by phone or in person; they must change it when they first sign in.", true],
  saved: ["Changes saved.", true],
  reset: ["Password reset to @FirstName!Surname. Tell the user; they must choose a new one when they sign in.", true],
  invalid: ["Fill in first name, surname, email and role.", false],
  badphone: ["Enter a phone number with 7 to 15 digits, e.g. 08031234567 or +2348031234567.", false],
  noname: ["Add the user's first name and surname first, then reset.", false],
  failed: ["That did not work. The email may already be in use.", false],
  self: ["You cannot change your own role or access.", false],
};

const roleOptions = Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const when = (v: string) => new Date(v).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

type User = {
  id: string; full_name: string; first_name: string; surname: string; phone: string; assignment: string;
  role: string; active: boolean; must_change_password: boolean; reset_requested_at: string | null;
  assigned_lga?: string; assigned_ward?: number | null; assigned_unit?: number | null;
};

export default async function Admin({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requireRole("admin");
  const { msg } = await searchParams;
  const db = await userClient();
  const [{ data }, auth] = await Promise.all([
    db.from("profiles").select("*").order("created_at"),
    adminClient().auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const users = (data ?? []) as User[];
  const emails = new Map((auth.data?.users ?? []).map((u) => [u.id, u.email ?? ""]));
  const asked = users.filter((u) => u.reset_requested_at && u.active);
  const firstPassword = users.filter((u) => u.must_change_password && u.active);

  return (
    <Shell me={me} title="Users">
      <AdminTabs here="" msg={msg} messages={MESSAGES} />
      {asked.length > 0 && (
        <div className="card alert" role="alert">
          <b>{asked.length} {asked.length === 1 ? "user has" : "users have"} asked for a new password</b>
          {asked.map((u) => (
            <form key={u.id} action={resetPassword} className="row">
              <span>{u.full_name} · {u.phone || "no phone"} <span className="mut">· asked {when(u.reset_requested_at!)}</span></span>
              <input type="hidden" name="id" value={u.id} />
              <button>Reset password</button>
            </form>
          ))}
          <p className="mut">Call the person on their phone number to confirm it is them before you reset.</p>
        </div>
      )}
      {firstPassword.length > 0 && (
        <div className="card mut">
          Still on the password you gave them: {firstPassword.map((u) => u.full_name).join(", ")}. They choose their own when they next sign in.
        </div>
      )}
      <div className="halves">
      <div>
      <div className="card mut">
        Nobody can sign themselves up. You create each account here; their first password is @FirstName!Surname,
        and they must replace it when they first sign in. Disable an account to block it at once; its entries stay in the records.
      </div>
      </div>
      <form action={createUser} className="card">
        <h2>Add a user</h2>
        <div className="grid">
          <label>First name<input name="first" required maxLength={60} autoComplete="off" /></label>
          <label>Surname<input name="surname" required maxLength={60} autoComplete="off" /></label>
          <label>Phone number<input name="phone" type="tel" required placeholder="08031234567" autoComplete="off" /></label>
          <label>Email<input name="email" type="email" required autoComplete="off" /></label>
          <label>Role<select name="role" defaultValue="agent">{roleOptions}</select></label>
          <label>Desk or note (optional)<input name="assignment" maxLength={80} placeholder="e.g. Kogi East desk" /></label>
        </div>
        <AssignPicker />
        <p className="mut">First password: @FirstName!Surname, e.g. @Abayomi!Dele.</p>
        <button className="pri">Create user</button>
      </form>
      </div>
      <h2 style={{ marginTop: 8 }}>Users ({users.length})</h2>
      <div className="cards">
      {users.map((u) => (
        <div key={`${u.id}-${u.role}-${u.active}-${u.phone}`} className="card">
          <form action={updateUser}>
            <div className="row">
              <b>{u.full_name || "Unnamed"}{u.id === me.id && <span className="mut"> (you)</span>}</b>
              <span className={u.active ? "ok" : "bad"}>{u.active ? (u.must_change_password ? "Active · first password" : "Active") : "Disabled"}</span>
            </div>
            <div className="mut">{emails.get(u.id) || "no email"}</div>
            <input type="hidden" name="id" value={u.id} />
            <div className="grid">
              <label>First name<input name="first" defaultValue={u.first_name} required maxLength={60} /></label>
              <label>Surname<input name="surname" defaultValue={u.surname} required maxLength={60} /></label>
              <label>Phone<input name="phone" type="tel" defaultValue={u.phone} required /></label>
              <label>Desk or note<input name="assignment" defaultValue={u.assignment} maxLength={80} /></label>
              <label>Role<select name="role" defaultValue={u.role} disabled={u.id === me.id}>{roleOptions}</select></label>
              <label>Access<select name="active" defaultValue={u.active ? "yes" : "no"} disabled={u.id === me.id}><option value="yes">Active</option><option value="no">Disabled</option></select></label>
            </div>
            {u.role === "field" && <AssignPicker lga={u.assigned_lga} ward={u.assigned_ward} unit={u.assigned_unit} />}
            {u.id === me.id && <><input type="hidden" name="role" value={u.role} /><input type="hidden" name="active" value="yes" /></>}
            <div className="row">
              <button>Save</button>
              {u.id !== me.id && <button formAction={resetPassword}>Reset password</button>}
            </div>
          </form>
        </div>
      ))}
      </div>
    </Shell>
  );
}
