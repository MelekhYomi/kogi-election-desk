"use client";
import { useState } from "react";
import { ELECTIONS, WARDS, wardLabel } from "@/lib/kogi";
import { browserClient } from "@/lib/supabase-browser";
import { submitReport } from "./actions";

/** Shrinks a phone photo so it uploads on a weak network but stays readable. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("photo"))), "image/jpeg", 0.8));
}

export default function EntryForm({ userId, parties }: { userId: string; parties: string[] }) {
  const [election, setElection] = useState("president");
  const [lga, setLga] = useState("Adavi");
  const [ward, setWard] = useState(1);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const num = (k: string) => Number(data.get(k));
    const votes = Object.fromEntries(parties.map((p) => [p, num(`v-${p}`)]));
    const registered = num("registered"), accredited = num("accredited"), rejected = num("rejected");
    const total = Object.values(votes).reduce((a, b) => a + b, 0);
    const fail = (text: string) => setNote({ ok: false, text });
    if (accredited > registered) return fail("Accredited voters cannot exceed registered voters.");
    if (total + rejected > accredited) return fail("Party votes plus rejected votes exceed accredited voters.");

    setBusy(true);
    setNote(null);
    try {
      let sheetPath: string | null = null;
      const photo = data.get("photo") as File;
      if (photo.size > 0) {
        sheetPath = `${userId}/${crypto.randomUUID()}.jpg`;
        const { error } = await browserClient().storage.from("sheets")
          .upload(sheetPath, await shrink(photo), { contentType: "image/jpeg" });
        if (error) return fail("The photo did not upload. Try again, or remove it and send the figures.");
      }
      const result = await submitReport({
        election, lga, ward, registered, accredited, rejected, votes, sheetPath,
        fieldAgent: String(data.get("fieldAgent")), channel: String(data.get("channel")),
      });
      if (result.error) return fail(result.error);
      form.reset();
      setNote({ ok: true, text: `Sent to supervisor: ${lga}, ${wardLabel(ward)}.` });
    } catch {
      fail("Could not send. Your figures are still here; try again.");
    } finally {
      setBusy(false);
    }
  }

  const count = (name: string, label: string) => (
    <label key={name}>{label}<input name={name} type="number" inputMode="numeric" min={0} max={999999999} step={1} required /></label>
  );

  return (
    <form onSubmit={send} className="card">
      <label>Election
        <select value={election} onChange={(e) => setElection(e.target.value)}>
          {Object.entries(ELECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Local government
        <select value={lga} onChange={(e) => { setLga(e.target.value); setWard(1); }}>
          {Object.keys(WARDS).map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      <label>Level
        <select value={ward} onChange={(e) => setWard(Number(e.target.value))}>
          {Array.from({ length: WARDS[lga] + 1 }, (_, i) => <option key={i} value={i}>{i === 0 ? "Whole LGA total" : wardLabel(i)}</option>)}
        </select>
      </label>
      <label>Field agent name<input name="fieldAgent" required maxLength={80} /></label>
      <label>Received by<select name="channel"><option value="phone">Phone call</option><option value="chat">Chat</option></select></label>
      {count("registered", "Registered voters")}
      {count("accredited", "Accredited voters")}
      {parties.map((p) => count(`v-${p}`, `${p} votes`))}
      {count("rejected", "Rejected votes")}
      <label>Photo of result sheet (if you have it)<input name="photo" type="file" accept="image/*" /></label>
      <button className="pri" disabled={busy}>{busy ? "Sending…" : "Send to supervisor"}</button>
      {note && <p role="alert" className={note.ok ? "ok" : "bad"}>{note.text}</p>}
    </form>
  );
}
