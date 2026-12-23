import { notFound } from "next/navigation";
import { setShown } from "@/app/actions";
import { ComicPanel, type Panel } from "@/components/comic";
import { ActButton, Editor } from "@/components/forms";
import Link from "@/components/link";
import { VisTag } from "@/components/ui";
import { query, requireMember } from "@/lib/session";

export default async function Comic({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string }> }) {
  const user = await requireMember(), gm = user.role === "gm", { id } = await params, edit = gm && (await searchParams).edit === "1";
  const { comic, panels, heroes } = await query(async (t) => ({
    comic: (await t.q("select id, title, subtitle, visibility, character_id from portal.comics where id::text = $1", [id]))[0],
    panels: await t.q<Panel>(`select id, sort, wide, body, media_id${gm ? ", sketch" : ""} from portal.comic_panels where comic_id::text = $1 order by sort, id`, [id]),
    heroes: await t.q<{ id: string; name: string }>("select id, name from portal.characters order by sort"),
  }));
  if (!comic) notFound();
  const drafts = panels.filter((p) => !p.media_id).length, here = `/story/comic/${comic.id}`;
  return <>
    <p className="under comic-back"><Link href="/story?tab=comic">Все комиксы</Link></p>
    {gm && <section className="sheet comic-tools">
      <div className="row"><VisTag visibility={comic.visibility} hero={heroes.find((h) => h.id === comic.character_id)?.name} /><Link className="btn" href={edit ? here : `${here}?edit=1`}>{edit ? "Читать" : "Править кадры и текст"}</Link>
        {comic.visibility !== "party" ? <ActButton act={setShown.bind(null, "comics", comic.id, true)} className="link" confirm="Точно показать всем?">Показать партии</ActButton> : <ActButton act={setShown.bind(null, "comics", comic.id, false)} className="link">Спрятать</ActButton>}</div>
      {drafts > 0 && <p className="soft">Ещё не нарисовано кадров: {drafts}. Их описания видите только вы.</p>}
      {edit && <><Editor entity="comics" heroes={heroes} label="Название и кто видит" row={{ ...comic, visibility: comic.visibility === "character" ? `character:${comic.character_id}` : comic.visibility }} />
        <Editor entity="comic_panels" parent={comic.id} /></>}
    </section>}
    <article className="comic" aria-label={`Комикс: ${comic.title}`}>
      {panels.map((p) => <div key={p.id} className={p.sort === 0 ? "cell cell-cover" : p.wide ? "cell cell-wide" : "cell"}>
        <ComicPanel p={p} cover={p.sort === 0 ? { title: comic.title, subtitle: comic.subtitle } : undefined} />
        {edit && <div className="sheet cell-edit"><Editor entity="comic_panels" row={p} label={p.sort ? `Изменить кадр ${p.sort}` : "Изменить обложку"} /></div>}
      </div>)}
    </article>
  </>;
}
