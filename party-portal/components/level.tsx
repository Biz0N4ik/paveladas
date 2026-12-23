import type { LevelUp } from "@/lib/rules";
import { signed } from "@/lib/rules";
import type { FullHero } from "@/lib/queries";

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
