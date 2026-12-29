import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requestLevelUp } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { LevelDiff, PickFields, SubclassPicker } from "@/components/level";
import { hero, requests } from "@/lib/queries";
import { ABILITIES, ABILITY_KEYS, proposeLevelUp } from "@/lib/rules";
import { query, requireMember } from "@/lib/session";

/** Повышение уровня для игрока: выбор подкласса и умений с описаниями. Лист не меняется до решения Мастера. */
export default async function PlayerLevel({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ sub?: string }> }) {
  const user = await requireMember();
  const { slug } = await params;
  const { sub: subParam } = await searchParams;
  if (user.role !== "gm" && user.slug !== slug) notFound();
  const { h, pending } = await query(async (t) => {
    const h = await hero(t, slug);
    return { h, pending: h ? (await requests(t, "r.character_id = $1 and r.kind = 'level_up' and r.status = 'pending'", [h.c.id]))[0] : undefined };
  });
  if (!h) notFound();
  const { c, stats: s } = h;
  if (c.level >= 20) return <section className="sheet"><h1>{c.name} уже на 20-м уровне</h1></section>;
  const sub = subParam ?? "";
  const up = proposeLevelUp({ ...c, subclass: sub || c.subclass, con: s.con, hit_die: s.hit_die, spells: h.spells.map((x) => x.name), features: h.features.map((x) => x.name) });
  const asi = up.asi || !up.known;
  return <>
    <h1 className="page-title">{c.name}: уровень {up.from} → {up.to}</h1>
    <p className="under"><Link href={`/hero/${slug}`}>К листу героя</Link></p>
    <p className="soft">Выберите подкласс и умения: у каждого есть описание. Мастер проверит выбор и подтвердит повышение. До этого лист не меняется.</p>
    {pending && <p className="note">Запрос на повышение уже отправлен Мастеру. Новый запрос можно отправить, когда Мастер ответит.</p>}
    <section className="sheet"><h2>Подкласс</h2>
      {up.subclassChoice ? <SubclassPicker up={up} sub={sub} /> : <p className="soft">На этом уровне подкласс не выбирается{c.subclass ? `: ${c.subclass}` : ""}.</p>}
    </section>
    <section className="sheet"><h2>Что изменится</h2><LevelDiff h={h} up={up} /></section>
    <section className="sheet"><h2>Выбор</h2>
      <ActionForm action={requestLevelUp} submit="Отправить Мастеру">
        <input type="hidden" name="id" value={c.id} />
        {up.subclassChoice && <input type="hidden" name="subclass" value={sub} />}
        <PickFields up={up} pre={{}} />
        {up.choices.length > 0 && <fieldset><legend>Нужно выбрать</legend><p className="soft">Опишите свой выбор. Мастер подтвердит повышение одной кнопкой.</p>{up.choices.map((x, i) => <label key={x} className="field field-wide"><span>{x}</span><input name={`choice_${i}`} maxLength={500} required /></label>)}</fieldset>}
        {asi && <fieldset><legend>Новые характеристики</legend><p className="soft">Заполните только те, что выросли. Если вырос модификатор Телосложения, Мастер добавит к хитам ещё по 1 за каждый уровень.</p>
          <div className="grid-form grid-tight">{ABILITY_KEYS.map((k) => <label key={k} className="field"><span>{ABILITIES[k][0]}</span><input name={`new_${k}`} inputMode="numeric" placeholder={String(s[k] ?? "—")} /></label>)}</div></fieldset>}
        <label className="field field-wide"><span>Комментарий Мастеру (необязательно)</span><textarea name="message" rows={2} maxLength={2000} /></label>
      </ActionForm>
    </section>
  </>;
}
