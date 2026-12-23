import { History } from "@/components/history";
import { history } from "@/lib/queries";
import { query, requireGm } from "@/lib/session";
export default async function HistoryPage() {
  await requireGm();
  const list = await query((t) => history(t, null, 100));
  return <><h1 className="page-title">История изменений</h1><p className="under">Последние 100 действий. Откатывается действие целиком, начинайте с самых свежих.</p><section className="sheet"><History list={list} gm /></section></>;
}
