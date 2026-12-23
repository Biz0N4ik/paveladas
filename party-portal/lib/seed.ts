import path from "node:path";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { gunzipSync } from "node:zlib";
import type { Db, Tx } from "./db";
import { newKey } from "./keys";
import { ABILITY_KEYS, CLASSES, profBonus, SKILL_KEYS, slotName, step } from "./rules";

const text = z.string().nullish();
const num = z.number().int().nullish();
const visibility = z.enum(["party", "gm"]).or(z.string().regex(/^character:[a-z0-9-]+$/)).default("gm");

export const seedSchema = z.strictObject({
  campaign: z.strictObject({ title: z.string(), subtitle: z.string().default(""), progression: z.enum(["milestone", "xp"]).default("milestone"), next_game: text }),
  characters: z.array(z.strictObject({
    slug: z.string(), name: z.string(), /** Имя игрока: так подписана его ссылка. */ player: text, species: text, classKey: z.enum(Object.keys(CLASSES) as [string, ...string[]]).nullish(),
    className: text, subclass: text, level: z.number().int().default(1), background: text, age: text, appearance: text,
    backstory: text, goals: text, plans: text, handout: text, handoutFile: text, portrait: text, art: text,
    /** Добавить умения, ячейки и ресурсы, которые однозначно следуют из класса и уровня. */
    addClassRules: z.boolean().default(false),
    /** Показать несделанные выборы класса строками «Не подтверждено». */
    openChoices: z.boolean().default(false),
    stats: z.strictObject({
      str: num, dex: num, con: num, int: num, wis: num, cha: num, ac: num, hp_max: num, hp_current: num, speed: num, initiative: num,
      xp: num, cp: num, sp: num, ep: num, gp: num, pp: num, languages: text, proficiencies: text,
      saves: z.array(z.enum(ABILITY_KEYS as [string, ...string[]])).optional(),
      skills: z.partialRecord(z.enum(SKILL_KEYS as [string, ...string[]]), z.enum(["prof", "expert"])).default({}),
    }).prefault({}),
    attacks: z.array(z.strictObject({ name: z.string(), to_hit: text, damage: text, notes: z.string().default(""), confirmed: z.boolean().default(true) })).default([]),
    features: z.array(z.strictObject({ name: z.string(), origin: z.enum(["class", "species", "background", "other"]).default("class"), level: z.number().default(1), body: z.string().default(""), confirmed: z.boolean().default(true) })).default([]),
    spells: z.array(z.strictObject({ name: z.string(), level: z.number().default(0), body: z.string().default(""), confirmed: z.boolean().default(true) })).default([]),
    resources: z.array(z.strictObject({ name: z.string(), max: z.number(), used: z.number().default(0), recharge: z.enum(["short", "long", "manual"]).default("long"), kind: z.enum(["pool", "slot"]).default("pool"), slot_level: num, confirmed: z.boolean().default(true) })).default([]),
    inventory: z.array(z.lazy(() => item)).default([]),
    shares: z.array(z.enum(["name", "portrait", "class", "level", "background", "goals", "health"])).default([]),
  })),
  stash: z.array(z.lazy(() => item)).default([]),
  entries: z.array(z.strictObject({ kind: z.enum(["session", "event", "clue", "place"]).default("session"), session_no: num, happened_on: text, title: z.string(), summary: z.string().default(""), body: z.string().default(""), image: text, visibility })).default([]),
  quests: z.array(z.strictObject({ title: z.string(), body: z.string().default(""), status: z.enum(["active", "paused", "done", "failed"]).default("active"), visibility })).default([]),
  npcs: z.array(z.strictObject({ name: z.string(), role: z.string().default(""), place: z.string().default(""), body: z.string().default(""), image: text, visibility })).default([]),
  rules: z.array(z.strictObject({ title: z.string(), body: z.string().default(""), enabled: z.boolean().default(false), character: text, /** Режимы, за которые платят текущими хитами. */ hp_costs: z.array(z.strictObject({ name: z.string(), hp: z.number().int().min(1) })).default([]) })).default([]),
  secrets: z.array(z.strictObject({ title: z.string(), body: text, file: text, character: text })).default([]),
});
const item = z.strictObject({ name: z.string(), qty: z.number().int().default(1), weight: z.number().nullish(), body: z.string().default(""), equipped: z.boolean().default(false), consumable: z.boolean().default(false), image: text, confirmed: z.boolean().default(true) });

