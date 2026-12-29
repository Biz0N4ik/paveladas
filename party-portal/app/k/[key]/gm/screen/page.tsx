import Link, { Media } from "@/components/link";
import { showOnScreen } from "@/app/actions";
import { ActButton } from "@/components/forms";
import { query, requireGm } from "@/lib/session";

export default async function ScreenControl() {
  await requireGm();
  const { now, heroes, npcs, entries, pictures, battles } = await query(async (t) => ({
    now: (await t.q<{ kind: string; title: string | null }>(
      `select s.kind, coalesce(c.name, n.name, e.title, m.title, b.title) as title from portal.screen s
       left join portal.characters c on s.kind = 'hero' and c.id = s.ref
       left join portal.npcs n on s.kind = 'npc' and n.id = s.ref
       left join portal.campaign_entries e on s.kind = 'entry' and e.id = s.ref
       left join portal.media m on s.kind = 'media' and m.id = s.ref
       left join portal.battles b on s.kind = 'combat' and b.id = s.ref`))[0],
    battles: await t.q<{ id: string; title: string }>("select id, title from portal.battles order by sort, title"),
    heroes: await t.q<{ id: string; name: string }>("select id, name from portal.characters order by sort"),
    npcs: await t.q<{ id: string; name: string; media_id: string | null }>("select id, name, media_id from portal.npcs order by name"),
    entries: await t.q<{ id: string; title: string; kind: string; happened_on: string | null }>(
      "select id, title, kind, happened_on::text as happened_on from portal.campaign_entries where kind in ('session', 'event', 'clue', 'place') order by session_no desc nulls first, created_at desc"),
    pictures: await t.q<{ id: string; title: string }>("select id, title from portal.media order by title, id"),
  }));
  const KIND: Record<string, string> = { hero: "Герой", npc: "NPC", entry: "Запись", media: "Картинка", combat: "Поле боя" };
  const current = !now || now.kind === "blank" ? "Экран погашен" : `${KIND[now.kind] ?? ""}: ${now.title ?? "без названия"}`;
  const Head = ({ title, link }: { title: string; link?: { href: string; label: string } }) => <div className="tv-head">
    <h2>{title}</h2>{link && <Link className="btn btn-quiet" href={link.href}>{link.label}</Link>}
  </div>;
  return <>
    <h1 className="page-title">Экран для телевизора</h1>
    <section className="sheet tv-control">
      <p className="soft">Откройте ссылку экрана на телевизоре (её создают в «Ещё» → «Доступ»). Экран сам обновится через несколько секунд после нажатия.</p>
      <p className="tv-now"><strong>Сейчас на экране:</strong> {current}</p>
      <div className="row tv-actions">
        <Link className="btn btn-main" href="/screen" target="_blank">Посмотреть, как на экране</Link>
        <ActButton act={showOnScreen.bind(null, "blank")} className="btn">Погасить экран</ActButton>
      </div>
    </section>
    <section className="sheet"><Head title="Поле боя" link={{ href: "/gm/battle", label: "Открыть «Бой»" }} />
      <p className="soft">Показать поле с фишками. Двигать и назначать цели можно в разделе «Бой», экран обновится сам.</p>
      <div className="pick-grid tv-grid">{battles.map((b) => <ActButton key={b.id} act={showOnScreen.bind(null, "combat", b.id)} className="pick-btn">{b.title}</ActButton>)}</div>
      {battles.length === 0 && <p className="empty">Полей ещё нет. Создайте поле в разделе «Бой».</p>}
    </section>
    <section className="sheet"><Head title="Герои" />
      <div className="pick-grid tv-grid">{heroes.map((h) => <ActButton key={h.id} act={showOnScreen.bind(null, "hero", h.id)} className="pick-btn">{h.name}</ActButton>)}</div>
    </section>
    <section className="sheet"><Head title="NPC" link={{ href: "/gm/creatures", label: "Библиотека существ" }} />
      <div className="pick-grid tv-grid">{npcs.map((n) => <ActButton key={n.id} act={showOnScreen.bind(null, "npc", n.id)} className="pick"><span className="pick-face">{n.media_id ? <Media id={n.media_id} alt="" loading="lazy" /> : <span aria-hidden="true">{n.name.trim()[0]}</span>}</span><span className="pick-name">{n.name}</span></ActButton>)}</div>
      {npcs.length === 0 && <p className="empty">NPC ещё нет.</p>}
    </section>
    <section className="sheet"><Head title="Записи Хроники" link={{ href: "/story", label: "Хроника" }} />
      <div className="pick-grid tv-grid">{entries.map((e) => <ActButton key={e.id} act={showOnScreen.bind(null, "entry", e.id)} className="pick-btn">{e.title}</ActButton>)}</div>
    </section>
    <section className="sheet"><Head title="Картинки" />
      <p className="soft">Карты, handouts и всё, что загружено. Экран покажет картинку целиком.</p>
      <div className="pick-grid tv-grid">{pictures.map((p) => <ActButton key={p.id} act={showOnScreen.bind(null, "media", p.id)} className="pick"><span className="pick-face"><Media id={p.id} alt="" loading="lazy" /></span><span className="pick-name">{p.title || "Без названия"}</span></ActButton>)}</div>
    </section>
  </>;
}
