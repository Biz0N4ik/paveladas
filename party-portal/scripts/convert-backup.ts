// Конвертер: JSON резервной копии (/gm-export) → файл кампании .campaign для загрузки на новом сайте.
// Запуск: npm run convert:backup -- campaign-2026-01-01.json [out.campaign] [--images папка] [--media-map map.json]
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fromBundle } from "../lib/seed";
import { convertBackup, packCampaign } from "../public/convert-core.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const args = process.argv.slice(2);
const flags: Record<string, string> = {};
const positional: string[] = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--images" || args[i] === "--media-map") flags[args[i].slice(2)] = args[++i] ?? "";
  else positional.push(args[i]);
}
const input = positional[0];
if (!input) {
  console.error("Использование: npm run convert:backup -- <резервная-копия.json> [выход.campaign] [--images папка] [--media-map map.json]");
  console.error("Браузерный вариант без установки Node: откройте party-portal/public/convert.html");
  process.exit(1);
}
if (!existsSync(input)) throw new Error(`Нет файла: ${input}`);
const backup = JSON.parse(readFileSync(input, "utf8"));

const mediaFiles: { id: string; name: string; bytes: Uint8Array }[] = [];
const add = (id: string, file: string) => {
  if (!existsSync(file)) { console.warn(`Нет файла картинки: ${file}`); return; }
  mediaFiles.push({ id, name: path.basename(file), bytes: new Uint8Array(readFileSync(file)) });
};
if (flags.images) {
  for (const file of walk(flags.images)) {
    const id = UUID.exec(path.basename(file))?.[0];
    if (id) add(id, file);
  }
}
if (flags["media-map"]) {
  const map = JSON.parse(readFileSync(flags["media-map"], "utf8")) as Record<string, string>;
  for (const [id, rel] of Object.entries(map)) add(id, path.resolve(path.dirname(flags["media-map"]), rel));
}

const { campaign, files, warnings, stats } = convertBackup(backup, mediaFiles);
const bytes = Buffer.from(await packCampaign(campaign, files));
// Проверяем тем же валидатором, что и загрузка на сайте
fromBundle(bytes);
const out = positional[1] ?? `${input.replace(/\.json$/i, "")}.campaign`;
writeFileSync(out, bytes);

console.log(`Готово: ${out} (${(bytes.length / 1e6).toFixed(2)} МБ)`);
console.log(`Героев: ${stats.characters}, записей: ${stats.entries}, заданий: ${stats.quests}, NPC: ${stats.npcs}, тайн: ${stats.secrets}, картинок: ${stats.files}`);
if (bytes.length > 4_300_000) console.warn("Внимание: файл больше 4,3 МБ — хостинг может не принять загрузку");
for (const w of warnings) console.warn(`! ${w}`);
console.log("Загрузите этот файл на новом сайте по ссылке Мастера на экране «Кабинет пуст».");
