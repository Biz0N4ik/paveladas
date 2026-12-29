import Link, { A, Media } from "@/components/link";
import { setShown } from "@/app/actions";
import { ActButton, Editor } from "@/components/forms";
import { NpcChecks } from "@/components/npc-checks";
import { day, Markdown, Portrait, VisTag } from "@/components/ui";
import { NPC_SELECT } from "@/lib/creatures";
import { lastSession, nextGame } from "@/lib/queries";
import { query, requireMember } from "@/lib/session";

const TABS = { journal: "Сессии", quests: "Задания", npcs: "NPC", world: "Мир", comic: "Комикс" };
const KIND: Record<string, string> = { event: "Событие", clue: "Зацепка", place: "Место" };
const STATUS: Record<string, string> = { active: "Активные", paused: "Отложенные", done: "Выполненные", failed: "Проваленные" };

export default async function Story({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireMember(), gm = user.role === "gm";
  const wanted = (await searchParams).tab ?? "journal", tab = Object.hasOwn(TABS, wanted) ? wanted : "journal";
  const { last, next, rows, heroes } = await query(async (t) => ({
    last: await lastSession(t), next: await nextGame(t),
    rows: tab === "comic" ? await t.q("select c.*, (select p.media_id from portal.comic_panels p where p.comic_id = c.id and p.media_id is not null order by p.sort limit 1) as media_id from portal.comics c order by created_at desc") : tab === "quests" ? await t.q("select * from portal.quests order by array_position(array['active','paused','done','failed'], status), created_at desc")
      : tab === "npcs" ? await t.q(NPC_SELECT)
      : await t.q(`select *, happened_on::text as happened_on from portal.campaign_entries where ${tab === "journal" ? "kind in ('session', 'event')" : "kind in ('clue', 'place')"} order by session_no asc nulls last, created_at asc`),
    heroes: await t.q<{ id: string; name: string }>("select id, name from portal.characters order by sort"),
  }));
  const name = (id: string | null) => heroes.find((h) => h.id === id)?.name;
  const tools = (entity: "quests" | "npcs" | "campaign_entries", r: any) => gm && <div className="row"><Editor entity={entity} heroes={heroes} row={{ ...r, visibility: r.visibility === "character" ? `character:${r.character_id}` : r.visibility, created_at: undefined }} />{r.visibility === "gm" ? <>
    <details className="give"><summary className="btn">Показать герою</summary><div className="row">{heroes.map((h) => <ActButton key={h.id} act={setShown.bind(null, entity, r.id, true, h.id)} confirm={`Точно? Увидит только ${h.name}`}>{h.name}</ActButton>)}</div></details>
    <ActButton act={setShown.bind(null, entity, r.id, true)} className="link" confirm="Точно показать всем?">Показать партии</ActButton></>
    : <ActButton act={setShown.bind(null, entity, r.id, false)} className="link">Спрятать</ActButton>}</div>;
  const vis = (r: any) => (gm || r.visibility !== "party") && <VisTag visibility={r.visibility} hero={gm ? name(r.character_id) : "вы и Мастер"} />;

  return <>
    <h1 className="page-title">Хроника</h1>
    {tab === "journal" && next && <p className="under">Ближайшая игра: {day(new Date(next))}</p>}
    {tab === "journal" && last && <section className="last"><h2>В прошлый раз</h2><p className="last-text">{last.summary || last.title}</p><p>{last.session_no !== null && `Сессия ${last.session_no}: `}«{last.title}»</p></section>}
    <nav className="tabs tabs-dark" aria-label="Разделы хроники">{Object.entries(TABS).map(([k, l]) => <Link key={k} href={k === "journal" ? "/story" : `/story?tab=${k}`} aria-current={k === tab ? "page" : undefined}>{l}</Link>)}</nav>
    {tab === "comic" ? <>
      {rows.length ? <ul className="shelf">{rows.map((r) => <li key={r.id}><Link href={`/story/comic/${r.id}`}>{r.media_id && <Media id={r.media_id} alt="" />}<span>{r.subtitle && <small>{r.subtitle}</small>}<strong>{r.title}</strong></span></Link>{vis(r)}</li>)}</ul>
        : <section className="sheet soon"><h2>Комикс в разработке</h2><p>Здесь появится комикс о приключениях партии.</p></section>}
      {gm && <section className="sheet"><Editor entity="comics" heroes={heroes} /></section>}
    </> : <section className="sheet">
      {gm && (tab === "npcs"
        ? <p className="soft">Новых NPC создаёт и выводит на стол страница <Link href="/gm/creatures">«Существа»</Link>.</p>
        : <Editor entity={tab === "quests" ? "quests" : "campaign_entries"} heroes={heroes} />)}
      {!rows.length && <p className="empty">{gm ? "Пока пусто. Добавьте первую запись: по умолчанию её видите только вы." : "Мастер ещё ничего сюда не добавил."}</p>}
      {(tab === "journal" || tab === "world") && <ol className="tale">{rows.map((r) => <li key={r.id}>
        <span className="tale-no">{r.kind === "session" ? r.session_no ?? "•" : "•"}</span>
        <div><h2>{r.title}</h2><p className="soft">{[r.kind !== "session" && KIND[r.kind], r.happened_on && day(r.happened_on)].filter(Boolean).join(", ")} {vis(r)}</p>
          {r.media_id && <A href={`/media/${r.media_id}`} target="_blank" rel="noreferrer" aria-label={`Открыть картинку: ${r.title}`}><Media className="scene" id={r.media_id} alt="" loading="lazy" /></A>}
          {r.summary && r.id !== last?.id && <p className="lead">{r.summary}</p>}{r.body && <Markdown text={r.body} />}{tools("campaign_entries", r)}</div></li>)}</ol>}
      {tab === "quests" && Object.keys(STATUS).filter((k) => rows.some((r) => r.status === k)).map((k) => <div key={k} className={`block quests-${k}`}><h2>{STATUS[k]}</h2><ul className="plain">{rows.filter((r) => r.status === k).map((r) => <li key={r.id}><strong>{r.title}</strong> {vis(r)}{r.body && <Markdown text={r.body} />}{tools("quests", r)}</li>)}</ul></div>)}
      {tab === "npcs" && <ul className="roster">{rows.map((r) => <li key={r.id}>{r.media_id ? <A className="portrait-link" href={`/media/${r.media_id}`} target="_blank" rel="noreferrer" title="Открыть портрет"><Portrait media={r.media_id} name={r.name} /></A> : <Portrait media={null} name={r.name} />}<div><strong>{r.name}</strong> {vis(r)}<p className="soft">{[r.role, r.place].filter(Boolean).join(", ")}</p>{r.body && <Markdown text={r.body} />}{tools("npcs", r)}{gm && <NpcChecks name={r.name} stats={{ str: r.str ?? null, dex: r.dex ?? null, con: r.con ?? null, int: r.int ?? null, wis: r.wis ?? null, cha: r.cha ?? null, saves: r.saves ?? "", skills: r.skills ?? "" }} />}</div></li>)}</ul>}
    </section>}
  </>;
}
