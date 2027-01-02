// Что не помещается в .campaign (комиксы, листы NPC, состояния, запросы, журнал) — в читаемый Markdown,
// чтобы при переезде ничего не пропало: текст можно внести вручную или подгрузить в базу.
// Запуск: npm run export:leftovers -- campaign-XXXX.json [out.md]
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const [inFile, out] = process.argv.slice(2);
if (!inFile) {
  console.error("Использование: npm run export:leftovers -- резервная-копия.json [файл-резерва.md]");
  process.exit(1);
}
const d = JSON.parse(readFileSync(inFile, "utf8"));
const rows = (t: string) => (Array.isArray(d[t]) ? d[t] : []);
const slug = new Map(rows("characters").map((c: any) => [c.id, c.slug]));
const md: string[] = ["# Что не переносится в .campaign", "", `Файл-источник: ${path.basename(inFile)}. Это содержимое старого кабинета, которое формат файла кампании не хранит.`, ""];
const esc = (v: unknown) => String(v ?? "").trim();

if (rows("comics").length) {
  const panels = rows("comic_panels");
  md.push(`## Комиксы (${rows("comics").length})`, "");
  for (const c of rows("comics").slice().sort((a: any, b: any) => String(a.created_at).localeCompare(String(b.created_at)))) {
    md.push(`### ${esc(c.title)}${esc(c.subtitle) ? ` — ${esc(c.subtitle)}` : ""}`, "");
    if (c.visibility === "character") md.push(`Открыт персонажу: \`${slug.get(c.character_id) ?? c.character_id}\``, "");
    else if (c.visibility !== "party") md.push(`Видимость: ${c.visibility}`, "");
    for (const p of panels.filter((p: any) => p.comic_id === c.id).slice().sort((a: any, b: any) => (a.sort ?? 0) - (b.sort ?? 0))) {
      md.push(`**Кадр ${Number(p.sort) + 1}${p.wide ? " (широкий)" : ""}**`);
      if (esc(p.sketch)) md.push("", `> Эскиз: ${esc(p.sketch)}`);
      if (esc(p.body)) md.push("", esc(p.body));
      if (p.media_id) md.push("", `*(картинка \`media/${p.media_id}\` — байты в резервной копии не хранятся)*`);
      md.push("");
    }
  }
}
for (const [table, title, cols] of [
  ["npc_stats", "Листы NPC", ["npc_id", "str", "dex", "con", "int", "wis", "cha", "ac", "speed", "hp", "saves", "skills", "senses", "languages", "attacks", "traits", "spells", "roleplay"]],
  ["change_requests", "Запросы на правки", ["character_id", "kind", "field", "value", "message", "status", "gm_comment", "created_at"]],
  ["conditions", "Состояния героев", ["character_id", "key", "note"]],
  ["player_notes", "Личные заметки игроков", ["character_id", "body"]],
  ["foes", "Карточки противников", ["name", "cr", "stats"]],
] as [string, string, string[]][]) {
  const list = rows(table);
  if (!list.length) continue;
  md.push(`## ${title} (${list.length})`, "", "| " + cols.join(" | ") + " |", "|" + cols.map(() => "---").join("|") + "|");
  for (const r of list) md.push("| " + cols.map((c) => (typeof r[c] === "object" ? JSON.stringify(r[c]) : esc(r[c]).replace(/\|/g, "\\|").replace(/\n/g, " "))).join(" | ") + " |");
  md.push("");
}
const media = new Set<string>();
for (const t of ["characters", "inventory", "campaign_entries", "npcs", "comic_panels"]) {
  for (const r of rows(t)) for (const k of ["media_id", "portrait_media_id", "art_media_id"]) if (r[k]) media.add(String(r[k]));
}
md.push(`## Картинки (${media.size})`, "", "В JSON-копии есть только ссылки на изображения, но не сами файлы. Чтобы перенести картинки, вытащите байты из таблицы `portal.media` на старом сайте и приложите их конвертеру (файлы вида `<id>.png`, или папка — в `npm run convert:backup -- ... --images папка`).");

const file = out ?? path.join(path.dirname(inFile), path.basename(inFile, ".json") + "-не-переносится.md");
writeFileSync(file, md.join("\n") + "\n");
console.log(`Резерв непереносимого: ${file} (${(md.join("\n").length / 1024).toFixed(1)} КБ, картинок без байтов: ${media.size})`);
