"use client";
import { useEffect, useState } from "react";

/** Shows or hides the side menu. The choice is kept on this computer, so it holds from page to page. */
export default function SideToggle() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => setHidden(document.documentElement.classList.contains("side-off")), []);
  const flip = () => {
    const next = !hidden;
    setHidden(next);
    document.documentElement.classList.toggle("side-off", next);
    try { localStorage.setItem("side", next ? "off" : "on"); } catch {}
  };
  return (
    <button type="button" className="side-toggle" onClick={flip} aria-pressed={hidden}
      aria-label={hidden ? "Show menu" : "Hide menu"} title={hidden ? "Show menu" : "Hide menu"}>
      <span aria-hidden="true">☰</span> {hidden ? "Show menu" : "Hide menu"}
    </button>
  );
}
