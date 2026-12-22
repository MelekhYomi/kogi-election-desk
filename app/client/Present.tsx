"use client";
import { useEffect, useState } from "react";

/** Presentation mode: hides the side menu and fills the screen, for showing the report on a TV or projector. */
export default function Present() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    document.documentElement.classList.toggle("present", on);
    return () => document.documentElement.classList.remove("present");
  }, [on]);
  useEffect(() => {
    const leave = () => { if (!document.fullscreenElement) setOn(false); };
    document.addEventListener("fullscreenchange", leave);
    return () => document.removeEventListener("fullscreenchange", leave);
  }, []);
  const toggle = async () => {
    if (!on) {
      setOn(true);
      await document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      setOn(false);
      if (document.fullscreenElement) await document.exitFullscreen().catch(() => {});
    }
  };
  return <button onClick={toggle} className={on ? undefined : "pri"}>{on ? "Exit presentation" : "Present full screen"}</button>;
}
