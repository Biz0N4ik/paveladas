import type { LevelUp } from "@/lib/rules";
import { signed } from "@/lib/rules";
import { infusionDef, spellDef } from "@/lib/compendium";
import type { FullHero } from "@/lib/queries";

export type Pre = { subclass?: string | null; options?: Record<string, string>; learn?: string[]; infusions?: string[]; asi?: Record<string, number> };

/** Что было и что станет. Ничего не меняет, только показывает. */
export function LevelDiff({ h, up }: { h: FullHero; up: LevelUp }) {
  const { stats, resources, c } = h;
  const rows: [string, string, string][] = [["Уровень", String(c.level), String(up.to)]];
  rows.push(["Максимум хитов", stats.hp_max === null ? "не указан" : String(stats.hp_max), stats.hp_max === null || up.hpGain === null ? "впишет Мастер" : `${stats.hp_max + up.hpGain}`]);
  if (stats.prof_bonus !== up.prof) rows.push(["Бонус мастерства", stats.prof_bonus === null ? "не указан" : signed(stats.prof_bonus), signed(up.prof)]);
  for (const p of up.pools) {
    const old = resources.find((r) => r.name === p.name || (p.slotLevel && r.slot_level === p.slotLevel));
    if (old?.max !== p.max) rows.push([p.name, old ? String(old.max) : "нет", String(p.max)]);
  }
  return <div className="level">
    <table className="diff"><thead><tr><th>Что</th><th>Сейчас</th><th>На {up.to}-м уровне</th></tr></thead><tbody>{rows.map(([k, a, b]) => <tr key={k}><th>{k}</th><td>{a}</td><td><b>{b}</b></td></tr>)}</tbody></table>
    <p className="soft">Хиты: {up.hpHow}. Мастер может разрешить бросок вместо среднего.</p>
    {!up.known && <p className="note">В справочнике сайта есть шесть классов партии до 5-го уровня. Дальше умения Мастер впишет сам.</p>}
    {up.features.length > 0 && <><h3>Новые умения</h3><ul className="plain">{up.features.map((f) => <li key={f.name}><strong>{f.name}</strong><p>{f.body}</p></li>)}</ul></>}
    {up.choices.length > 0 && <><h3>Нужно выбрать</h3><ul className="bul">{up.choices.map((x) => <li key={x}>{x}</li>)}</ul></>}
  </div>;
}

/** Выбор подкласса: GET-форма, чтобы показать умения выбранного подкласса без перезагрузки кода. */
export function SubclassPicker({ up, sub }: { up: LevelUp; sub: string }) {
  if (!up.subclassChoice) return null;
  return <form method="get" className="form-inline">
    <label className="field"><span>Подкласс<small>выбирается на этом уровне</small></span>
      <select name="sub" defaultValue={sub}><option value="">не выбран</option>{up.subclassChoice.map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
    <button className="btn" type="submit">Показать умения</button>
  </form>;
}

/** Варианты умений и новые заклинания с описаниями. Имена полей общие для страниц Мастера и игрока. */
export function PickFields({ up, pre }: { up: LevelUp; pre: Pre }) {
  return <>
    {up.options.map((g, i) => <fieldset key={g.label} className="pick-set">
      <legend>{g.label}</legend>
      <p className="soft">Выберите один вариант. Пустое значит «Выбор ещё не сделан».</p>
      {g.options.map((o, j) => <label key={o.name} className="check check-col">
        <input type="radio" name={`option_${i}`} value={j} defaultChecked={pre.options?.[String(i)] === String(j)} />
        <span><strong>{o.name}</strong><small className="soft"> {o.body}</small></span>
      </label>)}
    </fieldset>)}
    {up.infusions && <fieldset className="pick-set">
      <legend>Инфузии: выберите {up.infusions.count}</legend>
      <p className="soft">Инфузия — магический эффект для предмета, который вы делаете. Одновременно действуют не больше двух.</p>
      {up.infusions.names.map((n) => { const d = infusionDef(n); return d && <label key={n} className="check check-col">
        <input type="checkbox" name="infusion" value={n} defaultChecked={pre.infusions?.includes(n)} />
        <span><strong>{n}</strong><small className="soft"> {d.body}</small></span>
      </label>; })}
    </fieldset>}
    {up.learn && <fieldset className="pick-set">
      <legend>Новые заклинания: выберите до {up.learn.count}</legend>
      {up.learn.names.length === 0
        ? <p className="note">Заклинания {up.learn.level}-го круга пока не в справочнике сайта. Мастер впишет их сам.</p>
        : up.learn.names.map((n) => {
          const d = spellDef(n);
          return <label key={n} className="check check-col">
            <input type="checkbox" name="learn" value={n} defaultChecked={pre.learn?.includes(n)} />
            <span><strong>{n}</strong>{d && <small className="soft"> · {d.meta}<br />{d.body}</small>}</span>
          </label>;
        })}
    </fieldset>}
  </>;
}
