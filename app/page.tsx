import Link from "next/link";
import { redirect } from "next/navigation";
import { configured } from "@/lib/env";
import { userClient } from "@/lib/supabase";
import { SENATE_DISTRICTS, CONSTITUENCIES, WARDS } from "@/lib/kogi";
import { TOTAL_UNITS } from "@/lib/units";
import { lagosToday, longDate, status, type Event } from "@/lib/timetable";
import Countdown from "./Countdown";

export const dynamic = "force-dynamic";

/** Public home page: what the desk covers and the election timetable. Results stay behind sign-in. */
export default async function Home() {
  if (!configured) redirect("/setup");
  const db = await userClient();
  const [{ data: { user } }, timetable] = await Promise.all([db.auth.getUser(), db.from("timetable").select("*").order("day")]);
  const role = user ? (await db.from("profiles").select("role, active").eq("id", user.id).maybeSingle()).data : null;
  const today = lagosToday();
  const events = (timetable.data ?? []) as Event[];
  const next = events.find((e) => e.is_poll && e.day >= today);
  const n = (v: number) => v.toLocaleString("en-NG");
  const facts: [string, string][] = [
    [n(Object.keys(WARDS).length), "local governments"],
    [n(Object.values(WARDS).reduce((a, b) => a + b, 0)), "wards"],
    [n(TOTAL_UNITS), "polling units"],
    [String(Object.keys(SENATE_DISTRICTS).length), "senatorial districts"],
    [String(Object.keys(CONSTITUENCIES).length), "federal constituencies"],
  ];

  return (
    <main className="home">
      <header className="home-top">
        <b>Kogi Election Desk</b>
        {role?.active ? <Link className="btn" href="/desk">Open my desk</Link> : <Link className="btn pri-link" href="/login">Sign in</Link>}
      </header>

      <section className="hero">
        <p className="eyebrow">Kogi State · 2027 general election</p>
        <h1>Polling unit results, checked and counted as they come in.</h1>
        <p className="lede">
          Field agents send each unit&apos;s figures with a photo of the result sheet and their location. Supervisors check them
          against the sheet, INEC&apos;s register and IReV before anything is counted.
        </p>
        {next && (
          <div className="next card">
            <div className="mut">Next polling day · {longDate(next.day)}</div>
            <h2>{next.title}</h2>
            <Countdown day={next.day} />
          </div>
        )}
      </section>

      <section className="facts" aria-label="What the desk covers">
        {facts.map(([v, l]) => <div key={l}><b>{v}</b><span>{l}</span></div>)}
      </section>

      <section className="card timetable" aria-labelledby="tt">
        <h2 id="tt">Election timetable</h2>
        {timetable.error && <p className="mut">The timetable is not available just now.</p>}
        <ol>
          {events.map((e) => {
            const s = status(e.day, today);
            return (
              <li key={e.id} className={`${s.kind}${e.is_poll ? " poll" : ""}`}>
                <time dateTime={e.day}>{longDate(e.day)}</time>
                <span><b>{e.title}</b>{e.note && <><br /><span className="mut">{e.note}</span></>}</span>
                <span className={`tag ${s.kind === "held" ? "mut" : s.kind === "today" ? "ok" : ""}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>
        <p className="mut">From INEC&apos;s published timetable. INEC&apos;s own notices take precedence.</p>
      </section>

      <footer className="mut home-foot">
        Unofficial. Only INEC declares results. Results are shared only with signed-in users.
        Accounts are created by the admin. <Link href="/privacy">Privacy notice</Link>
      </footer>
    </main>
  );
}
