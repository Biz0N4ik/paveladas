"use client";
import Link, { useBase } from "./link";
import { usePathname } from "next/navigation";
export function Nav({ links }: { links: { href: string; label: string; badge?: number; also?: string[] }[] }) {
  const path = usePathname().slice(useBase().length);
  return <nav className="nav" aria-label="Разделы">{links.map((l) => {
    const on = path === l.href || (l.href !== "/gm" && path.startsWith(l.href)) || l.also?.some((a) => path.startsWith(a));
    return <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined}>{l.label}{!!l.badge && <b aria-label={`новых: ${l.badge}`}>{l.badge}</b>}</Link>;
  })}</nav>;
}
