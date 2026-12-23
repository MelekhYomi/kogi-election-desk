import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiConfig, DEFAULT_MODEL, type Provider } from "@/lib/ai";
import { SENATE_DISTRICTS } from "@/lib/kogi";
import { KOGI_WARDS } from "@/lib/wards";
import Shell from "../../Shell";
import AdminTabs from "../AdminTabs";
import { saveAi, savePriority, saveRegister, testAi } from "../actions";

const MESSAGES: Record<string, [string, boolean]> = {
  priority: ["Priority LGAs saved.", true],
  aisaved: ["AI settings saved.", true],
  "testok-gemini": ["Gemini answered. The key and model work.", true],
  "testok-anthropic": ["Claude answered. The key and model work.", true],
  "testbad-gemini": ["Gemini did not answer. Check the key, the model name and your Google AI Studio limits.", false],
  "testbad-anthropic": ["Claude did not answer. Check the key, the model name and your Claude Console credit.", false],
  nokey: ["Save a key for that provider first.", false],
  invalid: ["Choose Gemini or Claude.", false],
  register: ["Registered voters saved.", true],
  badregister: ["Each figure must be a whole number of voters, up to 5,000,000.", false],
  nosource: ["Say where the figures come from, for example \"INEC register, 2026\".", false],
  failed: ["That did not work. Run 007_admin_settings.sql and 009_candidates_register.sql if you have not, then try again.", false],
};

const NAMES: Record<Provider, string> = { gemini: "Google Gemini", anthropic: "Anthropic Claude" };
const mask = (key: string) => (key ? `saved, ending …${key.slice(-4)}` : "");

export default async function Settings({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requireRole("admin");
  const { msg } = await searchParams;
  const db = await userClient();
  const [priority, saved, active, register] = await Promise.all([
    db.from("priority_lgas").select("lga"),
    adminClient().from("ai_settings").select("*").maybeSingle().then((r) => r.data as Record<string, string> | null, () => null),
    aiConfig(),
    db.from("lga_register").select("lga, registered, source"),
  ]);
  const official = new Map((register.data ?? []).map((r) => [r.lga as string, r.registered as number]));
  const source = (register.data?.[0]?.source as string) ?? "";
  const total = [...official.values()].reduce((a, b) => a + b, 0);
  const chosen = new Set((priority.data ?? []).map((p) => p.lga as string));
  const units = (lga: string) => KOGI_WARDS[lga].reduce((s, [, n]) => s + n, 0);
  const sheets = [...chosen].reduce((s, l) => s + units(l), 0);

  return (
    <Shell me={me} title="Settings">
      <AdminTabs here="/settings" msg={msg} messages={MESSAGES} />

      <div className="halves">
      <form action={savePriority} className="card">
        <h2>Priority LGAs for IReV checks</h2>
        <p className="mut">
          IReV only publishes polling unit sheets, so checking an LGA means entering every sheet in it. Pick the LGAs
          worth that work. They come first on IReV entry, and Compare shows them by default. None ticked means all 21.
        </p>
        {Object.entries(SENATE_DISTRICTS).map(([district, lgas]) => (
          <fieldset key={district} style={{ border: 0, padding: 0, margin: "8px 0" }}>
            <legend className="mut">{district}</legend>
            {lgas.map((l) => (
              <label key={l} style={{ display: "flex", gap: 8, alignItems: "center", margin: "6px 0" }}>
                <input type="checkbox" name="lga" value={l} defaultChecked={chosen.has(l)} style={{ width: "auto", margin: 0 }} />
                {l} <span className="mut">· {KOGI_WARDS[l].length} wards, {units(l)} polling units</span>
              </label>
            ))}
          </fieldset>
        ))}
        <p className="mut">
          {chosen.size ? `${chosen.size} chosen: ${sheets.toLocaleString("en-NG")} sheets per election, ${(sheets * 3).toLocaleString("en-NG")} for all three.`
            : "All 21 LGAs: 3,508 sheets per election, 10,524 for all three."}
        </p>
        <button className="pri">Save priority LGAs</button>
      </form>

      <form action={saveAi} className="card">
        <h2>AI provider</h2>
        <p>
          {active ? <>In use: <b>{NAMES[active.provider]}</b>, model <code>{active.model}</code>, key from {active.from === "admin" ? "this screen" : "Vercel"}.</>
            : <span className="bad">AI is off: no key is set.</span>}
        </p>
        <p className="mut">
          Keys are stored on the server and never shown again, not even here. Leave a key field blank to keep the saved key. Save before testing.
          Gemini&apos;s free tier is for trials with made-up figures only: Google may use what is sent to improve its products.
        </p>
        <label>Use<select name="provider" defaultValue={saved?.provider ?? active?.provider ?? "gemini"}>
          <option value="gemini">Google Gemini (reads text, photos, PDFs, voice notes and video)</option>
          <option value="anthropic">Anthropic Claude (reads text, photos and PDFs)</option>
        </select></label>
        {(["gemini", "anthropic"] as Provider[]).map((p) => (
          <fieldset key={p} className="card" style={{ margin: "10px 0" }}>
            <legend><b>{NAMES[p]}</b></legend>
            <label>API key {mask(saved?.[`${p}_key`] ?? "") && <span className="mut">({mask(saved?.[`${p}_key`] ?? "")})</span>}
              <input name={`${p}_key`} type="password" autoComplete="off" placeholder={p === "gemini" ? "From Google AI Studio" : "From the Claude Console"} />
            </label>
            <label>Model <span className="mut">(blank uses {DEFAULT_MODEL[p]})</span>
              <input name={`${p}_model`} defaultValue={saved?.[`${p}_model`] ?? ""} placeholder={DEFAULT_MODEL[p]} />
            </label>
            {saved?.[`${p}_key`] && (
              <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="checkbox" name={`${p}_clear`} value="yes" style={{ width: "auto", margin: 0 }} /> Remove the saved key
              </label>
            )}
            <button formAction={testAi} name="test" value={p} formNoValidate>Test {p === "gemini" ? "Gemini" : "Claude"}</button>
          </fieldset>
        ))}
        <button className="pri">Save AI settings</button>
      </form>
      </div>

      <form action={saveRegister} className="card">
        <h2>Registered voters by LGA</h2>
        <p className="mut">
          Type INEC&apos;s published register for each LGA. Entry forms and approvals then flag any report whose registered
          figure differs from it, or whose accredited voters go above it. Leave a box blank if you do not have the figure.
        </p>
        <p>{official.size ? <>{official.size} of 21 LGAs on file, {total.toLocaleString("en-NG")} voters.</> : <span className="mut">No figures yet.</span>}</p>
        {register.error && <p className="bad">Could not load the register. Run 009_candidates_register.sql if you have not.</p>}
        {Object.entries(SENATE_DISTRICTS).map(([district, lgas]) => (
          <fieldset key={district} style={{ border: 0, padding: 0, margin: "8px 0" }}>
            <legend className="mut">{district}</legend>
            <div className="fields">
              {lgas.map((l) => (
                <label key={l}>{l}
                  <input name={`r-${l}`} inputMode="numeric" defaultValue={official.get(l)?.toString() ?? ""} placeholder="Registered voters" />
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        <label>Source<input name="source" defaultValue={source} maxLength={200} placeholder="e.g. INEC register of voters, 2026" /></label>
        <button className="pri">Save registered voters</button>
      </form>
    </Shell>
  );
}