export const GM_ID = "00000000-0000-4000-8000-000000000001";
export const playerId = (i: number) => `00000000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`;

const MIME: Record<string, string> = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".avif": "image/avif" };

export type Source = { data: z.infer<typeof seedSchema>; read: (rel: string) => Buffer };
export function fromFile(file: string): Source {
  return { data: seedSchema.parse(JSON.parse(readFileSync(file, "utf8"))), read: (rel) => readFileSync(path.resolve(path.dirname(file), rel)) };
}

const bundleSchema = z.strictObject({ campaign: seedSchema, files: z.record(z.string(), z.string()) });
/** Файл кампании: вся кампания с картинками и текстами. Собирает scripts/bundle.ts, загружает Мастер. */
export function fromBundle(bytes: Buffer): Source {
  const { campaign, files } = bundleSchema.parse(JSON.parse(gunzipSync(bytes, { maxOutputLength: 40_000_000 }).toString("utf8")));
  return { data: campaign, read: (rel) => { if (!Object.hasOwn(files, rel)) throw new Error(`В файле кампании нет ${rel}`); return Buffer.from(files[rel], "base64"); } };
}

async function person(t: Tx, user_id: string, name: string, role: "gm" | "player") {
  const key = newKey();
  await t.q("insert into portal.profiles (user_id, display_name, role) values ($1, $2, $3)", [user_id, name, role]);
  await t.q("insert into portal.links (user_id, key) values ($1, $2)", [user_id, key]);
  return { name, path: `/k/${key}` };
}
const hasGm = async (t: Tx) => (await t.q("select 1 from portal.profiles where role = 'gm'")).length > 0;
/** Пустой кабинет: есть только ссылка Мастера, кампанию он загрузит сам. */
export const ensureGm = (db: Db) => db.asOwner(async (t) => { if (!(await hasGm(t))) await person(t, GM_ID, "Мастер", "gm"); });

