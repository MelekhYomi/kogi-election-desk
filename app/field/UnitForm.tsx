"use client";
import { useEffect, useRef, useState } from "react";
import { ALL_ELECTIONS, electionsOn, SPLIT_LGAS, type AnyElection } from "@/lib/kogi";
import { seatOf } from "@/lib/candidates";
import { shrink } from "@/lib/shrink";
import { browserClient } from "@/lib/supabase-browser";
import type { GpsMode } from "@/lib/settings";
import { readMessage } from "../agent/actions";
import { submitUnitReport } from "./actions";

type Units = Record<string, Record<string, [number, string][]>>;
type Person = { name: string; photo: string };
type Note = { ok: boolean; text: string } | null;
type Fix = { lat: number; lng: number; accuracy: number } | null;

const DRAFT = "unit-draft";
const GPS_TEXT: Record<string, [string, boolean]> = {
  ok: ["Location checked: you are at the polling unit.", true],
  far: ["Sent, but your location is far from this polling unit. Your supervisor will see a warning.", false],
  outside: ["Sent, but your location is outside Kogi. Your supervisor will see a warning.", false],
  no_unit_location: ["Sent with your location. This unit has no GPS point on file to compare with.", true],
  none: ["Sent without a location.", false],
  desk: ["Sent from the desk.", true],
};

/**
 * One polling unit result. Field agents are locked to their assignment and send their location;
 * desk staff can choose any unit. Figures are kept on the device until they are sent.
 */
