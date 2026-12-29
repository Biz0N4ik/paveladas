import { Media } from "@/components/link";
import { Board, type Piece } from "@/components/board";
import { battleFrame } from "@/lib/frame";
import { ScreenRefresh } from "@/components/refresh";
import { Markdown } from "@/components/ui";
import { getDb } from "@/lib/db";
import { CONDITIONS } from "@/lib/rules";
import { requireScreen } from "@/lib/session";

/** Что приходит с сервера: только то, что Мастер выбрал. Других полей у экрана нет. */
type Token = { id: string; name: string; side: "party" | "foe"; x: number; y: number; media: string | null; target: string | null; hp_current: number | null; hp_max: number | null };
type View = {
  kind: "blank" | "hero" | "npc" | "entry" | "media" | "combat";
  focus_x?: number | null; focus_y?: number | null; focus_token?: string | null; show_all?: boolean;
  campaign: string | null;
  name?: string; species?: string | null; class?: string | null; level?: number;
  portrait?: string | null; art?: string | null; ac?: number | null; hp_current?: number | null; hp_max?: number | null; conditions?: string[];
  role?: string; body?: string; media?: string | null;
  title?: string; summary?: string; date?: string | null; session?: number | null;
  cols?: number; rows?: number; map?: string | null; tokens?: Token[];
};

export default async function Screen() {
  const user = await requireScreen();
  const view = (await (await getDb()).asUser(user.id, (t) => t.q<{ v: View | null }>("select portal.screen_view() as v")))[0]?.v ?? null;
  return <main className="tv">
    <ScreenRefresh />
    {!view || view.kind === "blank" ? <Blank title={view?.campaign} />
      : view.kind === "hero" ? <Hero v={view} />
      : view.kind === "npc" ? <Npc v={view} />
      : view.kind === "entry" ? <Entry v={view} />
      : view.kind === "combat" ? <Combat v={view} />
      : <Picture v={view} />}
  </main>;
}

/** Заставка: зелёное поле, золотая рамка в духе гильдейских документов Уотердипа, название по центру. */
function Blank({ title }: { title?: string | null }) {
  return <section className="tv-blank">
    <div className="tv-frame" aria-hidden><i className="tv-orn tv-orn-top" /><i className="tv-orn tv-orn-bottom" /></div>
    <h1>{title ?? "Кабинет партии"}</h1>
  </section>;
}

/** Портрет по центру экрана, описание сбоку. Без картинки описание встаёт по центру. */
function Hero({ v }: { v: View }) {
  const art = v.art ?? v.portrait;
  const hp = v.hp_max !== null && v.hp_max !== undefined && v.hp_current !== null && v.hp_current !== undefined;
  return <section className="tv-stage">
    {art && <Media className="tv-art" id={art} alt={v.name ?? ""} />}
    <div className="tv-side">
      <h1>{v.name}</h1>
      <p className="tv-sub">{[v.species, v.class, v.level && `${v.level}-й уровень`].filter(Boolean).join(", ")}</p>
      {hp && <div className="tv-hp"><span>Хиты {v.hp_current} / {v.hp_max}</span><progress max={v.hp_max!} value={v.hp_current!} aria-label="Хиты" /></div>}
      {v.ac !== null && v.ac !== undefined && <dl className="tv-facts"><div><dt>КД</dt><dd>{v.ac}</dd></div></dl>}
      {!!v.conditions?.length && <ul className="tv-chips" aria-label="Состояния">{v.conditions.map((c) => <li key={c}>{CONDITIONS[c] ?? c}</li>)}</ul>}
    </div>
  </section>;
}

/** NPC на экране: портрет, имя и роль. Характеристики, место и «Что известно» на экран не выводим. */
function Npc({ v }: { v: View }) {
  return <section className="tv-stage">
    {v.media && <Media className="tv-art" id={v.media} alt={v.name ?? ""} />}
    <div className="tv-side">
      <h1>{v.name}</h1>
      {v.role && <p className="tv-sub">{v.role}</p>}
    </div>
  </section>;
}

function Entry({ v }: { v: View }) {
  return <section className="tv-entry">
    {v.media && <Media className="tv-media" id={v.media} alt="" />}
    <div className="tv-text">
      <p className="tv-sub">{[v.session !== null && v.session !== undefined && `Сессия ${v.session}`, v.date].filter(Boolean).join(" · ")}</p>
      <h1>{v.title}</h1>
      {v.summary && <p className="tv-lead">{v.summary}</p>}
      {v.body && <div className="tv-body"><Markdown text={v.body} /></div>}
    </div>
  </section>;
}

function Picture({ v }: { v: View }) {
  return <section className="tv-picture">
    {v.media && <Media className="tv-full" id={v.media} alt={v.title ?? ""} />}
  </section>;
}

/** Поле боя на весь экран: только просмотр, двигает и назначает цели Мастер. */
function Combat({ v }: { v: View }) {
  const tokens = v.tokens ?? [];
  const pieces: Piece[] = tokens.map((t) => ({ id: t.id, name: t.name, side: t.side, x: t.x, y: t.y, media: t.media, target: t.target, hp: t.hp_max ? { cur: t.hp_current ?? 0, max: t.hp_max } : null }));
  const cols = v.cols ?? 2, rows = v.rows ?? 2;
  // Кадр: «вся карта», пара атакующий — цель (масштаб по обеим), фишка в центре или середина героев.
  const byId = new Map(tokens.map((t) => [t.id, t]));
  const focus = v.focus_token ? byId.get(v.focus_token) : undefined;
  const target = focus?.target ? byId.get(focus.target) : undefined;
  const party = tokens.filter((t) => t.side === "party");
  const xs = party.map((t) => t.x), ys = party.map((t) => t.y);
  const middle = party.length
    ? { cx: (Math.min(...xs) + Math.max(...xs) + 1) / 2, cy: (Math.min(...ys) + Math.max(...ys) + 1) / 2 }
    : { cx: cols / 2, cy: rows / 2 };
  const frame = battleFrame({
    cols, rows, showAll: !!v.show_all,
    focus: focus ? { x: focus.x, y: focus.y } : null,
    target: target ? { x: target.x, y: target.y } : null,
    middle,
  });
  return <section className="tv-battle">
    <Board cols={cols} rows={rows} map={v.map ?? null} pieces={pieces} label={v.title ?? "Поле боя"} fill={frame} />
  </section>;
}
