// Ищет личные материалы из private/ там, куда они попадать не должны:
// в файлах, которые увидит git, и в скриптах, которые скачивает браузер.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const walk = (dir: string): string[] => existsSync(dir) ? readdirSync(dir).flatMap((f) => { const p = path.join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : [];
const needles = new Set<string>();
const add = (text: string) => { for (const line of text.split("\n")) { const s = line.replace(/^[\s#>*-]+/, "").trim(); if (s.length >= 14 && s.includes(" ")) needles.add(s); } };
for (const file of walk("private")) {
  if (/\.(md|txt)$/.test(file)) add(readFileSync(file, "utf8"));
  if (file.endsWith("campaign.json")) {
    const data = JSON.parse(readFileSync(file, "utf8"));
    for (const c of [...(data.characters ?? []), ...(data.npcs ?? [])]) needles.add(c.name);
    const LONG = new Set(["title", "body", "summary", "backstory", "goals", "plans", "appearance", "handout"]);
    JSON.stringify(data, (k, v) => { if (LONG.has(k) && typeof v === "string") add(v); return v; });
  }
}
if (!needles.size) { console.log("В private/ ничего нет: искать нечего"); process.exit(0); }

const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" }).trim();
const tracked = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean).map((f) => path.join(root, f));
const files = [...tracked, ...walk(".next/static"), ...walk("public")].filter((f) => existsSync(f));
const bad = tracked.filter((f) => /party-portal\/(private|\.data)\//.test(f)).map((f) => `${f}: файл виден git`);
const isWord = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);
for (const f of files) {
  const text = readFileSync(f, "utf8");
  for (const n of needles) { const i = text.indexOf(n); if (i >= 0 && !isWord(text[i - 1]) && !isWord(text[i + n.length])) bad.push(`${path.relative(root, f)}: «${n.slice(0, 40)}»`); }
}
if (bad.length) { console.error(`Нашлись личные материалы:\n${bad.join("\n")}`); process.exit(1); }
console.log(`Чисто: проверено файлов ${files.length}, строк для поиска ${needles.size}`);
