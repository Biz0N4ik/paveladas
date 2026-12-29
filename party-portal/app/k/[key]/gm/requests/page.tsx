import Link from "@/components/link";
import { resolveRequest } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { when } from "@/components/ui";
import { REQUEST_FIELDS } from "@/lib/entities";
import { requests } from "@/lib/queries";
import { query, requireGm } from "@/lib/session";

export default async function Requests() {
  await requireGm();
  const { list, now } = await query(async (t) => ({ list: await requests(t), now: new Map((await t.q("select * from portal.character_stats")).map((s) => [s.character_id, s])) }));
  const open = list.filter((r) => r.status === "pending"), closed = list.filter((r) => r.status !== "pending");
  return <>
    <h1 className="page-title">Запросы игроков</h1>
    <section className="sheet">{open.length ? <ul className="plain">{open.map((r) => { const old = r.field ? now.get(r.character_id)?.[r.field] : undefined; return <li key={r.id}>
      <strong>{r.hero}: {r.kind === "level_up" ? "повышение уровня" : REQUEST_FIELDS[r.field!].toLowerCase()}</strong> <small className="soft">{when(r.created_at)}</small>
      {r.kind === "change" && r.value && <p className="change">{r.field !== "item" && <><s>{old ?? "не указано"}</s> → </>}<b>{r.value}</b></p>}
      {r.message && <p>{r.message}</p>}
      {r.field === "other" && <p className="soft">Одобрение только закроет запрос. Саму правку внесите <Link href={`/gm/hero/${r.slug}`}>в листе</Link>.</p>}
      <ActionForm action={resolveRequest}><input type="hidden" name="id" value={r.id} /><label className="field field-wide"><span>Ответ игроку (необязательно)</span><input name="comment" maxLength={500} /></label>
        {r.kind === "level_up" && <p className="soft">Одобрение применит выбор игрока и средний прирост хитов. Чтобы поправить хиты или выбор, откройте <Link href={`/gm/level/${r.slug}`}>повышение</Link>.</p>}
        <div className="form-end"><button className="btn btn-main" name="decision" value="approve">Одобрить</button>{r.kind === "level_up" && <Link className="btn" href={`/gm/level/${r.slug}`}>Посмотреть изменения</Link>}<button className="btn" name="decision" value="reject">Отклонить</button></div></ActionForm>
    </li>; })}</ul> : <p className="empty">Открытых запросов нет.</p>}</section>
    {closed.length > 0 && <section className="sheet"><h2>Закрытые</h2><ul className="plain">{closed.map((r) => <li key={r.id}>{r.hero}: {r.kind === "level_up" ? "повышение уровня" : `${REQUEST_FIELDS[r.field!].toLowerCase()} ${r.value ?? ""}`} <span className={`tag tag-${r.status}`}>{{ approved: "Одобрен", rejected: "Отклонён", cancelled: "Отменён игроком" }[r.status]}</span>{r.gm_comment && <p className="soft">{r.gm_comment}</p>}</li>)}</ul></section>}
  </>;
}
