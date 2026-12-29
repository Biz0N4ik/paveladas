import Link from "@/components/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Conditions, CancelRequest, HpPanel, Inspiration, ItemUse, NoteForm, RequestForm, Resources, Rest, PayHp } from "@/components/play";
import { History } from "@/components/history";
import { LevelDiff } from "@/components/level";
import { Markdown, NotSet, Picture, Portrait, Unconfirmed, day, when } from "@/components/ui";
import { REQUEST_FIELDS } from "@/lib/entities";
import { hero, history, lastSession, nextGame, requests, type FullHero } from "@/lib/queries";
import { ABILITIES, ABILITY_KEYS, mod, proposeLevelUp, signed, SKILL_KEYS, SKILLS, type Ability } from "@/lib/rules";
import { query, requireMember } from "@/lib/session";

const TABS = { fight: "Бой", skills: "Навыки", items: "Вещи", magic: "Магия", about: "Герой", log: "Правки" };
type Tab = keyof typeof TABS;
const STATUS: Record<string, string> = { pending: "Ждёт Мастера", approved: "Одобрен", rejected: "Отклонён", cancelled: "Отменён" };

export default async function HeroPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { slug } = await params;
  const user = await requireMember();
  const wanted = (await searchParams).tab ?? "fight";
  const data = await query(async (t) => {
    const h = await hero(t, slug);
    if (!h) return null;
    const tab = wanted;
    return {
      h, last: await lastSession(t), next: await nextGame(t),
      rules: tab === "fight" ? await t.q("select id, title, body, hp_costs from portal.homebrew_rules where enabled and character_id = $1 order by title", [h.c.id]) : [],
      note: tab === "about" ? ((await t.q("select body from portal.player_notes where character_id = $1", [h.c.id]))[0]?.body as string) ?? "" : "",
      reqs: tab === "log" ? await requests(t, "r.character_id = $1", [h.c.id]) : [],
      log: tab === "log" ? await history(t, h.c.id) : [],
    };
  });
  if (!data) notFound(); // чужая карточка неотличима от несуществующей
  const { h, last, next, rules, note, reqs, log } = data;
  const { c, stats: s } = h;
  const magic = h.spells.length > 0 || h.resources.some((r) => r.kind === "slot");
  const tabs = (Object.keys(TABS) as Tab[]).filter((k) => k !== "magic" || magic);
  const tab = tabs.includes(wanted as Tab) ? (wanted as Tab) : "fight";
  const gm = user.role === "gm";
  const init = s.initiative ?? (s.dex === null ? null : mod(s.dex));
  const pp = passive(s, "perception");

  return <article className="sheet hero">
    <header className="hero-head">
      <Portrait media={c.portrait_media_id} name={c.name} size="m" />
      <div><h1>{c.name}</h1>
        <p>{c.class_name ?? "Класс не указан"}, {c.level}-й уровень{c.subclass && `, ${c.subclass}`}</p>
        <p className="soft">{[c.species, c.background].filter(Boolean).join(", ")}</p></div>
      {gm && <div className="hero-gm"><Link className="btn" href={`/gm/hero/${slug}`}>Править лист</Link><Link className="btn" href={`/gm/level/${slug}`}>Поднять уровень</Link></div>}
    </header>

    <nav className="tabs" aria-label="Разделы листа">{tabs.map((k) => <Link key={k} href={`/hero/${slug}${k === "fight" ? "" : `?tab=${k}`}`} scroll={false} aria-current={k === tab ? "page" : undefined}>{TABS[k]}</Link>)}</nav>

    {tab === "fight" && <>
    <HpPanel key={c.id} id={c.id} hp={{ cur: s.hp_current, max: s.hp_max, temp: s.hp_temp }} deaths={[s.death_success, s.death_fail]} />
    <dl className="vitals">
      <Vital label="КД" value={s.ac} /><Vital label="Инициатива" value={init === null ? null : signed(init)} /><Vital label="Скорость" value={s.speed} unit="фт" />
      <Vital label="Мастерство" value={s.prof_bonus === null ? null : signed(s.prof_bonus)} /><Vital label="Пасс. внимательность" value={pp} />
    </dl>
    <div className="hero-state"><Conditions id={c.id} list={h.conditions} /><Inspiration id={c.id} on={s.inspiration} gm={gm} /></div>
    {next && <p className="recap"><strong>Ближайшая игра:</strong> {day(new Date(next))}</p>}
    {last && <p className="recap"><strong>В прошлый раз:</strong> {last.summary || last.title} <Link href="/story">Вся хроника</Link></p>}
      <Block title="Атаки">{h.attacks.length ? <ul className="plain">{h.attacks.map((a) => <li key={a.id} className="attack"><div><strong>{a.name}</strong>{!a.confirmed && <Unconfirmed />}{a.notes && <small className="soft">{a.notes}</small>}</div><span><b>{a.to_hit ?? "?"}</b><small>попадание</small></span><span><b>{a.damage ?? "?"}</b><small>урон</small></span></li>)}</ul> : <Empty gm={gm} slug={slug}>Атаки ещё не внесены.</Empty>}</Block>
      {h.resources.some((r) => r.kind === "pool") && <Block title="Ресурсы"><Resources list={h.resources.filter((r) => r.kind === "pool")} /></Block>}
      {magic && h.resources.some((r) => r.kind === "slot") && <Block title="Ячейки заклинаний"><Resources list={h.resources.filter((r) => r.kind === "slot")} /></Block>}
      <Block title="Умения">{h.features.length ? h.features.map((f) => <details key={f.id} className="fold"><summary>{f.name}{!f.confirmed && <Unconfirmed />}</summary><Markdown text={f.body || "Описание не внесено"} /></details>) : <Empty gm={gm} slug={slug}>Умения ещё не внесены.</Empty>}</Block>
      {rules.length > 0 && <Block title="Домашние правила">{rules.map((r) => <div key={r.id}><details className="fold"><summary>{r.title}</summary><Markdown text={r.body} /></details><PayHp rule={r.id} costs={r.hp_costs} /></div>)}</Block>}
      <Block title="Отдых"><Rest key={s.hit_dice_used} id={c.id} dice={Math.max(0, c.level - s.hit_dice_used)} die={s.hit_die} /></Block>
    </>}

    {tab === "skills" && <>
      <Block title="Характеристики"><div className="stats">{ABILITY_KEYS.map((k) => <div key={k} className="stat"><span>{ABILITIES[k][0]}</span><b>{s[k] === null ? "—" : signed(mod(s[k]!))}</b><small>{s[k] ?? "не указана"}</small></div>)}</div></Block>
      <Block title="Спасброски"><ul className="skills">{ABILITY_KEYS.map((k) => <SkillRow key={k} name={ABILITIES[k][0]} on={s.saves.includes(k) ? "prof" : undefined} value={bonus(s, k, s.saves.includes(k) ? 1 : 0)} />)}</ul></Block>
      <Block title="Навыки"><ul className="skills">{SKILL_KEYS.map((k) => { const t = s.skills[k]; return <SkillRow key={k} name={SKILLS[k][0]} hint={ABILITIES[SKILLS[k][1]][1]} on={t} value={bonus(s, SKILLS[k][1], t === "expert" ? 2 : t ? 1 : 0)} />; })}</ul></Block>
      <Block title="Пассивные проверки"><dl className="facts"><dt>Внимательность</dt><dd>{pp ?? <NotSet />}</dd><dt>Проницательность</dt><dd>{passive(s, "insight") ?? <NotSet />}</dd><dt>Анализ</dt><dd>{passive(s, "investigation") ?? <NotSet />}</dd></dl></Block>
      <Block title="Языки и владения"><dl className="facts"><dt>Языки</dt><dd>{s.languages ?? <NotSet />}</dd><dt>Владения</dt><dd>{s.proficiencies ?? <NotSet />}</dd></dl></Block>
    </>}

    {tab === "items" && <>
      <Block title="Монеты"><dl className="coins">{([["pp", "Платина"], ["gp", "Золото"], ["ep", "Электрум"], ["sp", "Серебро"], ["cp", "Медь"]] as const).filter(([k]) => s[k] !== null || k === "gp").map(([k, l]) => <div key={k} className={`coin coin-${k}`}><dt>{l}</dt><dd>{s[k] ?? "—"}</dd></div>)}</dl></Block>
      <Block title="Снаряжение">{h.items.length ? <ul className="plain">{h.items.map((i) => <li key={i.id} className={`item${i.qty === 0 ? " item-out" : ""}`}><div><strong>{i.name}</strong>{(i.consumable || i.qty !== 1) && <span className="qty">×{i.qty}</span>}{i.equipped && <span className="tag tag-party">Экипировано</span>}{!i.confirmed && <Unconfirmed />}{i.body && <Markdown text={i.body} />}{i.media_id && <Picture media={i.media_id} />}{i.weight !== null && <small className="soft weight">{(i.weight * i.qty).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} фнт</small>}</div>{i.consumable && i.qty > 0 && <ItemUse item={{ id: i.id, qty: i.qty }} />}</li>)}</ul> : <Empty gm={gm} slug={slug}>Снаряжение ещё не внесено.</Empty>}</Block>
      {!gm && <Block title="Получили или потеряли вещь?"><RequestForm id={c.id} /></Block>}
    </>}

    {tab === "magic" && <>
      <SpellNumbers s={s} classKey={c.class_key} />
      {h.resources.some((r) => r.kind === "slot") && <Block title="Ячейки"><Resources list={h.resources.filter((r) => r.kind === "slot")} /></Block>}
      {[...new Set(h.spells.map((x) => x.level))].map((lvl) => <Block key={lvl} title={lvl ? `${lvl}-й круг` : "Заговоры"}>{h.spells.filter((x) => x.level === lvl).map((x) => <details key={x.id} className="fold"><summary>{x.name}{!x.confirmed && <Unconfirmed />}</summary><Markdown text={x.body || "Описание не внесено"} /></details>)}</Block>)}
      {!h.spells.length && <Empty gm={gm} slug={slug}>Заклинания ещё не внесены.</Empty>}
    </>}

    {tab === "about" && <>
      {c.art_media_id && <Picture media={c.art_media_id} alt={`Портрет в полный рост: ${c.name}`} />}
      <Block title="О герое"><dl className="facts"><dt>Возраст</dt><dd>{c.age ?? <NotSet />}</dd><dt>Предыстория</dt><dd>{c.background ?? <NotSet />}</dd></dl>
        {([["Внешность", c.appearance], ["Биография", c.backstory], ["Цели", c.goals], ["Планы развития", c.plans]] as const).map(([l, v]) => <div key={l} className="about"><h3>{l}</h3>{v ? <Markdown text={v} /> : <NotSet />}</div>)}</Block>
      {c.handout && <Block title="Ваша памятка"><Markdown text={c.handout} /></Block>}
      <Block title={gm ? "Заметки игрока" : "Мои заметки"}><NoteForm key={c.id} id={c.id} body={note} /></Block>
    </>}

    {tab === "log" && <>
      {!gm && c.level < 20 && <Block title={`Следующий уровень: ${c.level + 1}`}>
        <details className="fold"><summary>Что изменится</summary><LevelDiff h={h} up={proposeLevelUp({ ...c, con: s.con, hit_die: s.hit_die, spells: h.spells.map((x) => x.name), features: h.features.map((x) => x.name) })} /></details>
        {reqs.some((r) => r.kind === "level_up" && r.status === "pending") ? <p className="note">Запрос на повышение отправлен. Уровень изменится, когда его подтвердит Мастер.</p> : <Link className="btn btn-main" href={`/hero/${slug}/level`}>Повысить уровень</Link>}</Block>}
      {!gm && <Block title="Попросить изменить лист"><RequestForm id={c.id} /></Block>}
      {reqs.length > 0 && <Block title="Запросы"><ul className="plain">{reqs.map((r) => <li key={r.id} className="req"><div><strong>{r.kind === "level_up" ? "Повышение уровня" : `${REQUEST_FIELDS[r.field!]}${r.value ? `: ${r.value}` : ""}`}</strong> <span className={`tag tag-${r.status}`}>{STATUS[r.status]}</span>{r.message && <p>{r.message}</p>}{r.gm_comment && <p>Мастер: {r.gm_comment}</p>}<small className="soft">{when(r.created_at)}</small></div>{!gm && r.status === "pending" && <CancelRequest id={r.id} />}</li>)}</ul></Block>}
      <Block title="Что менялось"><History list={log} gm={gm} /></Block>
    </>}
  </article>;
}

