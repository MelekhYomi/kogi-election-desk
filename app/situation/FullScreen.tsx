"use client";
import { useEffect, useState } from "react";

/** Puts the situation room on the whole screen (for a wall TV), and shows the Lagos time. */
export default function FullScreen() {
  const [clock, setClock] = useState("");
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="row" style={{ alignItems: "center" }}>
      <span className="clock" aria-label="Lagos time">{clock}</span>
      <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}>Full screen</button>
    </span>
  );
}
