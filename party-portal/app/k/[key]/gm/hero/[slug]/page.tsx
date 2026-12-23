import Link from "@/components/link";
import { notFound } from "next/navigation";
import { moveItem, saveHero } from "@/app/actions";
import { ActionForm, Editor, FieldInput } from "@/components/forms";
import { HERO_FIELDS, STAT_FIELDS, type Entity } from "@/lib/entities";
import { hero } from "@/lib/queries";
import { ABILITIES, ABILITY_KEYS, SKILL_KEYS, SKILLS } from "@/lib/rules";
import { query, requireGm } from "@/lib/session";

export default async function EditHero({ params }: { params: Promise<{ slug: string }> }) {
  await requireGm();
  const { slug } = await params;
  const { h, others } = await query(async (t) => ({ h: await hero(t, slug), others: await t.q("select id, name from portal.characters where slug <> $1 order by sort", [slug]) }));
  if (!h) notFound();
  const { c, stats: s } = h;
  const lists: [string, Entity, any[]][] = [["Атаки", "attacks", h.attacks], ["Снаряжение", "inventory", h.items], ["Заклинания", "spells", h.spells], ["Ресурсы и ячейки", "resources", h.resources], ["Умения", "features", h.features]];
  return <>
    <h1 className="page-title">{c.name}: правка листа</h1>
    <p className="under"><Link href={`/hero/${slug}`}>К листу героя</Link></p>
    <section className="sheet"><ActionForm action={saveHero} submit="Сохранить лист">
      <input type="hidden" name="id" value={c.id} />
      <h2>Показатели</h2><p className="soft">Пустое поле значит «не указано». Уровень меняется на <Link href={`/gm/level/${slug}`}>странице повышения</Link>, текущие хиты на листе.</p>
      <div className="grid-form grid-tight">{STAT_FIELDS.map((f) => <FieldInput key={f.key} f={f} value={(s as any)[f.key] ?? null} />)}</div>
      <fieldset><legend>Владение спасбросками</legend><div className="checks">{ABILITY_KEYS.map((k) => <label key={k} className="check"><input type="checkbox" name={`save_${k}`} defaultChecked={s.saves.includes(k)} />{ABILITIES[k][0]}</label>)}</div></fieldset>
      <fieldset><legend>Навыки</legend><div className="grid-form grid-tight">{SKILL_KEYS.map((k) => <label key={k} className="field"><span>{SKILLS[k][0]}</span><select name={`skill_${k}`} defaultValue={s.skills[k] ?? ""}><option value="">Нет</option><option value="prof">Владение</option><option value="expert">Компетентность</option></select></label>)}</div></fieldset>
      <h2>Герой</h2>
      <div className="grid-form">{HERO_FIELDS.map((f) => <FieldInput key={f.key} f={f} value={(c as any)[f.key] ?? null} />)}</div>
      {c.portrait_media_id && <label className="check"><input type="checkbox" name="remove_image" />Убрать портрет</label>}
      {c.art_media_id && <label className="check"><input type="checkbox" name="remove_art" />Убрать картинку в полный рост</label>}
    </ActionForm></section>
    {lists.map(([title, entity, rows]) => <section key={entity} className="sheet"><h2>{title}</h2>
      {rows.length > 0 && <ul className="plain">{rows.map((r) => <li key={r.id}><strong>{r.name}</strong>{entity === "inventory" && r.qty !== 1 && <span className="qty">×{r.qty}</span>}{entity === "resources" && <span className="qty">{r.max - r.used} из {r.max}</span>}{!r.confirmed && <span className="tag tag-open">Не подтверждено</span>}
        <div className="row"><Editor entity={entity} row={r} />{entity === "inventory" && <details className="give"><summary className="link">Передать</summary><ActionForm action={moveItem} submit="Передать"><input type="hidden" name="row_id" value={r.id} /><label className="field"><span>Кому</span><select name="to"><option value="">В общую добычу</option>{others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label></ActionForm></details>}</div></li>)}</ul>}
      <Editor entity={entity} heroId={c.id} /></section>)}
  </>;
}
