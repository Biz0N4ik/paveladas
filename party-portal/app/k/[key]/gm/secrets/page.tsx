import Link from "@/components/link";
import { Editor } from "@/components/forms";
import { query, requireGm } from "@/lib/session";

export default async function Secrets() {
  await requireGm();
  const rows = await query((t) => t.q("select s.id, s.title, c.name as hero from portal.gm_secrets s left join portal.characters c on c.id = s.character_id order by c.sort nulls first, s.title"));
  const groups = [...new Set(rows.map((r) => r.hero as string | null))];
  return <>
    <h1 className="page-title">Тайны</h1><p className="under">Эти записи видит только Мастер. В журнал изменений их текст не попадает.</p>
    <section className="sheet"><Editor entity="gm_secrets" />
      {groups.map((g) => <div key={g ?? ""} className="block"><h2>{g ?? "Кампания"}</h2><ul className="plain">{rows.filter((r) => r.hero === g).map((r) => <li key={r.id}><Link href={`/gm/secrets/${r.id}`}>{r.title}</Link></li>)}</ul></div>)}
      {!rows.length && <p className="empty">Записей пока нет.</p>}</section>
  </>;
}
