import Link from "@/components/link";
import { AutoRefresh } from "@/components/forms";
import { Nav } from "@/components/nav";
import { query, requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireMember();
  const gm = user.role === "gm";
  const [title, pending] = await query(async (t) => [
    (await t.q("select title from portal.campaign"))[0]?.title as string,
    gm ? Number((await t.q("select count(*)::int as n from portal.change_requests where status = 'pending'"))[0].n) : 0,
  ] as const);
  const links = gm
    ? [{ href: "/gm", label: "Стол", also: ["/hero", "/gm/hero", "/gm/level"] }, { href: "/story", label: "Хроника" }, { href: "/gm/requests", label: "Запросы", badge: pending }, { href: "/gm/secrets", label: "Тайны" }, { href: "/gm/more", label: "Ещё", also: ["/gm/people", "/gm/settings", "/gm/history", "/party"] }]
    : [...(user.slug ? [{ href: `/hero/${user.slug}`, label: "Мой герой" }] : []), { href: "/story", label: "Хроника" }, { href: "/party", label: "Партия" }];
  return <>
    <header className="top">
      <Link href="/" className="brand">{title}</Link>
      <Nav links={links} />
      <span className="soft">{user.name}</span>
    </header>
    <main className="page">{children}</main>
    <AutoRefresh />
  </>;
}
