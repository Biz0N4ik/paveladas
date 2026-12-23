import Link from "@/components/link";
import { currentUser } from "@/lib/session";
export default async function NotFound() {
  const known = await currentUser();
  return <main className="gate"><section className="sheet">
    {known ? <><h1>Такой страницы нет</h1><p>Или она вам не открыта.</p><Link className="btn btn-main" href="/">В кабинет</Link></>
      : <><h1>Ссылка не открывается</h1><p>Проверьте, что адрес скопирован целиком. Если не поможет, попросите у Мастера новую ссылку.</p></>}
  </section></main>;
}
