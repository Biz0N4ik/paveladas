// Собирает private/ в один файл для загрузки по ссылке Мастера. Внутри тайны: не публикуйте его и не кладите в git.
import { mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { fromBundle, fromFile } from "../lib/seed";

const { data, read } = fromFile("private/campaign.json"), out = "private/publish/pepel.campaign";
const paths = [...data.characters.flatMap((c) => [c.handoutFile, c.portrait, c.art, ...c.inventory.map((i) => i.image)]), ...data.stash.map((i) => i.image),
  ...data.entries.map((e) => e.image), ...data.npcs.map((n) => n.image), ...data.secrets.map((s) => s.file)].filter((p): p is string => !!p);
const bytes = gzipSync(JSON.stringify({ campaign: data, files: Object.fromEntries(paths.map((p) => [p, read(p).toString("base64")])) }), { level: 9 });
fromBundle(bytes);
// Vercel принимает запрос не больше 4,5 МБ вместе со служебными полями
if (bytes.length > 4_300_000) throw new Error(`Файл ${(bytes.length / 1e6).toFixed(1)} МБ, а можно до 4,3: уменьшите картинки в private/web`);
mkdirSync("private/publish", { recursive: true });
writeFileSync(out, bytes);
console.log(`Готово: ${out}, ${(bytes.length / 1e6).toFixed(1)} МБ`);
