import { ABILITY_KEYS, type AbilityKey, type Foe } from "@/lib/foes";

/** Карточка существа: одинаковая для противника и NPC. Поля, которых у типа нет, — null или пустая строка. */
export type Creature = {
  id: string; name: string; kind: string; media_id: string | null;
  ac: number | null; speed: string; initiative: number | null;
  /** Хиты есть только у противников: NPC в бою хитов не ведут. */
  hp: { cur: number; max: number } | null;
  abilities: Record<AbilityKey, number | null>;
  saves: string; skills: string; senses: string; languages: string;
  traits: string; attacks: string; spells: string; roleplay: string; about: string;
  /** Куда вести для правки: библиотека «Существа». */
  edit: string;
};

/** Строка NPC с характеристиками (join portal.npcs и portal.npc_stats). */
export type NpcRow = {
  id: string; name: string; role: string | null; place: string | null; body: string | null; media_id: string | null; on_table: boolean;
  ac: number | null; initiative: number | null; speed: string | null;
  str: number | null; dex: number | null; con: number | null; int: number | null; wis: number | null; cha: number | null;
  saves: string | null; skills: string | null; senses: string | null; languages: string | null;
  attacks: string | null; traits: string | null; spells: string | null; roleplay: string | null;
};

const abilitiesOf = (r: Record<AbilityKey, number | null>) => Object.fromEntries(ABILITY_KEYS.map((k) => [k, r[k] ?? null])) as Record<AbilityKey, number | null>;

export function foeCreature(f: Foe): Creature {
  return {
    id: f.id, name: f.name, kind: "Противник", media_id: f.media_id,
    ac: f.ac, speed: f.speed, initiative: f.initiative,
    hp: { cur: f.hp_current, max: f.hp_max },
    abilities: abilitiesOf(f),
    saves: f.saves, skills: f.skills, senses: f.senses, languages: f.languages,
    traits: f.notes, attacks: f.attacks, spells: f.spells, roleplay: f.roleplay, about: "",
    edit: "/gm/creatures",
  };
}

export function npcCreature(n: NpcRow): Creature {
  return {
    id: n.id, name: n.name, kind: [n.role, n.place].filter(Boolean).join(", ") || "NPC", media_id: n.media_id,
    ac: n.ac, speed: n.speed ?? "", initiative: n.initiative,
    hp: null,
    abilities: abilitiesOf(n),
    saves: n.saves ?? "", skills: n.skills ?? "", senses: n.senses ?? "", languages: n.languages ?? "",
    traits: n.traits ?? "", attacks: n.attacks ?? "", spells: n.spells ?? "", roleplay: n.roleplay ?? "", about: n.body ?? "",
    edit: "/gm/creatures",
  };
}

/** Модификатор для показа: +2, −1, 0. */
export const signedNum = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

/** NPC вместе с характеристиками. Характеристики — только у Мастера (RLS на portal.npc_stats). */
const NPC_FROM = "select n.*, s.str, s.dex, s.con, s.int, s.wis, s.cha, s.ac, s.initiative, s.speed, s.saves, s.skills, s.senses, s.languages, s.attacks, s.traits, s.spells, s.roleplay from portal.npcs n left join portal.npc_stats s on s.npc_id = n.id";
export const NPC_SELECT = `${NPC_FROM} order by n.name`;
/** Один NPC по id (параметр $1). */
export const NPC_BY_ID = `${NPC_FROM} where n.id = $1`;

/**
 * Карточки для фишек на поле: у фишки противника или NPC полная карточка, у героя — свой лист, у безымянного противника карточки нет.
 * Ключ — id фишки.
 */
export function cardsForTokens(tokens: { id: string; foe_id: string | null; npc_id: string | null }[], foes: Foe[], npcs: NpcRow[]): Record<string, Creature> {
  const foeById = new Map(foes.map((f) => [f.id, f]));
  const npcById = new Map(npcs.map((n) => [n.id, n]));
  const out: Record<string, Creature> = {};
  for (const t of tokens) {
    const foe = t.foe_id ? foeById.get(t.foe_id) : undefined;
    const npc = !foe && t.npc_id ? npcById.get(t.npc_id) : undefined;
    if (foe) out[t.id] = foeCreature(foe);
    else if (npc) out[t.id] = npcCreature(npc);
  }
  return out;
}
