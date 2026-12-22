
/** The result message from the last admin action. The admin pages themselves are in the side menu. */
export default function AdminTabs({ msg, messages }: { here?: string; msg?: string; messages: Record<string, [string, boolean]> }) {
  const note = msg ? messages[msg] : undefined;
  return (
    <>
      {note && <p role="status" className={note[1] ? "ok" : "bad"}>{note[0]}</p>}
    </>
  );
}
