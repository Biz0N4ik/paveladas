import { Media } from "@/components/link";
import { ScreenRefresh } from "@/components/refresh";
import { Markdown } from "@/components/ui";
import { getDb } from "@/lib/db";
import { CONDITIONS } from "@/lib/rules";
import { requireScreen } from "@/lib/session";

/** Что приходит с сервера: только то, что Мастер выбрал. Других полей у экрана нет. */
type View = {
  kind: "blank" | "hero" | "npc" | "entry" | "media";
  campaign: string | null;
  name?: string; species?: string | null; class?: string | null; level?: number;
  portrait?: string | null; art?: string | null; ac?: number | null; hp_current?: number | null; hp_max?: number | null; conditions?: string[];
  role?: string; place?: string; body?: string; media?: string | null;
  title?: string; summary?: string; date?: string | null; session?: number | null;
  alt?: string;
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
      : <Picture v={view} />}
  </main>;
}

function Blank({ title }: { title?: string | null }) {
  return <section className="tv-blank"><h1>{title ?? "Кабинет партии"}</h1></section>;
}

function Hero({ v }: { v: View }) {
  const art = v.art ?? v.portrait;
  const hp = v.hp_max !== null && v.hp_max !== undefined && v.hp_current !== null && v.hp_current !== undefined;
  return <section className="tv-hero">
    {art && <Media className="tv-art" id={art} alt={`${v.name}`} />}
    <div className="tv-card">
      <h1>{v.name}</h1>
      <p className="tv-sub">{[v.species, v.class, v.level && `${v.level}-й уровень`].filter(Boolean).join(", ")}</p>
      {hp && <div className="tv-hp"><span>Хиты {v.hp_current} / {v.hp_max}</span><progress max={v.hp_max!} value={v.hp_current!} aria-label="Хиты" /></div>}
      <dl className="tv-facts">
        {v.ac !== null && v.ac !== undefined && <div><dt>КД</dt><dd>{v.ac}</dd></div>}
      </dl>
      {!!v.conditions?.length && <ul className="tv-chips" aria-label="Состояния">{v.conditions.map((c) => <li key={c}>{CONDITIONS[c] ?? c}</li>)}</ul>}
    </div>
  </section>;
}

function Npc({ v }: { v: View }) {
  return <section className="tv-entry">
    {v.media && <Media className="tv-media" id={v.media} alt={v.name ?? ""} />}
    <div className="tv-text">
      <h1>{v.name}</h1>
      {(v.role || v.place) && <p className="tv-sub">{[v.role, v.place].filter(Boolean).join(", ")}</p>}
      {v.body && <div className="tv-body"><Markdown text={v.body} /></div>}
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
