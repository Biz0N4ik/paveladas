import Link from "@/components/link";
import { Editor } from "@/components/forms";
import { Conditions, HpPanel } from "@/components/play";
import { Portrait } from "@/components/ui";
import { FoeHp } from "@/components/foes";
import { parseAttacks, type Foe } from "@/lib/foes";
import type { Condition, Hero, Stats } from "@/lib/queries";
import { mod, signed } from "@/lib/rules";
import { query, requireGm } from "@/lib/session";

export default async function Table() {
  await requireGm();
  const { heroes, conds, pending, foes } = await query(async (t) => ({
    foes: await t.q<Foe>("select id, name, ac, hp_max, hp_current, initiative, speed, attacks, notes, media_id from portal.foes order by sort, created_at"),
    heroes: await t.q<Hero & Stats & { attacks: number; items: number }>(`select s.*, c.*, (select count(*)::int from portal.attacks a where a.character_id = c.id) as attacks,
      (select count(*)::int from portal.inventory i where i.character_id = c.id) as items from portal.characters c join portal.character_stats s on s.character_id = c.id order by c.sort`),
    conds: await t.q<Condition & { character_id: string }>("select character_id, key, level from portal.conditions order by key"),
    pending: await t.q("select r.id, r.kind, c.name, c.slug from portal.change_requests r join portal.characters c on c.id = r.character_id where r.status = 'pending' order by r.created_at"),
  }));
  return <>
    <h1 className="page-title">Стол Мастера</h1>
    {pending.length > 0 && <p className="notice"><strong>Ждут решения: {pending.length}.</strong> {[...new Set(pending.map((p) => p.name))].join(", ")}. <Link href="/gm/requests">Открыть запросы</Link></p>}
    <section className="sheet"><h2>Записать в хронику</h2><p className="soft">Сессия, событие, зацепка или место. Пока не выберете, кто видит запись, она только ваша. Задания и NPC добавляются <Link href="/story">в хронике</Link>.</p>
      <Editor entity="campaign_entries" heroes={heroes.map((h) => ({ id: h.id, name: h.name }))} /></section>
    <div className="table-grid">{heroes.map((h) => {
      const missing = [h.str === null && "характеристики", h.ac === null && "КД", h.hp_max === null && "хиты", !Object.keys(h.skills).length && "навыки", !h.attacks && "атаки", !h.items && "снаряжение", h.gp === null && "деньги"].filter(Boolean);
      const wis = h.wis === null ? null : 10 + mod(h.wis) + (h.skills.perception === "expert" ? 2 : h.skills.perception ? 1 : 0) * (h.prof_bonus ?? 0);
      return <section key={h.id} className="sheet mini">
        <header><Portrait media={h.portrait_media_id} name={h.name} size="s" /><div><h2><Link href={`/hero/${h.slug}`}>{h.name}</Link></h2><p className="soft">{h.class_name}, {h.level}-й уровень</p></div></header>
        <HpPanel compact id={h.id} hp={{ cur: h.hp_current, max: h.hp_max, temp: h.hp_temp }} deaths={[h.death_success, h.death_fail]} />
        <dl className="vitals vitals-3"><div><dt>КД</dt><dd>{h.ac ?? "—"}</dd></div><div><dt>Инициатива</dt><dd>{h.initiative !== null ? signed(h.initiative) : h.dex === null ? "—" : signed(mod(h.dex))}</dd></div><div><dt>Пасс. вним.</dt><dd>{wis ?? "—"}</dd></div></dl>
        <Conditions id={h.id} list={conds.filter((c) => c.character_id === h.id)} />
        {missing.length > 0 && <p className="note">Не внесено: {missing.join(", ")}.</p>}
        <div className="row"><Link className="btn" href={`/gm/hero/${h.slug}`}>Править лист</Link><Link className="btn" href={`/gm/level/${h.slug}`}>Новый уровень</Link></div>
      </section>;
    })}</div>
    <h2 className="section-head">Противники <Link className="link" href="/gm/foes">Создать и править карточки</Link></h2>
    {foes.length === 0 && <p className="empty">Карточек противников пока нет. Создайте их на странице «Противники».</p>}
    <div className="table-grid">{foes.map((f) => {
      const attacks = parseAttacks(f.attacks);
      return <section key={f.id} className="sheet mini foe-card">
        <header><Portrait media={f.media_id} name={f.name} size="s" /><div><h2>{f.name}</h2>{(f.speed || f.initiative !== null) && <p className="soft">{[f.speed, f.initiative !== null && `инициатива ${signed(f.initiative)}`].filter(Boolean).join(" · ")}</p>}</div></header>
        <FoeHp id={f.id} cur={f.hp_current} max={f.hp_max} />
        <p className="foe-ac"><strong>КД {f.ac ?? "—"}</strong></p>
        {attacks.length > 0 && <ul className="plain foe-attacks">{attacks.map((a, i) => <li key={i}><strong>{a.name}</strong>{a.bonus && <span className="foe-bonus">{a.bonus}</span>}{a.damage && <span className="soft"> {a.damage}</span>}</li>)}</ul>}
        {f.notes && <p className="soft foe-notes">{f.notes}</p>}
        <div className="row"><Link className="btn" href="/gm/foes">Править карточку</Link></div>
      </section>;
    })}</div>
  </>;
}
