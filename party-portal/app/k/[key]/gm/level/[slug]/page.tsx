import Link from "@/components/link";
import { notFound } from "next/navigation";
import { applyLevelUp } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { LevelDiff, PickFields, SubclassPicker, type Pre } from "@/components/level";
import { hero, requests } from "@/lib/queries";
import { ABILITIES, ABILITY_KEYS, proposeLevelUp } from "@/lib/rules";
import { query, requireGm } from "@/lib/session";

/** Выбор игрока из запроса. Пустой запрос даёт пустой выбор. */
function parsePre(p: Record<string, unknown> | null | undefined): Pre {
  return p ? (p as Pre) : {};
}

export default async function Level({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ sub?: string }> }) {
  await requireGm();
  const { slug } = await params;
  const { sub: subParam } = await searchParams;
  const { h, asked } = await query(async (t) => { const h = await hero(t, slug); return { h, asked: h ? (await requests(t, "r.character_id = $1 and r.kind = 'level_up' and r.status = 'pending'", [h.c.id]))[0] : undefined }; });
  if (!h) notFound();
  const { c, stats: s } = h;
  if (c.level >= 20) return <section className="sheet"><h1>{c.name} уже на 20-м уровне</h1></section>;
  const pre = parsePre(asked?.picks);
  const sub = subParam ?? (asked ? pre.subclass ?? "" : "");
  const up = proposeLevelUp({ ...c, subclass: sub || c.subclass, con: s.con, hit_die: s.hit_die, spells: h.spells.map((x) => x.name), features: h.features.map((x) => x.name) });
  const asi = up.asi || !up.known;
  return <>
    <h1 className="page-title">{c.name}: уровень {up.from} → {up.to}</h1>
    <p className="under"><Link href={`/hero/${slug}`}>К листу героя</Link></p>
    {asked && <p className="notice"><strong>Игрок просит повысить уровень.</strong> {asked.message}</p>}
    <section className="sheet"><h2>Выбор подкласса и умений</h2>
      <SubclassPicker up={up} sub={sub || c.subclass || ""} />
      {c.subclass && <p className="soft">Сейчас подкласс: {c.subclass}</p>}
    </section>
    <section className="sheet"><h2>Что изменится</h2><LevelDiff h={h} up={up} /></section>
    <section className="sheet"><h2>Подтверждение</h2><p className="soft">До нажатия кнопки лист не меняется. Повышение можно откатить целиком в истории.</p>
      <ActionForm action={applyLevelUp} submit={`Повысить до ${up.to}-го уровня`}>
        <input type="hidden" name="slug" value={slug} /><input type="hidden" name="from" value={up.from} />
        {up.subclassChoice && <input type="hidden" name="subclass" value={sub} />}
        <div className="grid-form">
          {s.hp_max === null ? <p className="note">Максимум хитов не указан, поэтому повышение его не изменит. Лучше сначала <Link href={`/gm/hero/${slug}`}>заполнить лист</Link>.</p>
            : <label className="field"><span>Прирост хитов</span><input name="hp_gain" inputMode="numeric" defaultValue={up.hpGain ?? ""} required /></label>}
        </div>
        <PickFields up={up} pre={pre} />
        {(up.features.length > 0 || up.pools.length > 0) && <fieldset><legend>Добавить в лист</legend><div className="checks checks-col">
          {up.features.map((f, i) => <label key={f.name} className="check"><input type="checkbox" name={`feature_${i}`} defaultChecked />{f.name}</label>)}
          {up.pools.map((p, i) => <label key={p.name} className="check"><input type="checkbox" name={`pool_${i}`} defaultChecked />{p.name}: {p.max}</label>)}</div></fieldset>}
        {up.choices.length > 0 && <fieldset><legend>Что выбрал игрок</legend><p className="soft">Пустое останется в листе с пометкой «Не подтверждено».</p>{up.choices.map((x, i) => <label key={x} className="field field-wide"><span>{x}</span><input name={`choice_${i}`} maxLength={500} /></label>)}</fieldset>}
        {asi && <fieldset><legend>Новые характеристики</legend><p className="soft">Заполните только те, что выросли. Если вырос модификатор Телосложения, добавьте к приросту хитов ещё по 1 за каждый уровень.</p><div className="grid-form grid-tight">{ABILITY_KEYS.map((k) => <label key={k} className="field"><span>{ABILITIES[k][0]}</span><input name={`new_${k}`} inputMode="numeric" defaultValue={pre.asi?.[k] ?? ""} placeholder={String(s[k] ?? "—")} /></label>)}</div></fieldset>}
        {asked && <label className="field field-wide"><span>Ответ игроку</span><input name="comment" maxLength={500} /></label>}
      </ActionForm></section>
  </>;
}
