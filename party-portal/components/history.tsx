import { revertBatch } from "@/app/actions";
import { ActButton } from "./forms";
import { when } from "./ui";
import { ENTITY_NAMES, fieldLabel, SHARE_FIELDS } from "@/lib/entities";
import { CONDITIONS, SKILLS } from "@/lib/rules";
import type { Change } from "@/lib/queries";

const SHARE = new Set(Object.keys(SHARE_FIELDS));
const VALUES: Record<string, Record<string, string>> = {
  role: { off: "доступ закрыт", player: "игрок", gm: "Мастер" },
  visibility: { party: "вся партия", gm: "только Мастер", character: "один герой" },
  status: { active: "активно", paused: "отложено", done: "выполнено", failed: "провалено" },
  progression: { milestone: "по вехам", xp: "по опыту" },
};
const HIDDEN = new Set(["id", "character_id", "sort", "slug"]);
function show(key: string, v: any): string {
  if (v === null || v === undefined || v === "") return "пусто";
  if (typeof v === "boolean") return v ? "да" : "нет";
  if (VALUES[key]?.[v]) return VALUES[key][v];
  if (key === "key") return CONDITIONS[v] ?? v;
  if (key === "skills") return Object.keys(v).map((k) => (SKILLS as any)[k]?.[0] ?? k).join(", ") || "пусто";
  if (key.endsWith("_id")) return "изменено";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return s.length > 80 ? `${s.slice(0, 80)}…` : s;
}

export function History({ list, gm }: { list: Change[]; gm: boolean }) {
  if (!list.length) return <p className="empty">Правок пока не было. Здесь появится всё, что меняли в листе: урон, ячейки, предметы.</p>;
  return <ol className="log">{list.map((c) => (
    <li key={c.batch} className={c.reverted ? "log-off" : ""}>
      <div className="log-head"><strong>{c.reason || "Правка"}</strong>{gm && c.hero && <span>{c.hero}</span>}<span className="soft">{when(c.at)}, {c.actor ?? "система"}</span>{c.reverted && <span className="tag">Отменено</span>}</div>
      <ul>{c.rows.map((r, i) => {
        const name = r.entity === "conditions" ? CONDITIONS[(r.after ?? r.before)?.key] ?? "" : r.label;
        const head = [ENTITY_NAMES[r.entity], name && `«${name}»`].filter(Boolean).join(" ");
        if (r.action !== "update" || !r.after) return <li key={i}>{head}: {r.action === "insert" ? "добавлено" : r.action === "delete" ? "удалено" : "изменено"}</li>;
        return Object.keys(r.after).filter((k) => !HIDDEN.has(k) || k === "character_id").map((k) => <li key={`${i}${k}`}>{name && r.entity !== "characters" ? `${name}: ` : ""}{r.entity === "character_shares" && SHARE.has(k) ? (SHARE_FIELDS as any)[k] : fieldLabel(k)}: <s>{show(k, r.before?.[k])}</s> → <b>{show(k, r.after[k])}</b></li>);
      })}</ul>
      {gm && !c.reverted && !c.opaque && <ActButton className="link" act={revertBatch.bind(null, c.batch)} confirm="Точно откатить?">Откатить</ActButton>}
    </li>))}</ol>;
}
