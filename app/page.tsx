import Link from "next/link";
import { redirect } from "next/navigation";
import { configured } from "@/lib/env";
import { userClient } from "@/lib/supabase";
import { SENATE_DISTRICTS, CONSTITUENCIES, WARDS } from "@/lib/kogi";
import { TOTAL_UNITS, unitsInLga } from "@/lib/units";
import { lagosToday, longDate, status, type Event } from "@/lib/timetable";
import Countdown from "./Countdown";
import HeroMap from "./home/HeroMap";
import CountUp from "./home/CountUp";
import Flow from "./home/Flow";
import Reveal from "./home/Reveal";

export const dynamic = "force-dynamic";

const day = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Public home page: what the desk does, what it covers, and the election timetable. Results stay behind sign-in. */
export default async function Home() {
  if (!configured) redirect("/setup");
  const db = await userClient();
  const [{ data: { user } }, timetable] = await Promise.all([db.auth.getUser(), db.from("timetable").select("*").order("day")]);
  const signedIn = user ? Boolean((await db.from("profiles").select("active").eq("id", user.id).maybeSingle()).data?.active) : false;
  const today = lagosToday();
  const events = (timetable.data ?? []) as Event[];
  const next = events.find((e) => e.is_poll && e.day >= today);

  // How far along the timetable today is, for the filled line: whole steps passed plus the share of the current gap.
  const passed = events.filter((e) => e.day < today).length;
  let progress = 0;
  if (events.length > 1) {
    const a = events[passed - 1], b = events[passed];
    const part = a && b ? (Date.parse(`${today}T00:00:00Z`) - day(a.day)) / Math.max(1, day(b.day) - day(a.day)) : 0;
    progress = Math.min(1, Math.max(0, (Math.max(0, passed - 1) + (a && b ? part : passed ? 1 : 0)) / (events.length - 1)));
  }

  const district = (lga: string) => Object.entries(SENATE_DISTRICTS).find(([, l]) => l.includes(lga))?.[0] ?? "";
  const info = Object.fromEntries(Object.keys(WARDS).map((l) => [l, { district: district(l), wards: WARDS[l], units: unitsInLga(l) }]));
  const facts: [number, string][] = [
    [Object.keys(WARDS).length, "local governments"],
    [Object.values(WARDS).reduce((a, b) => a + b, 0), "wards"],
    [TOTAL_UNITS, "polling units"],
    [Object.keys(SENATE_DISTRICTS).length, "senatorial districts"],
    [Object.keys(CONSTITUENCIES).length, "federal constituencies"],
    [25, "state assembly seats"],
  ];

  return (
    <div className="landing">
      <Reveal />
      <header className="land-top">
        <div className="land-wrap">
          <Link href="/" className="land-brand"><span className="land-logo" aria-hidden="true" />Kogi Election Desk</Link>
          <nav aria-label="Home page">
            <a href="#how">How it works</a>
            <a href="#timetable">Timetable</a>
            <Link href="/privacy">Privacy</Link>
            {signedIn ? <Link className="land-cta" href="/desk">Open my desk</Link> : <Link className="land-cta" href="/login">Sign in</Link>}
          </nav>
        </div>
      </header>

      <section className="land-hero">
        <div className="land-wrap hero-grid">
          <div className="hero-copy">
            <p className="hero-chip"><span className="pulse" aria-hidden="true" />Kogi State · 2027 general election</p>
            <h1>Every polling unit. <span className="grad">Checked before it counts.</span></h1>
            <p className="hero-lede">
              Field agents send each unit&apos;s result with a photo of the sheet and their location. The desk checks it against the
              polling unit, INEC&apos;s register and IReV, and a second person approves it, before it reaches the results.
            </p>
            {next && (
              <div className="hero-count">
                <div className="hero-count-head"><span>Polls open in</span><span className="mut-l">{longDate(next.day)} · 8:30am</span></div>
                <Countdown day={next.day} />
                <div className="mut-l">{next.title}</div>
              </div>
            )}
            <div className="hero-actions">
              {signedIn ? <Link className="land-cta big" href="/desk">Open my desk</Link> : <Link className="land-cta big" href="/login">Sign in to the desk</Link>}
              <a className="land-ghost" href="#how">See how a result travels</a>
            </div>
          </div>
          <HeroMap info={info} />
        </div>
        <div className="hero-fade" aria-hidden="true" />
      </section>

      <section className="land-wrap facts2" aria-label="What the desk covers" data-reveal>
        {facts.map(([v, l], i) => (
          <div key={l} style={{ transitionDelay: `${i * 70}ms` }}><b><CountUp to={v} /></b><span>{l}</span></div>
        ))}
      </section>

      <section id="how" className="land-wrap land-sec" data-reveal>
        <p className="eyebrow">How it works</p>
        <h2>From the result sheet to the results desk, in five checked steps</h2>
        <Flow />
      </section>

      <section className="land-wrap land-sec feats" data-reveal>
        {[
          ["Built for the right races", "Senate, House of Reps and State Assembly results are counted seat by seat, never added up across rival districts."],
          ["Evidence on every figure", "Sheet photos, registered, accredited and rejected counts, and the agent's location sit beside each result."],
          ["AI that reads the sheet", "AI reads a photo, a message or a voice note into the form. A person confirms every figure."],
          ["Your data protected", "Each role sees only what it needs. Photos and locations are deleted after the election, under the NDPA 2023."],
        ].map(([t, d], i) => (
          <div key={t} className="feat" style={{ transitionDelay: `${i * 90}ms` }}><span className="feat-n">0{i + 1}</span><h3>{t}</h3><p>{d}</p></div>
        ))}
      </section>

      <section id="timetable" className="land-wrap land-sec" data-reveal>
        <p className="eyebrow">Election timetable</p>
        <h2>Where we are on the road to polling day</h2>
        {timetable.error && <p className="mut">The timetable is not available just now.</p>}
        <ol className="tline" style={{ ["--p" as string]: progress.toFixed(3) }}>
          {events.map((e) => {
            const s = status(e.day, today);
            const isNext = next?.id === e.id;
            return (
              <li key={e.id} className={`${s.kind}${e.is_poll ? " poll" : ""}${isNext ? " next" : ""}`}>
                <span className="tl-dot" aria-hidden="true">{s.kind === "held" ? "✓" : ""}</span>
                <div className="tl-body">
                  <time dateTime={e.day}>{longDate(e.day)}</time>
                  <b>{e.title}</b>
                  {e.note && <span className="mut">{e.note}</span>}
                </div>
                <span className={`tl-tag ${s.kind}`}>{s.label}</span>
              </li>
            );
          })}
        </ol>
        <p className="mut">From INEC&apos;s published timetable. INEC&apos;s own notices take precedence.</p>
      </section>

      <section className="land-wrap land-end" data-reveal>
        <h2>Ready for polling day?</h2>
        <p>Accounts are created by the admin. Results are shared only with signed-in users.</p>
        {signedIn ? <Link className="land-cta big" href="/desk">Open my desk</Link> : <Link className="land-cta big" href="/login">Sign in</Link>}
      </section>

      <footer className="land-wrap land-foot mut">
        Unofficial. Only INEC declares results. <Link href="/privacy">Privacy notice</Link>
      </footer>
    </div>
  );
}
