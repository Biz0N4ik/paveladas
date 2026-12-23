import { Portrait } from "@/components/ui";
import { getDb, mode } from "@/lib/db";

export default async function Front() {
  if (mode() === "unconfigured") return (
    <main className="gate"><section className="sheet"><h1>Кабинет ещё не настроен</h1>
      <p>Для пробного запуска: <code>npm run demo</code>. Для настоящего задайте <code>DATABASE_URL</code> из <code>.env.example</code>.</p></section></main>
  );
  if (mode() === "production") return (
    <main className="gate"><section className="sheet"><h1>Нужна личная ссылка</h1><p>Кабинет открывается только по ссылке, которую прислал Мастер.</p></section></main>
  );
  const [campaign, people] = await (await getDb()).asOwner(async (t) => [
    (await t.q("select title from portal.campaign"))[0],
    await t.q("select l.key, p.display_name, p.role, c.name from portal.links l join portal.profiles p using (user_id) left join portal.characters c on c.owner_user_id = p.user_id where p.role <> 'off' order by (p.role = 'gm') desc, c.sort"),
  ] as const);
  return (
    <main className="gate"><section className="sheet">
      <h1>{campaign.title}</h1>
      <p>Это список всех личных страниц. Его видно только в пробном режиме.</p>
      <div className="who">{people.map((p) => <a key={p.key} href={`/k/${p.key}`}><Portrait media={null} name={p.name ?? p.display_name} size="s" /><span><strong>{p.name ?? p.display_name}</strong><small>{p.role === "gm" ? "Видит и правит всё" : p.display_name}</small></span></a>)}</div>
    </section></main>
  );
}
