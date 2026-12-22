import Link from "next/link";

const PAGES = [["", "Users"], ["/parties", "Parties"], ["/settings", "Settings"]];

/** Sub-menu shared by the admin pages, plus the result message from the last action. */
export default function AdminTabs({ here, msg, messages }: { here: string; msg?: string; messages: Record<string, [string, boolean]> }) {
  const note = msg ? messages[msg] : undefined;
  return (
    <>
      <nav className="tabs">
        {PAGES.map(([path, label]) => <Link key={path} href={`/admin${path}`} aria-current={path === here ? "page" : undefined}>{label}</Link>)}
      </nav>
      {note && <p role="status" className={note[1] ? "ok" : "bad"}>{note[0]}</p>}
    </>
  );
}
