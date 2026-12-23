import { parsePanel } from "@/lib/comic";
import { Media } from "./link";

export type Panel = { id: string; sort: number; wide: boolean; body: string; sketch?: string; media_id: string | null };

const Lines = ({ body, low }: { body: string; low: boolean }) => {
  const lines = parsePanel(body).filter((l) => l.low === low);
  return lines.length > 0 && <div className={low ? "say say-low" : "say"}>{lines.map((l, i) =>
    <p key={i} className={`${l.kind} at-${l.side}`}>{l.who && <b>{l.who}</b>}{l.text}{l.sub && <small>{l.sub}</small>}</p>)}</div>;
};

/** Кадр: картинка и текст поверх неё. Ненарисованный кадр видит только Мастер. */
export function ComicPanel({ p, cover }: { p: Panel; cover?: { title: string; subtitle: string } }) {
  return <figure className={`panel${cover ? " panel-cover" : p.wide ? " panel-wide" : ""}${p.media_id ? "" : " panel-draft"}`}>
    {p.media_id ? <Media id={p.media_id} alt={cover ? `Обложка: ${cover.title}` : ""} loading={p.sort < 2 ? "eager" : "lazy"} />
      : <div className="draft"><strong>Кадр {p.sort} ещё не нарисован</strong>{p.sketch && <p>{p.sketch}</p>}</div>}
    {cover ? <figcaption className="cover-title">{cover.subtitle && <span>{cover.subtitle}</span>}<h1>{cover.title}</h1></figcaption>
      : <figcaption><Lines body={p.body} low={false} /><Lines body={p.body} low /></figcaption>}
  </figure>;
}
