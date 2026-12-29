import { ActionForm, Editor } from "@/components/forms";
import { addFoePreset } from "@/app/actions";
import Link from "@/components/link";
import { Portrait } from "@/components/ui";
import { FOE_PRESETS, parseAttacks, type Foe } from "@/lib/foes";
import { query, requireGm } from "@/lib/session";

export default async function Foes() {
  await requireGm();
  const foes = await query((t) => t.q<Foe>("select id, name, ac, hp_max, hp_current, initiative, speed, attacks, notes, media_id from portal.foes order by sort, created_at"));
  return <>
    <h1 className="page-title">Противники</h1>
    <p className="soft">Карточки врагов для боя: хиты, КД и атаки. Их видите только вы. Хиты меняются на главной странице Мастера, здесь настраивается сама карточка. <Link href="/gm">На главную</Link></p>
    <section className="sheet"><h2>Новый противник</h2>
      <ActionForm action={addFoePreset} submit="Добавить из списка" className="form row">
        <label className="field"><span>Готовый противник<small>Характеристики из справочника кампании</small></span>
          <select name="preset">{FOE_PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name} · КД {p.ac} · хитов {p.hp}</option>)}</select></label>
      </ActionForm>
      <p className="soft">Или заполните карточку вручную:</p>
      <Editor entity="foes" />
    </section>
    {foes.map((f) => <section key={f.id} className="sheet">
      <header className="foe-head"><Portrait media={f.media_id} name={f.name} size="s" /><div><h2>{f.name}</h2>
        <p className="soft">Хиты {f.hp_current} / {f.hp_max}{f.ac !== null && ` · КД ${f.ac}`}{f.initiative !== null && ` · инициатива ${f.initiative >= 0 ? `+${f.initiative}` : `−${-f.initiative}`}`}</p></div></header>
      {parseAttacks(f.attacks).length > 0 && <ul className="plain foe-attacks">{parseAttacks(f.attacks).map((a, i) => <li key={i}><strong>{a.name}</strong>{a.bonus && <span className="foe-bonus">{a.bonus}</span>}{a.damage && <span className="soft"> {a.damage}</span>}</li>)}</ul>}
      <Editor entity="foes" row={f} />
    </section>)}
  </>;
}
