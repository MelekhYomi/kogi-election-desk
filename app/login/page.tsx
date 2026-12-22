import { redirect } from "next/navigation";
import { configured } from "@/lib/env";
import { signIn, signOut } from "../actions";

const ERRORS: Record<string, string> = {
  bad: "Wrong email or password.",
  noaccess: "This account has no access. Ask your admin.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!configured) redirect("/setup");
  const { error } = await searchParams;
  return (
    <>
      <h1>Kogi Election Desk</h1>
      <form action={signIn} className="card">
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="pri">Sign in</button>
        {error && <p className="bad" role="alert">{ERRORS[error] ?? "Could not sign in."}</p>}
      </form>
      {error === "noaccess" && <form action={signOut}><button>Sign out</button></form>}
      <p className="mut">Accounts are created by the admin. Results shown here are unofficial.</p>
    </>
  );
}
