/** Готовые противники из истории: имя фишки. Картинку фишки Мастер загружает сам. */
export const FOE_PRESETS = ["Бандит 1", "Бандит 2", "Скелет", "Волк"] as const;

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
