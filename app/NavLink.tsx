"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLink({ href, label, sub, exact }: { href: string; label: string; sub?: boolean; exact?: boolean }) {
  const path = usePathname();
  const here = path === href || (!exact && path.startsWith(`${href}/`));
  return <Link href={href} className={sub ? "sub" : undefined} aria-current={here ? "page" : undefined}>{label}</Link>;
}
