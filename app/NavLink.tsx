"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLink({ href, label }: { href: string; label: string }) {
  return <Link href={href} aria-current={usePathname() === href ? "page" : undefined}>{label}</Link>;
}
