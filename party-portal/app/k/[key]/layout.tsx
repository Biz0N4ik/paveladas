import Link from "@/components/link";
import { importCampaign } from "@/app/actions";
import { ActionForm, AutoRefresh } from "@/components/forms";
import { Nav } from "@/components/nav";
import { currentUser, query, requireMember } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Экран получает только свою страницу, без шапки и навигации: все остальные страницы для него закрыты.
  if ((await currentUser())?.role === "screen") return <>{children}</>;
  const user = await requireMember();
  const gm = user.role === "gm";
  const [title, pending] = await query(async (t) => [
    (await t.q("select title from portal.campaign"))[0]?.title as string | undefined,
    gm ? Number((await t.q("select count(*)::int as n from portal.change_requests where status = 'pending'"))[0].n) : 0,
  ] as const);
  if (!title) return <main className="gate"><section className="sheet"><h1>Кабинет пуст</h1>
    {gm ? <><p>Выберите файл кампании: в нём герои, хроника, тайны и картинки. Файл уйдёт сразу в вашу базу.</p>
      <ActionForm action={importCampaign} submit="Загрузить кампанию"><label className="field"><span>Файл .campaign</span><input type="file" name="file" required /></label></ActionForm>
      <p className="soft" style={{ marginTop: 12 }}>Скачали с сайта резервную копию <code>.json</code>? <a href="/convert.html">Сконвертируйте её в .campaign</a> — всё происходит в браузере, файл никуда не отправляется.</p></>
      : <p>Мастер ещё не загрузил кампанию.</p>}</section></main>;
  const links = gm
    ? [{ href: "/gm", label: "Стол", also: ["/hero", "/gm/hero", "/gm/level"] }, { href: "/gm/screen", label: "Экран" }, { href: "/story", label: "Хроника" }, { href: "/gm/requests", label: "Запросы", badge: pending }, { href: "/gm/secrets", label: "Тайны" }, { href: "/gm/more", label: "Ещё", also: ["/gm/people", "/gm/settings", "/gm/history", "/party"] }]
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
