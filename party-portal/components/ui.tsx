import type { ReactNode } from "react";
import { A, Media } from "./link";

export const NotSet = ({ children = "не указано" }: { children?: ReactNode }) => <span className="unset">{children}</span>;

export function Portrait({ media, name, size = "m" }: { media: string | null; name: string; size?: "s" | "m" | "l" }) {
  return (
    <span className={`portrait portrait-${size}`}>
      {media ? <Media id={media} alt={`Портрет: ${name}`} /> : <span aria-hidden="true">{name.trim()[0]}</span>}
    </span>
  );
}

export function VisTag({ visibility, hero }: { visibility: string; hero?: string }) {
  return <span className={`tag tag-${visibility}`}>{visibility === "party" ? "Видят все" : visibility === "gm" ? "Только Мастер" : `Только ${hero ?? "один герой"}`}</span>;
}

export const Unconfirmed = () => <span className="tag tag-open">Не подтверждено</span>;

/** Картинка по нажатию открывается целиком. */
export const Picture = ({ media, alt = "" }: { media: string; alt?: string }) =>
  <A className="picture" href={`/media/${media}`} target="_blank" rel="noreferrer" aria-label={alt || "Открыть картинку"}><Media id={media} alt={alt} loading="lazy" /></A>;

const inline = (s: string) => s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").split(/(\*\*[^*]+\*\*|`[^`]+`|(?<![*\p{L}])\*[^*\s][^*]*\*(?!\*)|(?<![\p{L}\p{N}])_[^_\n]+_(?![\p{L}\p{N}]))/gu).map((p, i) =>
  p.startsWith("**") && p.length > 4 ? <strong key={i}>{p.slice(2, -2)}</strong>
  : p.startsWith("`") && p.length > 2 ? <code key={i}>{p.slice(1, -1)}</code>
  : /^([*_]).+\1$/.test(p) ? <em key={i}>{p.slice(1, -1)}</em> : p);

/** Простой Markdown: заголовки, списки, таблицы, выделение. HTML не выполняется, ссылки и картинки на чужие файлы не выводятся. */
export function Markdown({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let list: string[] = [], ordered = false, para: string[] = [], table: string[][] = [], quote = false;
  const flush = () => {
    const key = out.length, L = ordered ? "ol" : "ul", P = quote ? "blockquote" : "p";
    if (list.length) out.push(<L key={key}>{list.map((x, i) => <li key={i}>{inline(x)}</li>)}</L>);
    if (para.length) out.push(<P key={key}>{para.map((x, i) => <span key={i}>{i > 0 && <br />}{inline(x)}</span>)}</P>);
    if (table.length) out.push(<div className="table-wrap" key={key}><table><tbody>{table.map((r, i) => <tr key={i}>{r.map((c, j) => i ? <td key={j}>{inline(c)}</td> : <th key={j}>{inline(c)}</th>)}</tr>)}</tbody></table></div>);
    list = []; para = []; table = [];
  };
  for (const raw of text.replace(/<!--[\s\S]*?-->/g, "").split("\n")) {
    const q = /^>\s?/.test(raw), line = raw.replace(/^>\s?/, "").replace(/!\[[^\]]*\]\([^)]*\)/g, "").trimEnd();
    if (q !== quote) { flush(); quote = q; }
    const h = /^(#{1,6})\s+(.*)/.exec(line), li = /^\s*([-*•]|\d+[.)])\s+(?:\[[ x]\]\s+)?(.*)/.exec(line);
    if (h) { flush(); out.push(h[1].length < 3 ? <h3 key={out.length}>{inline(h[2])}</h3> : <h4 key={out.length}>{inline(h[2])}</h4>); }
    else if (line.startsWith("|")) { if (list.length || para.length) flush(); if (!/^[\s|:-]+$/.test(line)) table.push(line.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim())); }
    else if (li) { const ord = /\d/.test(li[1]); if (para.length || table.length || (list.length && ord !== ordered)) flush(); ordered = ord; list.push(li[2]); }
    else if (!line.trim() || /^\s*(-{3,}|\*{3,})$/.test(line)) flush();
    else { if (list.length || table.length) flush(); para.push(line); }
  }
  flush();
  return <div className="prose">{out}</div>;
}

export const when = (d: Date) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: process.env.PORTAL_TZ || "Europe/Minsk" }).format(new Date(d));
export const day = (d: Date) => new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d));
