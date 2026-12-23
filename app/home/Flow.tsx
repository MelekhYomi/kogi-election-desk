"use client";
import { useEffect, useState } from "react";

const STEPS: { title: string; who: string; text: string; icon: React.ReactNode }[] = [
  {
    title: "Sent from the polling unit", who: "Field agent",
    text: "The agent photographs the result sheet, the phone adds its location, and the figures go in. No signal? They wait on the phone.",
    icon: <path d="M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm4 15h.01M9 7h6M9 10h6M9 13h3" />,
  },
  {
    title: "Location checked", who: "The desk, automatically",
    text: "The location is measured against the polling unit. A result sent from far away, or from outside Kogi, is flagged before anyone counts it.",
    icon: <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z" />,
  },
  {
    title: "Checked by a second person", who: "Supervisor",
    text: "A supervisor compares the figures with the sheet photo and INEC's register. Nobody can approve their own entry.",
    icon: <path d="M9 12l2 2 4-4M12 3l7 3v6c0 4.5-3 7.7-7 9-4-1.3-7-4.5-7-9V6l7-3Z" />,
  },
  {
    title: "Cross-checked with IReV", who: "Server room",
    text: "INEC's IReV sheets are typed in for priority LGAs. Any difference from the field figures is flagged at once.",
    icon: <path d="M4 7h10M4 12h16M4 17h10M17 5l3 2-3 2M17 15l3 2-3 2" />,
  },
  {
    title: "Live on the results desk", who: "Owner and team",
    text: "Approved figures add up by LGA, district and seat, on a map and a wall screen that refreshes every 15 seconds.",
    icon: <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />,
  },
];

/** How a result travels, played as a slow loop; click a step to hold it. */
export default function Flow() {
  const [i, setI] = useState(0);
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % STEPS.length), 4000);
    return () => clearInterval(t);
  }, [held]);
  const s = STEPS[i];
  return (
    <div className="flow">
      <ol className="flow-steps" role="tablist" aria-label="How a result travels">
        {STEPS.map((st, k) => (
          <li key={st.title}>
            <button type="button" role="tab" aria-selected={k === i} className={k === i ? "on" : k < i ? "done" : ""}
              onClick={() => { setI(k); setHeld(true); }}>
              <span className="flow-dot"><svg viewBox="0 0 24 24" aria-hidden="true">{st.icon}</svg></span>
              <span className="flow-t">{st.title}</span>
              {k === i && !held && <span className="flow-bar" key={i} />}
            </button>
          </li>
        ))}
      </ol>
      <div className="flow-panel" role="tabpanel" key={i}>
        <span className="eyebrow">Step {i + 1} of {STEPS.length} · {s.who}</span>
        <h3>{s.title}</h3>
        <p>{s.text}</p>
        {held && <button type="button" className="linkish" onClick={() => setHeld(false)}>Play the steps again</button>}
      </div>
    </div>
  );
}
