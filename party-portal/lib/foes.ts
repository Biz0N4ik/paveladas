/**
 * Готовые противники. КД и хиты — из справочника кампании (gm-quick-reference).
 * Остальное (характеристики, чувства, языки, инициатива, скорость, атаки, особенности) — стандартные блоки 5e (SRD),
 * в справочнике их нет: Мастер проверяет перед игрой.
 */
export const ABILITY_KEYS = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type AbilityKey = (typeof ABILITY_KEYS)[number];
export const ABILITY_NAMES: Record<AbilityKey, string> = { str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма" };
export type Abilities = Record<AbilityKey, number>;

export type FoePreset = {
  name: string; ac: number; hp: number; initiative: number; speed: string; attacks: string; notes: string;
  abilities: Abilities; skills: string; senses: string; languages: string;
};

const SRD_ATTACKS_BANDIT = "Скимитар | +3 | 1к6+1 рубящий\nЛёгкий арбалет | +3 | 1к8+1 колющий";
const BANDIT: Omit<FoePreset, "name"> = {
  ac: 12, hp: 11, initiative: 1, speed: "30 фт.", attacks: SRD_ATTACKS_BANDIT, notes: "",
  abilities: { str: 11, dex: 12, con: 12, int: 10, wis: 10, cha: 10 }, skills: "", senses: "пассивное Восприятие 10", languages: "любой один (обычно общий)",
};

export const FOE_PRESETS: readonly FoePreset[] = [
  { name: "Бандит 1", ...BANDIT },
  { name: "Бандит 2", ...BANDIT },
  { name: "Скелет", ac: 13, hp: 13, initiative: 2, speed: "30 фт.",
    attacks: "Короткий меч | +4 | 1к6+2 колющий\nКороткий лук | +4 | 1к6+2 колющий",
    notes: "Уязвим к дробящему. Иммунитет к яду и истощению, к состоянию «отравлен».",
    abilities: { str: 10, dex: 14, con: 15, int: 6, wis: 8, cha: 5 }, skills: "", senses: "тёмное зрение 60 фт., пассивное Восприятие 9",
    languages: "понимает языки, которые знал при жизни, но не говорит" },
  { name: "Волк", ac: 13, hp: 11, initiative: 2, speed: "40 фт.",
    attacks: "Укус | +4 | 2к4+2 колющий",
    notes: "Укус: при провале спасброска Силы (СЛ 11) цель сбита с ног.",
    abilities: { str: 12, dex: 15, con: 12, int: 3, wis: 12, cha: 6 }, skills: "Восприятие +3\nСкрытность +4", senses: "пассивное Восприятие 13", languages: "—" },
];

export const presetByName = (name: string) => FOE_PRESETS.find((p) => p.name === name) ?? null;

/** Строка portal.foes для готового противника: и для списка на /gm/foes, и для фишки на поле. */
export function presetRow(p: FoePreset) {
  return {
    name: p.name, ac: p.ac, hp_max: p.hp, hp_current: p.hp, initiative: p.initiative, speed: p.speed, attacks: p.attacks, notes: p.notes,
    ...p.abilities, skills: p.skills, senses: p.senses, languages: p.languages, saves: "", spells: "", roleplay: "",
  };
}

/** Карточка противника из таблицы portal.foes. Характеристики пустые, пока Мастер их не внёс. */
export type Foe = {
  id: string; name: string; ac: number | null; hp_max: number; hp_current: number; initiative: number | null;
  speed: string; attacks: string; notes: string; media_id: string | null; on_table: boolean;
  str: number | null; dex: number | null; con: number | null; int: number | null; wis: number | null; cha: number | null;
  saves: string; skills: string; senses: string; languages: string; spells: string; roleplay: string;
};

export type Attack = { name: string; bonus: string; damage: string };

/** Атаки из текста: по одной в строке, «название | бонус | урон». Пустые строки пропускаем. */
export function parseAttacks(text: string): Attack[] {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name = "", bonus = "", damage = ""] = line.split("|").map((p) => p.trim());
    return { name, bonus, damage };
  });
}

/** Бонусы навыков и спасбросков: по одной строке «Название +N». Непонятные строки возвращаются в bad. */
export function parseBonuses(text: string): { items: { name: string; bonus: number }[]; bad: string[] } {
  const items: { name: string; bonus: number }[] = [], bad: string[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const m = /^(.+?)\s+([+\-−]\s*\d{1,2})$/.exec(line);
    if (!m) { bad.push(line); continue; }
    items.push({ name: m[1].trim(), bonus: Number(m[2].replace(/\s/g, "").replace("−", "-")) });
  }
  return { items, bad };
}

/** Модификатор характеристики по правилам 5e: (значение − 10) / 2, округление вниз. */
export const abilityMod = (score: number) => Math.floor((score - 10) / 2);
