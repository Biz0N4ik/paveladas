// Собирает версию для GitHub Pages: docs/dnd/. Личное шифруется ключом из ссылки, тайны Мастера не выкладываются совсем.
// Ключи лежат в private/pages-keys.json. Потеряете файл: все ссылки сменятся.
import { createCipheriv, createHash, createHmac } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { seedFile } from "../lib/db";
import { newKey } from "../lib/keys";
import { ABILITIES, ABILITY_KEYS, CLASSES, mod, profBonus, SKILLS, SKILL_KEYS, type Ability } from "../lib/rules";
import { seedSchema } from "../lib/seed";

const out = path.resolve("../docs/dnd"), file = seedFile(), dir = path.dirname(file), data = seedSchema.parse(JSON.parse(readFileSync(file, "utf8")));
const keysFile = "private/pages-keys.json";
const keys: Record<string, string> = existsSync(keysFile) ? JSON.parse(readFileSync(keysFile, "utf8")) : {};
for (const who of ["gm", ...data.characters.map((c) => c.slug)]) keys[who] ??= newKey();
writeFileSync(keysFile, JSON.stringify(keys, null, 2));

const sha = (s: string) => createHash("sha256").update(s).digest();
const id = (key: string, name: string) => sha(`file:${key}:${name}`).subarray(0, 16).toString("hex");
rmSync(path.join(out, "d"), { recursive: true, force: true }); mkdirSync(path.join(out, "d"), { recursive: true });
let total = 0;
function put(key: string, name: string, plain: Buffer) {
  const secret = sha(`aes:${key}`);
  // Вектор зависит от содержимого: одинаковые данные дают тот же файл, разные никогда не делят вектор
  const iv = createHmac("sha256", secret).update(name).update("\0").update(plain).digest().subarray(0, 12);
  const c = createCipheriv("aes-256-gcm", secret, iv), body = Buffer.concat([iv, c.update(plain), c.final(), c.getAuthTag()]);
  writeFileSync(path.join(out, "d", `${id(key, name)}.bin`), body); total += body.length;
}

for (const c of data.characters) {
  const key = keys[c.slug], s = c.stats, prof = profBonus(c.level), done = new Set<string>();
  const need = (k: "ac" | "hp_max" | "speed" | Ability) => { const v = s[k]; if (v == null) throw new Error(`${c.slug}: не указано ${k}`); return v; };
  const img = (p?: string | null) => { if (!p) return undefined; const name = sha(`img:${p}`).toString("hex").slice(0, 16); if (!done.has(name)) { put(key, name, readFileSync(path.resolve(dir, p))); done.add(name); } return name; };
  const m = (k: Ability) => mod(need(k)), skill = (k: keyof typeof SKILLS) => m(SKILLS[k][1]) + (s.skills[k] === "expert" ? 2 : s.skills[k] ? 1 : 0) * prof;
  const cls = c.classKey ? CLASSES[c.classKey] : null, saves = s.saves ?? cls?.saves ?? [];
  const cast = ({ cleric: "wis", ranger: "wis", artificer: "int" } as Record<string, Ability>)[c.classKey ?? ""];
  const mine = (v: string) => v === "party" || v === `character:${c.slug}`, own = (v: string) => v !== "party" || undefined;
  const hero = {
    slug: c.slug, name: c.name, level: c.level, class: c.className ?? cls?.name ?? "", subclass: c.subclass, species: c.species, background: c.background, age: c.age,
    appearance: c.appearance, backstory: c.backstory, goals: c.goals, plans: c.plans, handout: c.handoutFile ? readFileSync(path.resolve(dir, c.handoutFile), "utf8") : c.handout,
    face: img(c.portrait), art: img(c.art), ac: need("ac"), hp: need("hp_max"), speed: need("speed"), init: s.initiative ?? m("dex"), prof, die: cls?.hitDie ?? 8, con: m("con"),
    stats: ABILITY_KEYS.map((k) => ({ name: ABILITIES[k][0], v: s[k], mod: m(k) })),
    saves: ABILITY_KEYS.map((k) => ({ name: ABILITIES[k][0], on: saves.includes(k) ? "prof" : undefined, v: m(k) + (saves.includes(k) ? prof : 0) })),
    skills: SKILL_KEYS.map((k) => ({ name: SKILLS[k][0], hint: ABILITIES[SKILLS[k][1]][1], on: s.skills[k], v: skill(k) })),
    passive: [["Внимательность", 10 + skill("perception")], ["Проницательность", 10 + skill("insight")], ["Анализ", 10 + skill("investigation")]],
    languages: s.languages, proficiencies: s.proficiencies, coins: { pp: s.pp, gp: s.gp, ep: s.ep, sp: s.sp, cp: s.cp }, magic: cast && c.spells.length ? [ABILITIES[cast][0], m(cast) + prof] : undefined,
    attacks: c.attacks, features: c.features.map(({ name, body, confirmed }) => ({ name, body, confirmed })), spells: c.spells, resources: c.resources.map(({ name, max, recharge, kind }) => ({ name, max, recharge, kind })),
    items: c.inventory.map(({ image, weight: _, ...i }) => ({ ...i, img: img(image) })),
    rules: data.rules.filter((r) => r.enabled && (!r.character || r.character === c.slug)).map((r) => ({ title: r.title, body: r.body, costs: r.hp_costs })),
    entries: data.entries.filter((e) => mine(e.visibility)).map((e) => ({ kind: e.kind, title: e.title, summary: e.summary, body: e.body, img: img(e.image), own: own(e.visibility) })),
    quests: data.quests.filter((q) => mine(q.visibility)).map((q) => ({ title: q.title, body: q.body, own: own(q.visibility) })),
    npcs: data.npcs.filter((n) => mine(n.visibility)).map((n) => ({ name: n.name, role: n.role, place: n.place, body: n.body, img: img(n.image), own: own(n.visibility) })),
  };
  for (const list of [hero.items, hero.resources]) if (new Set(list.map((x) => x.name)).size !== list.length) throw new Error(`${c.slug}: одинаковые названия, счётчики перепутаются`);
  put(key, "data", Buffer.from(JSON.stringify({ title: data.campaign.title, next: data.campaign.next_game, hero })));
}
put(keys.gm, "data", Buffer.from(JSON.stringify({ gm: true, title: data.campaign.title, next: data.campaign.next_game, players: data.characters.map((c) => ({ key: keys[c.slug], player: c.player ?? c.name })) })));