export default function UnitForm({ userId, units, parties, candidates, gpsMode, photoRequired, desk, ai, unitRegister, assembly = false, parts = {} }: {
  userId: string; units: Units; parties: string[];
  candidates: Record<string, Record<string, Person>>;  // "election|contest" -> party -> person
  gpsMode: GpsMode; photoRequired: boolean; desk: boolean; ai: boolean;
  unitRegister: Record<string, number>;               // "lga|ward|unit" -> registered voters
  assembly?: boolean;                                  // State House of Assembly switched on
  parts?: Record<string, number>;                      // "lga|ward" -> assembly seat 1 or 2 in a split LGA
}) {
  const lgas = Object.keys(units);
  const [election, setElection] = useState<AnyElection>("president");
  const [lga, setLga] = useState(lgas[0] ?? "");
  const wards = Object.keys(units[lga] ?? {});
  const [ward, setWard] = useState(wards[0] ?? "");
  const list = units[lga]?.[ward] ?? [];
  const [unit, setUnit] = useState(String(list[0]?.[0] ?? ""));
  const [fix, setFix] = useState<Fix>(null);
  const [gpsNote, setGpsNote] = useState<Note>(null);
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Note>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const uploaded = useRef<{ file: File; path: string } | null>(null);
  const askGps = !desk && gpsMode !== "off";

  function locate() {
    if (!navigator.geolocation) return setGpsNote({ ok: false, text: "This phone cannot share its location." });
    setGpsNote({ ok: true, text: "Finding your location…" });
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) });
        setGpsNote({ ok: true, text: `Location found, accurate to about ${Math.round(p.coords.accuracy)} m.` });
      },
      (e) => setGpsNote({ ok: false, text: e.code === 1 ? "Location is blocked. Allow location for this site in your browser settings, then try again." : "Could not find your location. Move into the open and try again." }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 },
    );
  }

  // Bring back figures typed before a lost signal or a closed browser.
  useEffect(() => {
    // Ask for location only after the agent presses the button when it is optional; when required, ask at once.
    if (askGps && gpsMode === "require") locate();
    const saved = localStorage.getItem(`${DRAFT}-${userId}`);
    if (!saved || !formRef.current) return;
    try {
      const d = JSON.parse(saved) as Record<string, string>;
      if (d.election && Object.hasOwn(ALL_ELECTIONS, d.election) && (assembly || d.election !== "assembly")) setElection(d.election as AnyElection);
      if (d.lga && units[d.lga]) setLga(d.lga);
      if (d.ward) setWard(d.ward);
      if (d.unit) setUnit(d.unit);
      setTimeout(() => {
        for (const [k, v] of Object.entries(d)) {
          const el = formRef.current?.elements.namedItem(k);
          if (el instanceof HTMLInputElement && el.type === "number") el.value = v;
          if (el instanceof HTMLTextAreaElement) el.value = v;
        }
      }, 0);
      setNote({ ok: true, text: "Figures you typed earlier are back. Check them, then send." });
    } catch { /* ignore a damaged draft */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function keep() {
    const f = formRef.current;
    if (!f) return;
    const d: Record<string, string> = { election, lga, ward, unit };
    for (const el of Array.from(f.elements)) {
      if ((el instanceof HTMLInputElement && el.type === "number") || el instanceof HTMLTextAreaElement) d[el.name] = el.value;
    }
    localStorage.setItem(`${DRAFT}-${userId}`, JSON.stringify(d));
  }

  async function upload(file: File) {
    if (uploaded.current?.file === file) return uploaded.current.path;
    const body = await shrink(file);
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await browserClient().storage.from("sheets").upload(path, body, { contentType: "image/jpeg" });
    if (error) throw new Error("The photo did not upload. Try again when you have signal.");
    uploaded.current = { file, path };
    return path;
  }

  const seat = election === "assembly" ? seatOf("assembly", lga, parts[`${lga}|${ward}`] ?? 0) : seatOf(election, lga);
  const seatUnknown = election === "assembly" && Boolean(SPLIT_LGAS[lga]) && !seat;
  const people = candidates[`${election}|${seat}`] ?? {};
  const registerHere = unitRegister[`${lga}|${ward}|${unit}`];

  async function fill() {
    const f = formRef.current!;
    const file = (f.elements.namedItem("photo") as HTMLInputElement).files?.[0];
    if (!file) return setNote({ ok: false, text: "Take the photo first." });
    setBusy("read");
    setNote({ ok: true, text: "Reading the sheet…" });
    try {
      const { sheet, error } = await readMessage({ message: "", path: await upload(file) });
      if (!sheet?.readable) return setNote({ ok: false, text: error ?? "The AI found no figures. Type them in." });
      const set = (k: string, v: number | null | undefined) => { (f.elements.namedItem(k) as HTMLInputElement).value = v?.toString() ?? ""; };
      parties.forEach((p) => set(`v-${p}`, sheet.votes[p]));
      set("registered", sheet.registered);
      set("accredited", sheet.accredited);
      set("rejected", sheet.rejected);
      keep();
      setNote({ ok: true, text: `Filled in by AI from the photo. Check every figure against the sheet before sending. ${sheet.notes}` });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Could not read the photo." });
    } finally {
      setBusy("");
    }
  }

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const data = new FormData(f);
    const num = (k: string) => Number(data.get(k));
    const votes = Object.fromEntries(parties.map((p) => [p, num(`v-${p}`)]));
    const registered = num("registered"), accredited = num("accredited"), rejected = num("rejected");
    const total = Object.values(votes).reduce((a, b) => a + b, 0);
    const fail = (text: string) => setNote({ ok: false, text });
    if (accredited > registered) return fail("Accredited voters cannot exceed registered voters.");
    if (total + rejected > accredited) return fail("Party votes plus rejected votes exceed accredited voters.");
    const file = (f.elements.namedItem("photo") as HTMLInputElement).files?.[0];
    if (photoRequired && !file) return fail("Take a photo of the result sheet before sending.");
    if (askGps && gpsMode === "require" && !fix) return fail("Your location is needed before sending. Press Get my location.");
    keep();
    setBusy("send");
    setNote(null);
    try {
      const r = await submitUnitReport({
        election, lga, ward: Number(ward), unit: Number(unit), registered, accredited, rejected, votes,
        sheetPath: file ? await upload(file) : null, message: String(data.get("message") ?? ""),
        lat: askGps ? fix?.lat ?? null : null, lng: askGps ? fix?.lng ?? null : null, accuracy: askGps ? fix?.accuracy ?? null : null,
      });
      if (r.error) return fail(r.error);
      localStorage.removeItem(`${DRAFT}-${userId}`);
      f.reset();
      uploaded.current = null;
      const [text, ok] = GPS_TEXT[r.gps ?? ""] ?? ["Sent.", true];
      setNote({ ok, text: `Sent to supervisor: ${ALL_ELECTIONS[election]}, unit ${unit.padStart(3, "0")}. ${text}` });
    } catch {
      fail("No connection. Your figures are kept on this phone. Press Send again when you have signal.");
    } finally {
      setBusy("");
    }
  }

  const count = (name: string, label: React.ReactNode) => (
    <label key={name}>{label}<input name={name} type="number" inputMode="numeric" min={0} max={999999999} step={1} required /></label>
  );

  return (
    <form ref={formRef} onSubmit={send} onChange={keep} className="card unitform">
      <h2>Polling unit result</h2>
      <div className="fields">
        <label>Election
          <select value={election} onChange={(e) => setElection(e.target.value as AnyElection)}>
            {electionsOn(assembly).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {lgas.length > 1 ? (
          <label>Local government
            <select value={lga} onChange={(e) => { const l = e.target.value; setLga(l); const w = Object.keys(units[l] ?? {})[0] ?? ""; setWard(w); setUnit(String(units[l]?.[w]?.[0]?.[0] ?? "")); }}>
              {lgas.map((l) => <option key={l}>{l}</option>)}
            </select>
          </label>
        ) : <label>Local government<input value={lga} readOnly /></label>}
        <label>Ward
          <select value={ward} onChange={(e) => { setWard(e.target.value); setUnit(String(units[lga]?.[e.target.value]?.[0]?.[0] ?? "")); }} disabled={wards.length < 2}>
            {wards.map((w) => <option key={w} value={w}>Ward {w.padStart(2, "0")}</option>)}
          </select>
        </label>
        <label className="wide">Polling unit
          <select value={unit} onChange={(e) => setUnit(e.target.value)} disabled={list.length < 2}>
            {list.map(([n, name]) => <option key={n} value={n}>{String(n).padStart(3, "0")} · {name}</option>)}
          </select>
        </label>
      </div>
      {seat && election !== "president" && <p className="mut">Race: {seat}. Only this race&apos;s candidates are shown.</p>}
      {seatUnknown && <p className="warn">{lga} has two assembly seats and this ward is not yet assigned to one. You can still send; the admin will assign the ward.</p>}

      {askGps && (
        <div className="gps">
          <button type="button" onClick={locate}>Get my location</button>
          {gpsNote && <span className={gpsNote.ok ? "ok" : "bad"}>{gpsNote.text}</span>}
          <span className="mut" style={{ flexBasis: "100%" }}>
            Your location is saved with this result only, to confirm it was sent from the polling unit. Supervisors and admins see it;
            it is deleted after the election. <a href="/privacy" target="_blank" rel="noreferrer">Privacy notice</a>
          </span>
        </div>
      )}

      <label>Photo of the result sheet{photoRequired ? "" : " (optional)"}
        <input name="photo" type="file" accept="image/*" capture="environment" required={photoRequired} />
      </label>
      {ai && <button type="button" onClick={fill} disabled={Boolean(busy)}>{busy === "read" ? "Reading…" : "Let AI read the photo"}</button>}

      <h3>Figures from the sheet</h3>
      <div className="fields">
        {count("registered", <>Registered voters{registerHere ? <span className="mut"> (INEC: {registerHere.toLocaleString("en-NG")})</span> : null}</>)}
        {count("accredited", "Accredited voters")}
        {parties.map((p) => count(`v-${p}`, (
          <span className="who-label">
            {people[p]?.photo && <img src={people[p].photo} alt="" width={28} height={28} />}
            <span><b>{p}</b>{people[p]?.name && <span className="mut"> · {people[p].name}</span>}</span>
          </span>
        )))}
        {count("rejected", "Rejected votes")}
      </div>
      <label>Note for the supervisor (optional)<textarea name="message" rows={2} maxLength={4000} /></label>
      <button className="pri" disabled={Boolean(busy)}>{busy === "send" ? "Sending…" : "Send to supervisor"}</button>
      {note && <p role="alert" className={note.ok ? "ok" : "bad"}>{note.text}</p>}
    </form>
  );
}
