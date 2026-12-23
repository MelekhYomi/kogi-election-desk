"use client";
import { useEffect, useState } from "react";

/** Live countdown to polls opening (08:30 Lagos time, when INEC opens polling units), ticking each second. */
export default function Countdown({ day }: { day: string }) {
  const target = Date.parse(`${day}T08:30:00+01:00`);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <div className="count" aria-hidden="true"><span><b>&nbsp;</b>&nbsp;</span></div>;
  const left = Math.max(0, target - now);
  if (!left) return <div className="count live"><b>Polls are open</b></div>;
  const parts: [number, string][] = [
    [Math.floor(left / 86_400_000), "days"], [Math.floor((left % 86_400_000) / 3_600_000), "hours"],
    [Math.floor((left % 3_600_000) / 60_000), "minutes"], [Math.floor((left % 60_000) / 1000), "seconds"],
  ];
  return (
    <div className="count" role="timer" aria-label={`${parts[0][0]} days, ${parts[1][0]} hours and ${parts[2][0]} minutes to polls opening`}>
      {parts.map(([v, l]) => (
        <span key={l}><b key={v} className="tick">{String(v).padStart(l === "days" ? 1 : 2, "0")}</b>{l}</span>
      ))}
    </div>
  );
}
