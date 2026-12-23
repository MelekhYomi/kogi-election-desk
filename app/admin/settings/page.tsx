import { requireRole } from "@/lib/auth";
import { adminClient, userClient } from "@/lib/supabase";
import { aiConfig, DEFAULT_MODEL, type Provider } from "@/lib/ai";
import { SENATE_DISTRICTS } from "@/lib/kogi";
import { KOGI_WARDS } from "@/lib/wards";
import Shell from "../../Shell";
import AdminTabs from "../AdminTabs";
import { importUnits, saveAi, savePriority, saveRegister, saveRules, testAi } from "../actions";
import { getSettings, GPS_MODES, LEVELS } from "@/lib/settings";
import { TOTAL_UNITS } from "@/lib/units";

const MESSAGES: Record<string, [string, boolean]> = {
  priority: ["Priority LGAs saved.", true],
  aisaved: ["AI settings saved.", true],
  "testok-gemini": ["Gemini answered. The key and model work.", true],
  "testok-anthropic": ["Claude answered. The key and model work.", true],
  "testbad-gemini": ["Gemini did not answer. Check the key, the model name and your Google AI Studio limits.", false],
  "testbad-anthropic": ["Claude did not answer. Check the key, the model name and your Claude Console credit.", false],
  nokey: ["Save a key for that provider first.", false],
  invalid: ["Choose one of the options shown.", false],
  rules: ["Reporting rules saved.", true],
  badradius: ["The distance must be between 50 and 50,000 metres.", false],
  units: ["Polling unit file imported.", true],
  badunits: ["No usable rows. The file needs a polling unit code column (e.g. 22/01/01/001) and latitude, longitude or registered voters.", false],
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
  const [priority, saved, active, register, rules, unitInfo] = await Promise.all([
    db.from("priority_lgas").select("lga"),
    adminClient().from("ai_settings").select("*").maybeSingle().then((r) => r.data as Record<string, string> | null, () => null),
    aiConfig(),
    db.from("lga_register").select("lga, registered, source"),
    getSettings(db),
    db.from("unit_info").select("lat, registered", { count: "exact", head: false }).limit(5000),
  ]);
  const withGps = (unitInfo.data ?? []).filter((u) => u.lat != null).length;
  const withReg = (unitInfo.data ?? []).filter((u) => u.registered != null).length;
  const official = new Map((register.data ?? []).map((r) => [r.lga as string, r.registered as number]));
  const source = (register.data?.[0]?.source as string) ?? "";
  const total = [...official.values()].reduce((a, b) => a + b, 0);
  const chosen = new Set((priority.data ?? []).map((p) => p.lga as string));
  const units = (lga: string) => KOGI_WARDS[lga].reduce((s, [, n]) => s + n, 0);
  const sheets = [...chosen].reduce((s, l) => s + units(l), 0);

  return (
    <Shell me={me} title="Settings">
      <AdminTabs here="/settings" msg={msg} messages={MESSAGES} />

      <form action={saveRules} className="card">
        <h2>Reporting rules</h2>
        <p className="mut">These switches take effect at once for every user. Settle them before counting starts.</p>
        <div className="fields">
          <label>Who reports what
            <select name="reporting_level" defaultValue={rules.reporting_level}>
              {Object.entries(LEVELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Field agent location (GPS)
            <select name="gps_mode" defaultValue={rules.gps_mode}>
              {Object.entries(GPS_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Flag a report sent from further than (metres)
            <input name="gps_radius_m" type="number" min={50} max={50000} step={50} defaultValue={rules.gps_radius_m} />
          </label>
        </div>
        <div className="checks">
          <label><input type="checkbox" name="photo_required" value="yes" defaultChecked={rules.photo_required} /> Result-sheet photo required on every polling unit report</label>
          <label><input type="checkbox" name="show_candidates" value="yes" defaultChecked={rules.show_candidates} /> Show candidate names on forms and results</label>
          <label><input type="checkbox" name="show_candidate_photos" value="yes" defaultChecked={rules.show_candidate_photos} /> Show candidate photos</label>
        </div>
        <p className="mut">
          Polling units: field agents sign in on their phones and send each unit&apos;s result, with a photo and their location.
          LGA totals: server room agents type totals that field agents send by phone or chat. Both: either way; an approved LGA total
          takes the place of that LGA&apos;s polling units on the results report. The location check uses each unit&apos;s GPS point
          from the file below; without one, the app can only check the report came from inside Kogi.
        </p>
        <button className="pri">Save reporting rules</button>
      </form>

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

      <form action={importUnits} className="card">
        <h2>Polling unit GPS points and registered voters</h2>
        <p className="mut">
          Upload INEC&apos;s polling unit workbook saved as CSV. It needs a column with each unit&apos;s code (e.g. 22/01/01/001),
          and any of: latitude, longitude, registered voters. Units are matched by code; other columns are ignored.
        </p>
        <p>{unitInfo.error ? <span className="bad">Run 011_unit_reports.sql first.</span>
          : <>{withGps.toLocaleString("en-NG")} of {TOTAL_UNITS.toLocaleString("en-NG")} units have a GPS point; {withReg.toLocaleString("en-NG")} have registered voters.</>}</p>
        <input type="file" name="file" accept=".csv,text/csv" required aria-label="Polling unit CSV file" />
        <p><button className="pri">Import</button></p>
      </form>
    </Shell>
  );
}
