import { getProfile } from "@/lib/auth";
import Shell from "../Shell";
import { changePassword } from "./actions";

const MESSAGES: Record<string, string> = {
  changed: "Password changed.",
  nomatch: "The two new passwords are different.",
  same: "The new password must be different from the current one.",
  wrong: "Your current password is wrong.",
  failed: "Could not change the password. Try again.",
};

export default async function Account({ searchParams }: { searchParams: Promise<{ msg?: string; why?: string; first?: string }> }) {
  const me = await getProfile({ passwordPage: true });
  const { msg, why } = await searchParams;
  const text = msg === "rule" ? why : msg ? MESSAGES[msg] : "";
  const body = (
    <>
      {me.mustChange && (
        <div className="card">
          <b>Choose your own password to continue.</b>
          <p className="mut">The password the admin gave you is easy to guess. You cannot use the desk until you replace it.</p>
        </div>
      )}
      <form action={changePassword} className="card">
        <h2>Change password</h2>
        <input type="hidden" name="username" value={me.email} autoComplete="username" />
        <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
        <label>New password<input name="next" type="password" autoComplete="new-password" minLength={10} maxLength={72} required /></label>
        <label>New password again<input name="again" type="password" autoComplete="new-password" minLength={10} maxLength={72} required /></label>
        <p className="mut">At least 10 characters. Not your name, and not the password the admin gave you.</p>
        <button className="pri">Change password</button>
        {text && <p role="alert" className={msg === "changed" ? "ok" : "bad"}>{text}</p>}
      </form>
    </>
  );
  // A user who must change their password sees only this form, without the menu.
  return me.mustChange ? <main className="solo"><h1 style={{ marginBottom: 16 }}>Kogi Election Desk</h1>{body}</main> : <Shell me={me} title="My account"><div className="narrow">{body}</div></Shell>;
}
