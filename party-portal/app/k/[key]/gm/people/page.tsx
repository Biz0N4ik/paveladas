import { addPerson, addScreen, closeScreen, resetLink, savePerson, saveShares } from "@/app/actions";
import { ActButton, ActionForm } from "@/components/forms";
import { CopyLink } from "@/components/link";
import { SHARE_FIELDS } from "@/lib/entities";
import { query, requireGm } from "@/lib/session";

export default async function People() {
  await requireGm();
  const { people, screens, heroes } = await query(async (t) => ({
    people: await t.q("select p.*, l.key, (select c.id from portal.characters c where c.owner_user_id = p.user_id order by sort limit 1) as hero from portal.profiles p join portal.links l using (user_id) where p.role <> 'screen' order by (role = 'gm') desc, (role = 'off'), display_name"),
    screens: await t.q("select p.user_id, l.key from portal.profiles p join portal.links l using (user_id) where p.role = 'screen' order by p.user_id"),
    heroes: await t.q("select s.*, c.id, c.name as hero_name from portal.characters c join portal.character_shares s on s.character_id = c.id order by c.sort"),
  }));
  return <>
    <h1 className="page-title">Доступ</h1>
    <section className="sheet"><h2>Личные ссылки</h2><p className="soft">Отправьте каждому его ссылку. Пароль не нужен: кто открыл ссылку, тот и вошёл. Свою ссылку Мастера никому не давайте.</p>
      <ul className="plain">{people.map((p) => <li key={`${p.user_id}${p.role}${p.hero}`}>
        <strong>{p.display_name}</strong>{p.role === "gm" && <span className="tag tag-gm">Мастер</span>}{p.role === "off" && <span className="tag tag-open">Закрыта</span>}
        <CopyLink path={`/k/${p.key}`} name={p.display_name} />
        <details className="give"><summary className="link">Изменить</summary><ActionForm action={savePerson} submit="Сохранить"><input type="hidden" name="user_id" value={p.user_id} />
          <div className="grid-form"><label className="field"><span>Имя</span><input name="display_name" defaultValue={p.display_name} maxLength={80} /></label>
            <label className="field"><span>Доступ</span><select name="role" defaultValue={p.role}><option value="player">Игрок</option><option value="gm">Мастер</option><option value="off">Закрыт</option></select></label>
            <label className="field"><span>Герой</span><select name="hero" defaultValue={p.hero ?? ""}><option value="">Не назначен</option>{heroes.map((h) => <option key={h.id} value={h.id}>{h.hero_name}</option>)}</select></label></div></ActionForm>
          <ActButton act={resetLink.bind(null, p.user_id)} confirm="Старая перестанет работать. Заменить?">Заменить ссылку</ActButton></details></li>)}</ul>
      <details className="give"><summary className="link">Добавить человека</summary><ActionForm action={addPerson} submit="Создать ссылку"><label className="field"><span>Имя</span><input name="display_name" required maxLength={80} /></label></ActionForm></details></section>
    <section className="sheet"><h2>Экран для телевизора</h2><p className="soft">Откройте эту ссылку на телевизоре или большом мониторе. Она показывает только то, что вы выбрали в разделе «Экран для телевизора». Пароля нет, поэтому ссылку не выкладывайте.</p>
      <ul className="plain">{screens.map((s) => <li key={s.user_id}><strong>Экран</strong><CopyLink path={`/k/${s.key}/screen`} name="экран для телевизора" />
        <div className="row"><ActButton act={resetLink.bind(null, s.user_id)} confirm="Старая перестанет работать. Заменить?">Заменить ссылку</ActButton><ActButton act={closeScreen.bind(null, s.user_id)} confirm="Точно закрыть экран?">Закрыть</ActButton></div></li>)}</ul>
      <ActButton act={addScreen}>Добавить экран</ActButton></section>
    <section className="sheet"><h2>Что партия видит друг о друге</h2><p className="soft">По умолчанию закрыто всё. Самочувствие показывается словами, без чисел.</p>
      <ul className="plain">{heroes.map((h) => <li key={h.id}><strong>{h.hero_name}</strong><ActionForm action={saveShares} submit="Сохранить"><input type="hidden" name="id" value={h.id} />
        <div className="checks">{Object.entries(SHARE_FIELDS).map(([k, l]) => <label key={k} className="check"><input type="checkbox" name={k} defaultChecked={h[k]} />{l}</label>)}</div></ActionForm></li>)}</ul></section>
  </>;
}
