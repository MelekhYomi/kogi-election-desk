import { redirect } from "next/navigation";
import { configured } from "@/lib/env";
import { requestReset, signIn, signOut } from "../actions";

const ERRORS: Record<string, string> = {
  bad: "Wrong email or password.",
  noaccess: "This account has no access. Ask your admin.",
};

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string; forgot?: string; sent?: string }> }) {
  if (!configured) redirect("/setup");
  const { error, forgot, sent } = await searchParams;
  return (
    <main className="solo">
      <h1>Kogi Election Desk</h1>
      <form action={signIn} className="card">
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="pri">Sign in</button>
        {error && <p className="bad" role="alert">{ERRORS[error] ?? "Could not sign in."}</p>}
      </form>
      {error === "noaccess" && <form action={signOut}><button>Sign out</button></form>}
      {sent && <p className="ok card" role="status">Your request has gone to the admin. They will give you a new password, by phone or in person.</p>}
      {forgot && !sent ? (
        <form action={requestReset} className="card">
          <h2>Forgot your password?</h2>
          <p className="mut">Enter your email. The admin will see your request and reset your password.</p>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <button>Ask the admin for a new password</button>
        </form>
      ) : !sent && <p><a href="/login?forgot=1">Forgot your password?</a></p>}
      <p className="mut">Accounts are created by the admin. Results shown here are unofficial. <a href="/privacy">Privacy notice</a></p>
    </main>
  );
}
