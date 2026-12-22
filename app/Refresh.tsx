"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Picks up new data every 30 seconds without clearing anything being typed. */
export default function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 30000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
