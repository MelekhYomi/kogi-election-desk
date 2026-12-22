import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import { OTHER_STATES, WARDS } from "@/lib/kogi";
import Shell from "../Shell";
import Refresh from "../Refresh";

type Votes = Record<string, number>;
const n = (v: number) => v.toLocaleString("en-NG");
const addUp = (list: Votes[], into: Votes) => {
  for (const votes of list) for (const [p, v] of Object.entries(votes)) into[p] = (into[p] ?? 0) + v;
  return into;
};

export default async function Page({ searchParams }: { searchParams: Promise<{ kogi?: string }> }) {
  const me = await requireRole("client", "supervisor", "admin");
  const useIrev = (await searchParams).kogi === "irev";
  const db = await userClient();
  const [kogi, states, parties] = await Promise.all([
    useIrev
      ? db.from("irev_wards").select("lga, ward, ward_units, sheets, votes").eq("election", "president")
      : db.from("reports").select("lga, ward, votes").eq("election", "president").eq("status", "approved"),
    db.from("state_totals").select("state, votes, source").order("state"),
    db.from("parties").select("code").eq("active", true),
  ]);
  const kogiRows = (kogi.data ?? []) as { lga: string; ward: number; ward_units?: number; sheets?: number; votes: Votes }[];
  const stateRows = (states.data ?? []) as { state: string; votes: Votes; source: string }[];
  const wardsAll = Object.values(WARDS).reduce((a, b) => a + b, 0);
  const wardsIn = useIrev
    ? kogiRows.filter((r) => r.sheets === r.ward_units).length
    : kogiRows.reduce((s, r) => s + (r.ward === 0 ? WARDS[r.lga] : 1), 0);

  const total = addUp([...kogiRows, ...stateRows].map((r) => r.votes), Object.fromEntries((parties.data ?? []).map((p) => [p.code, 0])));
  const ranked = Object.entries(total).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const valid = ranked.reduce((s, [, v]) => s + v, 0);

  return (
    <Shell me={me} title="National presidential total">
      <Refresh />
      <p className="mut">Unofficial and only as complete as what has been entered. Only INEC declares results.</p>
      <nav className="tabs">
        <Link href="/national" aria-current={useIrev ? undefined : "page"}>Kogi from field reports</Link>
        <Link href="/national?kogi=irev" aria-current={useIrev ? "page" : undefined}>Kogi from IReV</Link>
      </nav>
      {kogi.error || states.error || parties.error ? <p className="bad">Could not load the total. Reload the page.</p> : (
        <>
          <div className="grid" style={{ marginTop: 12 }}>
            <div className="card">Other states in<b>{stateRows.length}/{OTHER_STATES.length}</b></div>
            <div className="card">Kogi wards {useIrev ? "complete" : "in"}<b>{wardsIn}/{wardsAll}</b></div>
          </div>
          <div className="card">
            <h2>{n(valid)} valid votes entered</h2>
            {ranked.map(([p, v]) => {
              const share = valid ? (v / valid) * 100 : 0;
              return (
                <div key={p}>
                  <div className="row"><b>{p}</b><span>{n(v)} · {share.toFixed(1)}%</span></div>
                  <div className="bar"><i style={{ width: `${share}%` }} /></div>
                </div>
              );
            })}
          </div>
          <div className="card">
            <h2>States entered</h2>
            {stateRows.length === 0 && <p className="mut">None yet.</p>}
            {stateRows.map((s) => (
              <p key={s.state}>
                <b>{s.state}</b>: {Object.entries(s.votes).sort((a, b) => b[1] - a[1]).map(([p, v]) => `${p} ${n(v)}`).join(", ")}<br />
                <span className="mut">Source: {s.source}</span>
              </p>
            ))}
            <p className="mut">Not yet in: {OTHER_STATES.filter((s) => !stateRows.some((r) => r.state === s)).join(", ") || "none"}.</p>
          </div>
        </>
      )}
    </Shell>
  );
}
