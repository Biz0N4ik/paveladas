import "server-only";
import type { Tx } from "./db";
import type { Training } from "./rules";
import { featureBody } from "./rules";
import { spellBody } from "./compendium";

export type Hero = {
  id: string; slug: string; name: string; species: string | null; class_key: string | null; class_name: string | null; subclass: string | null; level: number;
  background: string | null; age: string | null; appearance: string | null; backstory: string | null; goals: string | null; plans: string | null; handout: string | null;
  portrait_media_id: string | null; art_media_id: string | null; owner_user_id: string | null;
};
export type Stats = Record<"str" | "dex" | "con" | "int" | "wis" | "cha" | "ac" | "hp_max" | "hp_current" | "speed" | "initiative" | "prof_bonus" | "hit_die" | "xp" | "cp" | "sp" | "ep" | "gp" | "pp", number | null>
  & { character_id: string; hp_temp: number; hit_dice_used: number; death_success: number; death_fail: number; inspiration: boolean; saves: string[]; skills: Record<string, Training>; languages: string | null; proficiencies: string | null };
export type Attack = { id: string; name: string; to_hit: string | null; damage: string | null; notes: string; confirmed: boolean };
export type Feature = { id: string; name: string; origin: string; level: number; body: string; confirmed: boolean };
export type Spell = { id: string; name: string; level: number; body: string; confirmed: boolean };
export type Resource = { id: string; character_id: string; name: string; kind: "pool" | "slot"; slot_level: number | null; max: number; used: number; recharge: string; confirmed: boolean };
export type Item = { id: string; name: string; qty: number; weight: number | null; body: string; equipped: boolean; consumable: boolean; media_id: string | null; confirmed: boolean };
export type Condition = { key: string; level: number | null };
export type Request = { id: string; character_id: string; hero: string; slug: string; kind: "change" | "level_up"; field: string | null; value: string | null; picks: Record<string, unknown> | null; message: string; status: string; gm_comment: string; created_at: Date };
export type Change = { batch: string; at: Date; actor: string | null; reason: string; hero: string | null; reverted: boolean; opaque: boolean; rows: { entity: string; action: string; label: string; before: any; after: any }[] };

export async function hero(t: Tx, slug: string) {
  const [c] = await t.q<Hero>("select * from portal.characters where slug = $1", [slug]);
  if (!c) return null;
  const by = [c.id];
  const [stats] = await t.q<Stats>("select * from portal.character_stats where character_id = $1", by);
  return {
    c, stats,
    attacks: await t.q<Attack>("select * from portal.attacks where character_id = $1 order by sort, name", by),
    features: (await t.q<Feature>("select * from portal.features where character_id = $1 order by level, sort, name", by)).map((x) => ({ ...x, body: x.body || featureBody(x.name) })),
    spells: (await t.q<Spell>("select * from portal.spells where character_id = $1 order by level, name", by)).map((x) => ({ ...x, body: spellBody(x.name, x.body) })),
    resources: await t.q<Resource>("select * from portal.resources where character_id = $1 order by kind, slot_level, sort, name", by),
    items: await t.q<Item>("select *, weight::float8 as weight from portal.inventory where character_id = $1 order by equipped desc, sort, name", by),
    conditions: await t.q<Condition>("select key, level from portal.conditions where character_id = $1 order by key", by),
  };
}
export type FullHero = NonNullable<Awaited<ReturnType<typeof hero>>>;

export const requests = (t: Tx, where = "true", params: unknown[] = []) => t.q<Request>(
  `select r.*, c.name as hero, c.slug from portal.change_requests r join portal.characters c on c.id = r.character_id where ${where} order by (r.status = 'pending') desc, r.created_at desc limit 60`, params);

export const lastSession = async (t: Tx) => (await t.q<{ id: string; title: string; session_no: number | null; summary: string; body: string; media_id: string | null }>(
  "select id, title, session_no, summary, body, media_id from portal.campaign_entries where kind = 'session' and visibility = 'party' order by session_no desc nulls last, created_at desc limit 1"))[0];

/** Дата ближайшей игры, если она ещё не прошла. */
export const nextGame = async (t: Tx) => (await t.q<{ d: string | null }>("select next_game::text as d from portal.campaign where next_game >= (now() at time zone $1)::date", [process.env.PORTAL_TZ || "Europe/Minsk"]))[0]?.d ?? null;

/** Журнал: строки одного действия собраны вместе. */
export async function history(t: Tx, characterId: string | null, limit = 40): Promise<Change[]> {
  const rows = await t.q(
    `select l.batch::text as batch, l.at, l.entity, l.entity_id, l.action, l.reason, l.before, l.after, l.reverted_at, l.actor,
            p.display_name as actor_name, c.name as hero
     from portal.audit_log l left join portal.profiles p on p.user_id = l.actor left join portal.characters c on c.id = l.character_id
     where l.batch in (select distinct batch from portal.audit_log where $1::uuid is null or character_id = $1::uuid order by batch desc limit ${Number(limit)})
       and ($1::uuid is null or l.character_id = $1::uuid)
     order by l.batch desc, l.id`, [characterId]);
  const names = new Map<string, string>();
  for (const [table, col] of [["resources", "name"], ["inventory", "name"], ["attacks", "name"], ["features", "name"], ["spells", "name"], ["quests", "title"], ["npcs", "name"], ["campaign_entries", "title"], ["comics", "title"], ["comic_panels", "sort::text"]])
    for (const r of await t.q(`select id::text as id, ${col} as n from portal.${table}`)) names.set(`${table}:${r.id}`, r.n);
  const out = new Map<string, Change>();
  for (const r of rows) {
    const b: Change = out.get(r.batch) ?? { batch: r.batch, at: r.at, actor: r.actor_name ?? (r.actor ? "Мастер" : null), reason: r.reason, hero: r.hero, reverted: !!r.reverted_at, opaque: false, rows: [] };
    if (b.hero !== r.hero) b.hero = null;
    if (!r.before && !r.after) b.opaque = true;
    b.rows.push({ entity: r.entity, action: r.action, before: r.before, after: r.after,
      label: names.get(`${r.entity}:${r.entity_id}`) ?? r.after?.name ?? r.before?.name ?? r.after?.title ?? r.before?.title ?? "" });
    out.set(r.batch, b);
  }
  return [...out.values()];
}
