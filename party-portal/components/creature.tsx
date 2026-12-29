import { Fragment, type ReactNode } from "react";
import Link from "@/components/link";
import { CreatureTabs } from "@/components/creature-tabs";
import { FoeHp } from "@/components/foes";
import { NpcChecks, type NpcStatValues } from "@/components/npc-checks";
import { Markdown, Portrait } from "@/components/ui";
import { signedNum, type Creature } from "@/lib/creatures";
import { abilityMod, ABILITY_KEYS, parseAttacks } from "@/lib/foes";

const SHORT: Record<string, string> = { str: "СИЛ", dex: "ЛОВ", con: "ТЕЛ", int: "ИНТ", wis: "МУД", cha: "ХАР" };
const lines = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);

/**
 * Карточка существа на столе Мастера: слева портрет, КД, хиты, характеристики и владения;
 * справа переключаемая часть — бой (особенности, атаки, заклинания) или характер для отыгрыша.
 * Внизу — броски проверок по характеристикам, спасброскам и навыкам.
 */
export function CreatureCard({ c, action }: { c: Creature; action?: ReactNode }) {
  const attacks = parseAttacks(c.attacks);
  const spells = lines(c.spells);
  const facts = ([["Спасброски", c.saves], ["Навыки", c.skills], ["Чувства", c.senses], ["Языки", c.languages]] as const)
    .map(([label, v]) => [label, lines(v).join(", ")] as const).filter(([, v]) => v);
  const stats: NpcStatValues = { ...c.abilities, saves: c.saves, skills: c.skills };
  const hasFight = c.traits.trim() || attacks.length || spells.length;

  const fight = <>
    {c.traits.trim() && <div className="creature-block"><h3>Особенности</h3><Markdown text={c.traits} /></div>}
    {attacks.length > 0 && <div className="creature-block"><h3>Атаки</h3>
      <ul className="plain foe-attacks">{attacks.map((a, i) => <li key={i}><strong>{a.name}</strong>{a.bonus && <span className="foe-bonus">{a.bonus}</span>}{a.damage && <span className="soft"> {a.damage}</span>}</li>)}</ul></div>}
    {spells.length > 0 && <div className="creature-block"><h3>Заклинания</h3><ul className="plain creature-spells">{spells.map((s, i) => <li key={i}>{s}</li>)}</ul></div>}
    {!hasFight && <p className="soft">Пока пусто. Атаки, особенности и заклинания вносятся по ссылке «Править карточку» внизу.</p>}
  </>;

  const character = <>
    {c.roleplay.trim() ? <Markdown text={c.roleplay} /> : <p className="soft">Характер не описан. Внесите черты, идеалы, привязанности и слабости по ссылке «Править карточку» внизу.</p>}
    {c.about.trim() && <div className="creature-block"><h3>Что известно</h3><Markdown text={c.about} /></div>}
  </>;

  return <article className="creature">
    <header className="creature-head"><Portrait media={c.media_id} name={c.name} size="m" /><div><h2>{c.name}</h2><p>{c.kind}</p></div></header>
    <div className="creature-cols">
      <section className="creature-front">
        <dl className="vitals vitals-3">
          <div><dt>КД</dt><dd>{c.ac ?? "—"}</dd></div>
          <div><dt>Скорость</dt><dd>{c.speed || "—"}</dd></div>
          <div><dt>Инициатива</dt><dd>{c.initiative === null ? "—" : signedNum(c.initiative)}</dd></div>
        </dl>
        {c.hp && <FoeHp id={c.id} cur={c.hp.cur} max={c.hp.max} />}
        <div className="creature-abil" aria-label="Характеристики">
          {ABILITY_KEYS.map((k) => { const v = c.abilities[k]; return <div key={k}><span>{SHORT[k]}</span><b>{v ?? "—"}</b><small>{v === null ? "не указана" : signedNum(abilityMod(v))}</small></div>; })}
        </div>
        {facts.length > 0 && <dl className="facts creature-facts">{facts.map(([label, v]) => <Fragment key={label}><dt>{label}</dt><dd>{v}</dd></Fragment>)}</dl>}
      </section>
      <section className="creature-back"><CreatureTabs fight={fight} character={character} /></section>
    </div>
    <footer className="creature-foot">
      <NpcChecks name={c.name} stats={stats} showAbilities={false} />
      <div className="row">{action}<Link className="btn btn-quiet" href={c.edit}>Править в библиотеке</Link></div>
    </footer>
  </article>;
}
