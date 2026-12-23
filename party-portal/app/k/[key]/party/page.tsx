import { Editor } from "@/components/forms";
import { Markdown, Picture, Portrait, Unconfirmed } from "@/components/ui";
import type { Item } from "@/lib/queries";
import { query, requireMember } from "@/lib/session";

const HEALTH: Record<string, [string, string]> = { healthy: ["Цел", "party"], hurt: ["Ранен", "open"], bloodied: ["Тяжело ранен", "gm"], down: ["Без сознания", "gm"] };

export default async function Party() {
  const user = await requireMember();
  const gm = user.role === "gm";
  const { roster, stash, rules } = await query(async (t) => ({
    roster: await t.q("select * from portal.party_roster()"),
    stash: await t.q<Item>("select *, weight::float8 as weight from portal.inventory where character_id is null order by sort, name"),
    rules: await t.q("select * from portal.homebrew_rules where enabled and character_id is null order by title"),
  }));
  return <>
    <h1 className="page-title">Партия</h1>
    <section className="sheet"><h2>Спутники</h2>
      {roster.length ? <ul className="roster">{roster.map((c) => <li key={c.id}><Portrait media={c.portrait_media_id} name={c.name} /><div><strong>{c.name}</strong>
        <p>{[c.class_name, c.level && `${c.level}-й уровень`, c.species].filter(Boolean).join(", ")}</p>{c.background && <p className="soft">{c.background}</p>}{c.goals && <Markdown text={c.goals} />}
        {c.health && <p><span className={`tag tag-${HEALTH[c.health][1]}`}>{HEALTH[c.health][0]}</span></p>}</div></li>)}</ul>
        : <p className="empty">{gm ? "Вы пока ничего не открыли партии. Это настраивается в разделе «Доступ»." : "Мастер пока не открыл карточки спутников."}</p>}
    </section>
    <section className="sheet"><h2>Общая добыча</h2>
      {stash.length ? <ul className="plain">{stash.map((i) => <li key={i.id} className="item"><div><strong>{i.name}</strong>{i.qty !== 1 && <span className="qty">×{i.qty}</span>}{!i.confirmed && <Unconfirmed />}{i.body && <Markdown text={i.body} />}{i.media_id && <Picture media={i.media_id} />}{gm && <Editor entity="inventory" row={i} />}</div></li>)}</ul> : <p className="empty">Общих вещей пока нет.</p>}
      {gm && <Editor entity="inventory" />}
    </section>
    {rules.length > 0 && <section className="sheet"><h2>Домашние правила</h2>{rules.map((r) => <details key={r.id} className="fold"><summary>{r.title}</summary><Markdown text={r.body} /></details>)}</section>}
  </>;
}