/** Загружает кампанию в пустую базу и создаёт личные ссылки: каждому игроку и Мастеру, если его ещё нет. */
export async function seed(db: Db, { data, read }: Source) {
  const links: { name: string; path: string }[] = [];
  await db.asOwner(async (t) => {
    if ((await t.q("select 1 from portal.campaign")).length) throw new Error("В базе уже есть кампания: начальная загрузка пропущена");
    const insert = async (table: string, row: Record<string, unknown>) => {
      const keys = Object.keys(row).filter((k) => row[k] !== undefined);
      const [r] = await t.q(
        `insert into portal.${table} (${keys.join(", ")}) values (${keys.map((k, i) => (k === "saves" || k === "skills" ? `$${i + 1}::text::jsonb` : `$${i + 1}`)).join(", ")}) returning *`,
        keys.map((k) => row[k]));
      return r;
    };
    const image = async (rel: string | null | undefined, title: string) => rel
      ? (await insert("media", { title, mime: MIME[path.extname(rel).toLowerCase()], bytes: read(rel) })).id : null;

    await insert("campaign", data.campaign);
    if (!(await hasGm(t))) links.push(await person(t, GM_ID, "Мастер", "gm"));

    const ids = new Map<string, string>();
    for (const [sort, c] of data.characters.entries()) {
      const owner = playerId(sort + 1);
      links.push(await person(t, owner, c.player ?? `Игрок: ${c.name}`, "player"));
      const cls = c.classKey ? CLASSES[c.classKey] : undefined;
      const { id } = await insert("characters", {
        slug: c.slug, owner_user_id: owner, sort, name: c.name, species: c.species, class_key: c.classKey, class_name: c.className ?? cls?.name,
        subclass: c.subclass, level: c.level, background: c.background, age: c.age, appearance: c.appearance, backstory: c.backstory,
        goals: c.goals, plans: c.plans, handout: c.handoutFile ? read(c.handoutFile).toString("utf8") : c.handout,
        portrait_media_id: await image(c.portrait, c.name), art_media_id: await image(c.art, c.name),
      });
      ids.set(c.slug, id);
      const s = c.stats;
      await insert("character_stats", {
        ...s, character_id: id, hp_current: s.hp_current ?? s.hp_max, hit_die: cls?.hitDie, prof_bonus: profBonus(c.level),
        saves: JSON.stringify(s.saves ?? cls?.saves ?? []), skills: JSON.stringify(s.skills),
      });
      await insert("character_shares", { character_id: id, ...Object.fromEntries(c.shares.map((k) => [k, true])) });

      const features = [...c.features];
      const pools = new Map<string, Record<string, unknown>>();
      if (c.addClassRules && c.classKey) for (let level = 1; level <= c.level; level++) {
        const st = step(c.classKey, c.subclass ?? null, level);
        for (const x of st?.features ?? []) if (!features.some((y) => y.name === x.name)) features.push({ ...x, origin: "class", level, confirmed: true });
        if (c.openChoices) for (const x of st?.choices ?? []) features.push({ name: x, body: "Выбор ещё не указан", origin: "class", level, confirmed: false });
        for (const p of st?.pools ?? []) pools.set(p.name, p);
        st?.slots.forEach((max, i) => pools.set(slotName(i + 1), { name: slotName(i + 1), max, recharge: "long", kind: "slot", slot_level: i + 1 }));
      }
      for (const r of c.resources) pools.set(r.name, r);
      const items = [];
      for (const { image: img, ...r } of c.inventory) items.push({ ...r, media_id: await image(img, r.name) });
      const many: [string, Record<string, unknown>[]][] = [["attacks", c.attacks], ["features", features], ["spells", c.spells], ["resources", [...pools.values()]], ["inventory", items]];
      for (const [table, rows] of many) for (const [i, r] of rows.entries()) await insert(table, { ...r, character_id: id, ...(table === "spells" ? {} : { sort: i }) });
    }

    const vis = (v: string) => {
      if (!v.startsWith("character:")) return { visibility: v };
      const character_id = ids.get(v.slice(10));
      if (!character_id) throw new Error(`Неизвестный персонаж в видимости: ${v}`);
      return { visibility: "character", character_id };
    };
    for (const [i, { image: img, ...r }] of data.stash.entries()) await insert("inventory", { ...r, sort: i, media_id: await image(img, r.name) });
    for (const { image: img, ...r } of data.entries) await insert("campaign_entries", { ...r, ...vis(r.visibility), media_id: await image(img, r.title) });
    for (const r of data.quests) await insert("quests", { ...r, ...vis(r.visibility) });
    for (const { image: img, ...r } of data.npcs) await insert("npcs", { ...r, ...vis(r.visibility), media_id: await image(img, r.name) });
    const heroId = (slug: string | null | undefined) => {
      if (!slug) return null;
      if (!ids.has(slug)) throw new Error(`Неизвестный персонаж: ${slug}`);
      return ids.get(slug);
    };
    for (const { character, ...r } of data.rules) await insert("homebrew_rules", { ...r, character_id: heroId(character) });
    for (const r of data.secrets) await insert("gm_secrets", {
      title: r.title, body: r.file ? read(r.file).toString("utf8") : r.body ?? "", character_id: heroId(r.character),
    });
  });
  return links;
}
