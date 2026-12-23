"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Picks up new data every 30 seconds without clearing anything being typed. */
export default function Refresh({ every = 30 }: { every?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}
