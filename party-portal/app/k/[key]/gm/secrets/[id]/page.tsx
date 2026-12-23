import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Editor } from "@/components/forms";
import { Markdown } from "@/components/ui";
import { query, requireGm } from "@/lib/session";

export default async function Secret({ params }: { params: Promise<{ id: string }> }) {
  await requireGm();
  const { id } = await params;
  const [r] = await query((t) => t.q("select id, title, body from portal.gm_secrets where id::text = $1", [id]));
  if (!r) notFound();
  return <>
    <h1 className="page-title">{r.title}</h1><p className="under"><Link href="/gm/secrets">Все тайны</Link></p>
    <section className="sheet"><Editor entity="gm_secrets" row={r} />{r.body ? <Markdown text={r.body} /> : <p className="empty">Текста пока нет.</p>}</section>
  </>;
}