type S = FullHero["stats"];
const bonus = (s: S, a: Ability, times: number) => (s[a] === null || (times && s.prof_bonus === null) ? null : mod(s[a]!) + times * (s.prof_bonus ?? 0));
function passive(s: S, k: "perception" | "insight" | "investigation") {
  const t = s.skills[k], b = bonus(s, SKILLS[k][1], t === "expert" ? 2 : t ? 1 : 0);
  return b === null ? null : 10 + b;
}
const Vital = ({ label, value, unit }: { label: string; value: ReactNode; unit?: string }) => <div><dt>{label}</dt><dd>{value ?? "—"}{unit && value !== null && <small> {unit}</small>}</dd></div>;
const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="block"><h2>{title}</h2>{children}</section>;
const Empty = ({ gm, slug, children }: { gm: boolean; slug: string; children: ReactNode }) => <p className="empty">{children} {gm ? <Link href={`/gm/hero/${slug}`}>Внести</Link> : "Это делает Мастер."}</p>;
const SkillRow = ({ name, hint, on, value }: { name: string; hint?: string; on?: string; value: number | null }) => <li className={on ? "skill-on" : ""}><i className={`mark${on ? ` mark-${on}` : ""}`} /><span>{name}{hint && <small className="soft"> {hint}</small>}{on && <span className="sr">{on === "expert" ? ", компетентность" : ", владение"}</span>}</span><b>{value === null ? "—" : signed(value)}</b></li>;

function SpellNumbers({ s, classKey }: { s: S; classKey: string | null }) {
  const key: Ability | undefined = ({ cleric: "wis", ranger: "wis", artificer: "int" } as Record<string, Ability>)[classKey ?? ""];
  if (!key) return null;
  const b = bonus(s, key, 1);
  return <dl className="vitals vitals-3"><Vital label="Характеристика" value={ABILITIES[key][0]} /><Vital label="Атака" value={b === null ? null : signed(b)} /><Vital label="Сложность спасброска" value={b === null ? null : 8 + b} /></dl>;
}
