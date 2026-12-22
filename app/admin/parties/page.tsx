import { requireRole } from "@/lib/auth";
import { userClient } from "@/lib/supabase";
import Shell from "../../Shell";
import AdminTabs from "../AdminTabs";
import { deleteParty, importParties, saveParty } from "../actions";

const MESSAGES: Record<string, [string, boolean]> = {
  saved: ["Party saved.", true],
  deleted: ["Party deleted.", true],
  imported: ["List imported. New parties were added and names updated; nothing was deleted.", true],
  badparty: ["Use a short party code: capital letters and numbers only, up to 8.", false],
  badimport: ["Put one party per line, code first, then a comma and the name (up to 100 lines).", false],
  inuse: ["That party already has votes entered, so it cannot be deleted. Hide it instead.", false],
  failed: ["That did not work. Try again.", false],
};

export default async function Parties({ searchParams }: { searchParams: Promise<{ msg?: string }> }) {
  const me = await requireRole("admin");
  const { msg } = await searchParams;
  const db = await userClient();
  const { data: parties, error } = await db.from("parties").select("code, name, active").order("active", { ascending: false }).order("code");
  const shown = parties?.filter((p) => p.active).length ?? 0;

  return (
    <Shell me={me} title="Parties">
      <AdminTabs here="/parties" msg={msg} messages={MESSAGES} />
      <div className="card mut">
        Every entry form asks for votes for each shown party, in this order. Show only the parties on the ballot,
        and settle the list before counting starts: changing it mid-count makes earlier entries incomplete.
      </div>
      {error && <p className="bad">Could not load parties. Run 007_admin_settings.sql if you have not.</p>}
      <div className="halves">
      <form action={saveParty} className="card" style={{ margin: 0 }}>
        <h2>Add a party</h2>
        <div className="fields">
          <label>Code<input name="code" maxLength={8} required placeholder="e.g. APC" /></label>
          <label>Full name<input name="name" maxLength={80} placeholder="e.g. All Progressives Congress" /></label>
        </div>
        <button className="pri">Add party</button>
      </form>
      <form action={importParties} className="card" style={{ margin: 0 }}>
        <h2>Import or update a list</h2>
        <p className="mut">One party per line: code, then a comma and the full name. You can paste from a spreadsheet.
          Existing codes get the new name; parties not in the list are left as they are.</p>
        <textarea name="list" rows={4} required aria-label="Party list" placeholder={"APC, All Progressives Congress\nPDP, Peoples Democratic Party"} />
        <p><button className="pri">Import</button></p>
      </form>
      </div>
      <h2 style={{ marginTop: 20 }}>Parties ({shown} shown of {parties?.length ?? 0})</h2>
      <div className="cards">
      {parties?.map((p) => (
        <div key={p.code} className="card">
          <form action={saveParty} className="row">
            <input type="hidden" name="code" value={p.code} />
            <b style={{ minWidth: 56 }}>{p.code}</b>
            <input name="name" defaultValue={p.name} placeholder="Full name" aria-label={`${p.code} full name`} maxLength={80} style={{ flex: 1 }} />
            <button>Save name</button>
          </form>
          <div className="row" style={{ marginTop: 8 }}>
            <span className={p.active ? "ok" : "mut"}>{p.active ? "Shown on entry forms" : "Hidden"}</span>
            <span className="row">
              <form action={saveParty}>
                <input type="hidden" name="code" value={p.code} />
                <input type="hidden" name="name" value={p.name} />
                <input type="hidden" name="active" value={p.active ? "no" : "yes"} />
                <button>{p.active ? "Hide" : "Show"}</button>
              </form>
              <form action={deleteParty}>
                <input type="hidden" name="code" value={p.code} />
                <button className="bad">Delete</button>
              </form>
            </span>
          </div>
        </div>
      ))}
      </div>
    </Shell>
  );
}
