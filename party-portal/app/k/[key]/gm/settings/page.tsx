import { saveCampaign } from "@/app/actions";
import { ActionForm, Editor } from "@/components/forms";
import { query, requireGm } from "@/lib/session";

export default async function Settings() {
  await requireGm();
  const { c, rules, heroes } = await query(async (t) => ({ c: (await t.q("select *, next_game::text as next_game from portal.campaign"))[0], rules: await t.q("select * from portal.homebrew_rules order by title"), heroes: await t.q("select id, name from portal.characters") }));
  return <>
    <h1 className="page-title">Настройки кампании</h1>
    <section className="sheet"><ActionForm action={saveCampaign} submit="Сохранить"><div className="grid-form">
      <label className="field field-wide"><span>Название</span><input name="title" defaultValue={c.title} required maxLength={200} /></label>
      <label className="field"><span>Подзаголовок</span><input name="subtitle" defaultValue={c.subtitle} maxLength={200} /></label>
      <label className="field"><span>Ближайшая игра</span><input type="date" name="next_game" defaultValue={c.next_game ?? ""} /></label>
      <label className="field"><span>Повышение уровней</span><select name="progression" defaultValue={c.progression}><option value="milestone">По вехам истории</option><option value="xp">По опыту</option></select></label></div></ActionForm>
      <p className="soft after">Правила: {c.ruleset}</p></section>
    <section className="sheet"><h2>Домашние правила</h2><p className="soft">Игроки видят только действующие. Личное правило видит только владелец героя.</p>
      <ul className="plain">{rules.map((r) => <li key={r.id}><strong>{r.title}</strong> <span className={`tag tag-${r.enabled ? "party" : "open"}`}>{r.enabled ? "Действует" : "Выключено"}</span>{r.character_id && <span className="tag">{heroes.find((h) => h.id === r.character_id)?.name}</span>}<Editor entity="homebrew_rules" row={r} /></li>)}</ul><Editor entity="homebrew_rules" /></section>
  </>;
}