// Стили общие с основной версией, плюс шрифты
const fonts = [["Alegreya", "alegreya", 700], ["Alegreya", "alegreya", 800], ["Alegreya Sans", "alegreya-sans", 400], ["Alegreya Sans", "alegreya-sans", 700]] as const;
mkdirSync(path.join(out, "fonts"), { recursive: true });
let css = "/* Собрано из party-portal/app/globals.css: правьте там и запускайте npm run pages */\n";
for (const [family, pkg, weight] of fonts) for (const [set, range] of [["cyrillic", "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116"], ["latin", "U+0000-00FF, U+2000-206F, U+2212"]]) {
  const f = `${pkg}-${set}-${weight}-normal.woff2`; copyFileSync(`node_modules/@fontsource/${pkg}/files/${f}`, path.join(out, "fonts", f));
  css += `@font-face { font-family: "${family}"; font-weight: ${weight}; font-display: swap; src: url(fonts/${f}) format("woff2"); unicode-range: ${range}; }\n`;
}
copyFileSync("node_modules/@fontsource/alegreya/LICENSE", path.join(out, "fonts/OFL.txt"));
css += readFileSync("app/globals.css", "utf8") + `
.hp-more-1 { grid-template-columns: 1fr; } .res-btns { margin-top: 8px; } .pm { display: flex; gap: 6px; flex: none; } .pm .btn { width: 44px; padding: 0; font-size: 1.3rem; }
.toast { position: fixed; z-index: 9; left: 50%; bottom: calc(74px + env(safe-area-inset-bottom)); transform: translateX(-50%); width: max-content; max-width: calc(100% - 24px); padding: 10px 16px; border-radius: 4px; background: var(--pine); color: #fff; font-weight: 700; box-shadow: 0 6px 20px #0008; } .toast-bad { background: var(--wine-2); }
img[data-img]:not([src]) { visibility: hidden; } .copy { margin-top: 6px; }
`;
writeFileSync(path.join(out, "style.css"), css);
console.log(`Готово: ${out}, зашифровано ${(total / 1e6).toFixed(1)} МБ. Ссылки: node -p "require('./private/pages-keys.json')"`);
