// Собирает автономную версию конвертера: один HTML-файл без сайта, сервера и интернета.
// Источники: public/convert.html (интерфейс) + public/convert-core.js (логика, export вырезается).
// Запуск: npm run build:convert
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";

const page = readFileSync("public/convert.html", "utf8");
const core = readFileSync("public/convert-core.js", "utf8").replace(/^export\s+/gm, "");
if (/^export[\s{]/m.test(core)) throw new Error("В convert-core.js остался export после вырезания");

const marker = /<script type="module">([\s\S]*?)<\/script>/;
const m = page.match(marker);
if (!m) throw new Error("Не найден модульный скрипт в convert.html");
const app = m[1].replace(/^[ \t]*(import|export)\s[^\n]*$/gm, "").trim();

const standalone = page
  .replace(marker, `<script>\n${core.trim()}\n\n${app}\n</script>`)
  .replace(
    "Конвертер резервной копии<small>JSON из «Ещё → Скачать резервную копию» → файл .campaign для нового сайта</small>",
    "Автономный конвертер<small>Один файл, работает без сайта и без интернета — просто откройте его двойным кликом</small>",
  )
  .replace("<title>Конвертер: резервная копия (.json) → файл кампании (.campaign)</title>", "<title>Автономный конвертер: .json → .campaign</title>")
  .replace(
    '<div class="note">Файл никуда не отправляется',
    '<div class="note">Автономная версия: ничего устанавливать не нужно, интернет не требуется. Файл никуда не отправляется',
  );

for (const [needle, what] of [["Автономный конвертер", "заголовок"], ["Автономная версия", "примечание"]]) {
  if (!standalone.includes(needle)) throw new Error(`Шаблон не заменился: ${what}`);
}
if (standalone.includes('type="module"')) throw new Error("В автономной версии остался модульный скрипт");

// Синтаксическая проверка встроенного скрипта как классического (не модуля)
const script = standalone.match(/<script>([\s\S]*?)<\/script>/)?.[1];
if (!script) throw new Error("Не найден скрипт в автономной версии");
if (/^[ \t]*(import|export)[\s{]/m.test(script)) throw new Error("В автономном скрипте остались import/export — браузер их не выполнит");
if (!script.includes("process.versions?.node") || !script.includes("bySort")) throw new Error("Автономная версия собрана из устаревшего convert-core.js");
const check = path.join(tmpdir(), `standalone-check-${process.pid}.js`);
writeFileSync(check, script);
const r = spawnSync(process.execPath, ["--check", check], { encoding: "utf8" });
if (r.status !== 0) throw new Error(`Синтаксическая ошибка в автономном скрипте:\n${r.stderr}`);

writeFileSync("public/convert-standalone.html", standalone);
console.log(`Готово: public/convert-standalone.html (${(standalone.length / 1024).toFixed(1)} КБ, синтаксис ок)`);
