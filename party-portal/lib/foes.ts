/**
 * Готовые противники. КД и хиты — из справочника кампании (gm-quick-reference).
 * Инициатива, скорость, атаки и заметки — стандартные для 5e (SRD), в справочнике их нет: Мастер проверяет перед игрой.
 */
export type FoePreset = { name: string; ac: number; hp: number; initiative: number; speed: string; attacks: string; notes: string };

export const FOE_PRESETS: readonly FoePreset[] = [
  { name: "Бандит 1", ac: 12, hp: 11, initiative: 1, speed: "30 фт.",
    attacks: "Скимитар | +3 | 1к6+1 рубящий\nЛёгкий арбалет | +3 | 1к8+1 колющий", notes: "" },
  { name: "Бандит 2", ac: 12, hp: 11, initiative: 1, speed: "30 фт.",
    attacks: "Скимитар | +3 | 1к6+1 рубящий\nЛёгкий арбалет | +3 | 1к8+1 колющий", notes: "" },
  { name: "Скелет", ac: 13, hp: 13, initiative: 2, speed: "30 фт.",
    attacks: "Короткий меч | +4 | 1к6+2 колющий\nКороткий лук | +4 | 1к6+2 колющий",
    notes: "Уязвим к дробящему. Иммунитет к яду и истощению, к состоянию «отравлен»." },
  { name: "Волк", ac: 13, hp: 11, initiative: 2, speed: "40 фт.",
    attacks: "Укус | +4 | 2к4+2 колющий",
    notes: "Укус: при провале спасброска Силы (СЛ 11) цель сбита с ног." },
];

export const presetByName = (name: string) => FOE_PRESETS.find((p) => p.name === name) ?? null;

/** Карточка противника из таблицы portal.foes. */
export type Foe = {
  id: string; name: string; ac: number | null; hp_max: number; hp_current: number; initiative: number | null;
  speed: string; attacks: string; notes: string; media_id: string | null;
};

export type Attack = { name: string; bonus: string; damage: string };

/** Атаки из текста: по одной в строке, «название | бонус | урон». Пустые строки пропускаем. */
export function parseAttacks(text: string): Attack[] {
  return text.split("\n").map((line) => line.trim()).filter(Boolean).map((line) => {
    const [name = "", bonus = "", damage = ""] = line.split("|").map((p) => p.trim());
    return { name, bonus, damage };
  });
}

/** Бонусы навыков и спасбросков NPC: по одной строке «Название +N». Непонятные строки возвращаются в bad. */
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
