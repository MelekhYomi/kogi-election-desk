"use client";
import { useEffect, useState } from "react";

/** Days, hours and minutes to polls opening (08:30 Lagos time, when INEC opens polling units). */
export default function Countdown({ day }: { day: string }) {
  const target = Date.parse(`${day}T08:30:00+01:00`);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <div className="count" aria-hidden="true">&nbsp;</div>;
  const left = Math.max(0, target - now);
  if (!left) return <div className="count"><b>Polls are open</b></div>;
  const d = Math.floor(left / 86_400_000), h = Math.floor((left % 86_400_000) / 3_600_000), m = Math.floor((left % 3_600_000) / 60_000);
  return (
    <div className="count" role="timer" aria-label={`${d} days, ${h} hours and ${m} minutes to polls opening`}>
      <span><b>{d}</b>days</span><span><b>{h}</b>hours</span><span><b>{m}</b>minutes</span>
    </div>
  );
}
