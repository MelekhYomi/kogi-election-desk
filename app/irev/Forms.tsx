"use client";
import { useEffect, useState } from "react";
import { ELECTIONS, OTHER_STATES, WARDS, wardLabel, wardUnits } from "@/lib/kogi";
import { shrink } from "@/lib/shrink";
import { saveSheet, saveState, type Result } from "./actions";
import { readUpload } from "./read";
import { unitsIn } from "./units";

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
      form.querySelectorAll<HTMLSelectElement>("select[name=unit]").forEach((u) => (u.value = ""));
      form.querySelectorAll("input").forEach((i) => { if (i.type === "file") i.value = ""; else if (i.type === "checkbox") i.checked = false; else if (!keep.includes(i.name)) i.value = ""; });
      setNote({ ok: true, text: done });
    } catch {
      setNote({ ok: false, text: "Could not send. Your figures are still here; try again." });
    } finally {
      setBusy(false);
    }
  }
  return { busy, note, run };
}

const number = (name: string, label: string, min = 0, value?: number) => (
  <label key={name}>{label}<input name={name} type="number" inputMode="numeric" min={min} max={999999999} step={1} required defaultValue={value} /></label>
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

export function SheetForm({ parties, ai, priority }: { parties: string[]; ai: boolean; priority: string[] }) {
  const [election, setElection] = useState("president");
  const [lga, setLga] = useState(priority[0] ?? "Adavi");
  const [ward, setWard] = useState(1);
  // INEC's polling units for the chosen ward; null while loading or if the list is unavailable.
  const [units, setUnits] = useState<[number, string][] | null>(null);
  useEffect(() => {
    let live = true;
    setUnits(null);
    unitsIn(lga, ward).then((u) => live && setUnits(u.length ? u : null), () => live && setUnits(null));
    return () => { live = false; };
  }, [lga, ward]);
  const others = Object.keys(WARDS).filter((l) => !priority.includes(l));
  const { busy, note, run } = useSave(parties);
  const [reading, setReading] = useState("");

  async function read(input: HTMLInputElement) {
    const file = input.files?.[0];
    const form = input.form;
    if (!file || !form) return;
    // Clear first, so figures from an earlier sheet can never be saved as this one.
    const fields = parties.map((p) => form.elements.namedItem(`v-${p}`) as HTMLInputElement);
    fields.forEach((f) => (f.value = ""));
    setReading("Reading the sheet…");
    try {
      const body = new FormData();
      body.set("file", file.type === "application/pdf" ? file : new File([await shrink(file)], "sheet.jpg", { type: "image/jpeg" }));
      const { sheet, error } = await readUpload(body);
      if (!sheet) return setReading(error ?? "Could not read it.");
      if (!sheet.readable) return setReading("The AI could not make out a result sheet. Type the figures in.");
      parties.forEach((p, i) => (fields[i].value = sheet.votes[p]?.toString() ?? ""));
      setReading(`Filled in by AI. Check every figure against the sheet before saving. ${sheet.notes}`);
    } catch {
      setReading("Could not read it. Type the figures in.");
    }
  }

  return (
    <form className="card" onSubmit={(e) => {
      e.preventDefault();
      const unit = String(new FormData(e.currentTarget).get("unit"));
      setReading("");
      run(e.currentTarget, `Saved: ${lga}, ${wardLabel(lga, ward)}, unit ${unit}.`, ["wardUnits"], (d, votes) => saveSheet({
        election, lga, ward, votes, unit: Number(d.get("unit")), wardUnits: Number(d.get("wardUnits")), replace: d.has("replace"),
      }));
    }}>
      <h2>Kogi polling unit sheet (from IReV)</h2>
      {ai && (
        <label>Let AI read the sheet (optional)
          <input type="file" accept="image/*,application/pdf" onChange={(e) => read(e.currentTarget)} />
          {reading && <span role="status" className="mut">{reading}</span>}
        </label>
      )}
      <label>Election<select value={election} onChange={(e) => setElection(e.target.value)}>
        {Object.entries(ELECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label>Local government<select value={lga} onChange={(e) => { setLga(e.target.value); setWard(1); }}>
        {priority.length > 0
          ? <><optgroup label="Priority LGAs">{priority.map((l) => <option key={l}>{l}</option>)}</optgroup>
            <optgroup label="Other LGAs">{others.map((l) => <option key={l}>{l}</option>)}</optgroup></>
          : others.map((l) => <option key={l}>{l}</option>)}</select></label>
      <label>Ward<select value={ward} onChange={(e) => setWard(Number(e.target.value))}>
        {Array.from({ length: WARDS[lga] }, (_, i) => <option key={i} value={i + 1}>{wardLabel(lga, i + 1)}</option>)}</select></label>
      {/* A new ward has its own unit count, so the field is remounted when the ward changes.
          It starts at INEC's count; staff change it only if IReV shows a different number. */}
      <div key={`${lga}-${ward}`}>{number("wardUnits", "Polling units in this ward (INEC list)", 1, wardUnits(lga, ward) || undefined)}</div>
      {units
        ? <label>Polling unit<select name="unit" required defaultValue="" key={`${lga}-${ward}-units`}>
            <option value="" disabled>Choose the unit on the sheet</option>
            {units.map(([n, name]) => <option key={n} value={n}>{String(n).padStart(3, "0")} · {name}</option>)}
          </select></label>
        : number("unit", "Polling unit number", 1)}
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
