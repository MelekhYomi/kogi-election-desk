"use client";
import { useState } from "react";
import { ELECTIONS, OTHER_STATES, WARDS } from "@/lib/kogi";
import { saveSheet, saveState, type Result } from "./actions";

type Note = { ok: boolean; text: string } | null;

function useSave(parties: string[]) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  async function run(form: HTMLFormElement, done: string, keep: string[], save: (d: FormData, votes: Record<string, number>) => Promise<Result>) {
    const data = new FormData(form);
    setBusy(true);
    setNote(null);
    try {
      const result = await save(data, Object.fromEntries(parties.map((p) => [p, Number(data.get(`v-${p}`))])));
      if (result.error) return setNote({ ok: false, text: result.error });
      // Clear the figures but keep what stays the same from one entry to the next.
      form.querySelectorAll("input").forEach((i) => { if (i.type === "checkbox") i.checked = false; else if (!keep.includes(i.name)) i.value = ""; });
      setNote({ ok: true, text: done });
    } catch {
      setNote({ ok: false, text: "Could not send. Your figures are still here; try again." });
    } finally {
      setBusy(false);
    }
  }
  return { busy, note, run };
}

const number = (name: string, label: string, min = 0) => (
  <label key={name}>{label}<input name={name} type="number" inputMode="numeric" min={min} max={999999999} step={1} required /></label>
);

function Footer({ busy, note }: { busy: boolean; note: Note }) {
  return (
    <>
      <label><span><input type="checkbox" name="replace" style={{ display: "inline", width: "auto" }} /> Correct an earlier entry</span></label>
      <button className="pri" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      {note && <p role="alert" className={note.ok ? "ok" : "bad"}>{note.text}</p>}
    </>
  );
}

export function SheetForm({ parties }: { parties: string[] }) {
  const [election, setElection] = useState("president");
  const [lga, setLga] = useState("Adavi");
  const [ward, setWard] = useState(1);
  const { busy, note, run } = useSave(parties);
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const unit = String(new FormData(e.currentTarget).get("unit"));
      run(e.currentTarget, `Saved: ${lga}, ward ${ward}, unit ${unit}.`, ["wardUnits"], (d, votes) => saveSheet({
        election, lga, ward, votes, unit: Number(d.get("unit")), wardUnits: Number(d.get("wardUnits")), replace: d.has("replace"),
      }));
    }}>
      <h2>Kogi polling unit sheet (from IReV)</h2>
      <label>Election<select value={election} onChange={(e) => setElection(e.target.value)}>
        {Object.entries(ELECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Local government<select value={lga} onChange={(e) => { setLga(e.target.value); setWard(1); }}>
        {Object.keys(WARDS).map((l) => <option key={l}>{l}</option>)}</select></label>
      <label>Ward<select value={ward} onChange={(e) => setWard(Number(e.target.value))}>
        {Array.from({ length: WARDS[lga] }, (_, i) => <option key={i} value={i + 1}>Ward {i + 1}</option>)}</select></label>
      {/* A new ward has its own unit count, so the field is remounted when the ward changes. */}
      <div key={`${lga}-${ward}`}>{number("wardUnits", "Polling units in this ward", 1)}</div>
      {number("unit", "Polling unit number", 1)}
      {parties.map((p) => number(`v-${p}`, `${p} votes`))}
      <Footer busy={busy} note={note} />
    </form>
  );
}

export function StateForm({ parties }: { parties: string[] }) {
  const [state, setState] = useState(OTHER_STATES[0]);
  const { busy, note, run } = useSave(parties);
  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      run(e.currentTarget, `Saved: ${state}.`, [], (d, votes) =>
        saveState({ state, votes, source: String(d.get("source")), replace: d.has("replace") }));
    }}>
      <h2>Another state: presidential total</h2>
      <label>State<select value={state} onChange={(e) => setState(e.target.value)}>{OTHER_STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
      {parties.map((p) => number(`v-${p}`, `${p} votes`))}
      <label>Source of these figures<input name="source" maxLength={200} required placeholder="e.g. INEC state collation announcement" /></label>
      <Footer busy={busy} note={note} />
    </form>
  );
}
