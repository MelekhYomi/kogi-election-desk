"use client";
import { useRef, useState } from "react";
import { electionsOn, SPLIT_LGAS, WARDS } from "@/lib/kogi";
import { ACCEPT, extension, MAX_BYTES, MEDIA } from "@/lib/media";
import { shrink } from "@/lib/shrink";
import { browserClient } from "@/lib/supabase-browser";
import { readMessage, submitReport } from "./actions";

type Note = { ok: boolean; text: string } | null;

export default function EntryForm({ userId, parties, ai, register, assembly = false }: {
  userId: string; parties: string[]; ai: boolean; register: Record<string, number>; assembly?: boolean;
}) {
  const [election, setElection] = useState("president");
  const [lga, setLga] = useState("Adavi");
  const [part, setPart] = useState(0);
  const split = election === "assembly" ? SPLIT_LGAS[lga] : undefined;
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState<Note>(null);
  const [aiNote, setAiNote] = useState<Note>(null);
  // Remembers the upload so the same file is not sent twice over a weak network.
  const uploaded = useRef<{ file: File; path: string } | null>(null);

  async function upload(file: File): Promise<string> {
    if (uploaded.current?.file === file) return uploaded.current.path;
    let ext = file.type.startsWith("image/") ? "jpg" : extension(file.name);
    if (!MEDIA[ext]) throw new Error("That file type is not supported.");
    const body = file.type.startsWith("image/") ? await shrink(file) : file;
    if (body.size > MAX_BYTES) throw new Error("The file is over 14 MB. Send a shorter clip.");
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await browserClient().storage.from("sheets").upload(path, body, { contentType: MEDIA[ext] });
    if (error) throw new Error("The file did not upload. Try again, or remove it and send the figures.");
    uploaded.current = { file, path };
    return path;
  }

  const attachment = (data: FormData) => {
    const file = data.get("file") as File;
    return file.size > 0 ? file : null;
  };
  const reason = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Try again.");

  async function fill(form: HTMLFormElement) {
    const data = new FormData(form);
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
    const names = [...parties.map((p) => `v-${p}`), "registered", "accredited", "rejected"];
    // Clear first, so figures from an earlier message can never be sent as this one.
    names.forEach((n) => (field(n).value = ""));
    setBusy("read");
    setAiNote({ ok: true, text: "Reading…" });
    try {
      const file = attachment(data);
      const { sheet, error } = await readMessage({ message: String(data.get("message")), path: file ? await upload(file) : null });
      if (!sheet) return setAiNote({ ok: false, text: error ?? "Could not read it." });
      if (!sheet.readable) return setAiNote({ ok: false, text: "The AI found no figures. Type them in." });
      parties.forEach((p) => (field(`v-${p}`).value = sheet.votes[p]?.toString() ?? ""));
      field("registered").value = sheet.registered?.toString() ?? "";
      field("accredited").value = sheet.accredited?.toString() ?? "";
      field("rejected").value = sheet.rejected?.toString() ?? "";
      const other = sheet.lga && !sheet.lga.toLowerCase().includes(lga.toLowerCase()) ? ` The message names ${sheet.lga}, but you chose ${lga}.` : "";
      setAiNote({ ok: !other, text: `Filled in by AI. Check every figure before sending.${other} ${sheet.notes}` });
    } catch (e) {
      setAiNote({ ok: false, text: reason(e) });
    } finally {
      setBusy("");
    }
  }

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
    if (split && !part) return fail(`${lga} has two assembly seats. Choose the seat.`);
    // A split seat is only part of the LGA, so the LGA's register does not apply to it.
    const official = split ? 0 : register[lga];
    if (official && accredited > official) return fail(`Accredited voters cannot exceed INEC's register for ${lga} (${official.toLocaleString("en-NG")}).`);
    if (official && registered !== official && !window.confirm(`Registered voters (${registered.toLocaleString("en-NG")}) differ from INEC's register for ${lga} (${official.toLocaleString("en-NG")}). Send anyway? The supervisor will see a warning.`)) return;
    if (total + rejected > accredited) return fail("Party votes plus rejected votes exceed accredited voters.");

    setBusy("send");
    setNote(null);
    try {
      const file = attachment(data);
      const result = await submitReport({
        election, lga, part: split ? part : 0, registered, accredited, rejected, votes,
        sheetPath: file ? await upload(file) : null, message: String(data.get("message")),
        fieldAgent: String(data.get("fieldAgent")), channel: String(data.get("channel")),
      });
      if (result.error) return fail(result.error);
      form.reset();
      uploaded.current = null;
      setAiNote(null);
      setNote({ ok: true, text: `Sent to supervisor: ${split ? split[part - 1] : lga}.` });
    } catch (err) {
      fail(`${reason(err)} Your figures are still here.`);
    } finally {
      setBusy("");
    }
  }

  const count = (name: string, label: string) => (
    <label key={name}>{label}<input name={name} type="number" inputMode="numeric" min={0} max={999999999} step={1} required /></label>
  );

  return (
    <form onSubmit={send} className="card">
      <h2>New LGA report</h2>
      <div className="fields">
      <label>Election
        <select value={election} onChange={(e) => { setElection(e.target.value); setPart(0); }}>
          {electionsOn(assembly).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label>Local government
        <select value={lga} onChange={(e) => { setLga(e.target.value); setPart(0); }}>
          {Object.keys(WARDS).map((l) => <option key={l}>{l}</option>)}
        </select>
      </label>
      {split && (
        <label>Assembly seat
          <select value={part} onChange={(e) => setPart(Number(e.target.value))} required>
            <option value={0}>Choose…</option>
            <option value={1}>{split[0]}</option>
            <option value={2}>{split[1]}</option>
          </select>
        </label>
      )}
      <label>Field agent name<input name="fieldAgent" required maxLength={80} /></label>
      <label>Received by<select name="channel"><option value="chat">Chat</option><option value="phone">Phone call</option></select></label>
      </div>
      <div className="fields">
      <label className="wide">Field agent&apos;s message (paste text)<textarea name="message" rows={3} maxLength={4000} /></label>
      <label>Photo, voice note or video<input name="file" type="file" accept={ACCEPT} /></label>
      </div>
      {ai && <button type="button" disabled={Boolean(busy)} onClick={(e) => fill(e.currentTarget.form!)}>{busy === "read" ? "Reading…" : "Let AI fill in the figures"}</button>}
      {aiNote && <p role="status" className={aiNote.ok ? "ok" : "bad"}>{aiNote.text}</p>}
      <h2 style={{ marginTop: 16 }}>LGA totals</h2>
      <div className="fields">
      <label>Registered voters{register[lga] ? <span className="mut"> (INEC register: {register[lga].toLocaleString("en-NG")})</span> : null}
        <input name="registered" type="number" inputMode="numeric" min={0} max={999999999} step={1} required /></label>
      {count("accredited", "Accredited voters")}
      {parties.map((p) => count(`v-${p}`, `${p} votes`))}
      {count("rejected", "Rejected votes")}
      </div>
      <button className="pri" disabled={Boolean(busy)}>{busy === "send" ? "Sending…" : "Send to supervisor"}</button>
      {note && <p role="alert" className={note.ok ? "ok" : "bad"}>{note.text}</p>}
    </form>
  );
}
