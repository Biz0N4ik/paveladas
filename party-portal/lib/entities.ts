// Описание редактируемых таблиц: из него строятся и формы Мастера, и проверка на сервере.
export type Field = {
  key: string; label: string; hint?: string; required?: boolean; wide?: boolean; def?: string | number | boolean;
} & ({ type: "text" | "area" | "date" | "check" | "visibility" | "image" | "decimal" } | { type: "int"; min?: number; max?: number } | { type: "select"; options: Record<string, string>; optional?: boolean });

const confirmed: Field = { key: "confirmed", label: "Подтверждено", type: "check", def: true };
const body = (label = "Описание"): Field => ({ key: "body", label, type: "area" });
const visibility: Field = { key: "visibility", label: "Кто видит", type: "visibility" };

type Def = { one: string; perHero: boolean; title: string; fields: Field[] };
export type Entity = "attacks" | "features" | "spells" | "resources" | "inventory" | "campaign_entries" | "quests" | "npcs" | "gm_secrets" | "homebrew_rules" | "comics" | "comic_panels" | "foes";
/** Характеристики существа (противник или NPC). Пустое значение — «не указано». */
export const NPC_STAT_KEYS = ["str", "dex", "con", "int", "wis", "cha", "ac", "initiative", "speed", "saves", "skills", "senses", "languages", "attacks", "traits", "spells", "roleplay"] as const;
const ABILITY_FIELDS: Field[] = [
  { key: "str", label: "Сила", type: "int", min: 1, max: 30 }, { key: "dex", label: "Ловкость", type: "int", min: 1, max: 30 },
  { key: "con", label: "Телосложение", type: "int", min: 1, max: 30 }, { key: "int", label: "Интеллект", type: "int", min: 1, max: 30 },
  { key: "wis", label: "Мудрость", type: "int", min: 1, max: 30 }, { key: "cha", label: "Харизма", type: "int", min: 1, max: 30 },
];
const SAVES_SKILLS: Field[] = [
  { key: "saves", label: "Спасброски", type: "area", hint: "По одной строке: Ловкость +5", def: "" },
  { key: "skills", label: "Навыки", type: "area", hint: "По одной строке: Скрытность +6", def: "" },
];
const SENSES_LANGUAGES: Field[] = [
  { key: "senses", label: "Чувства", type: "text", hint: "Например: тёмное зрение 60 фт., пассивное Восприятие 13", def: "", wide: true },
  { key: "languages", label: "Языки", type: "text", def: "", wide: true },
];
const ATTACKS: Field = { key: "attacks", label: "Атаки", type: "area", hint: "По одной в строке: название | бонус | урон. Например: Коготь | +4 | 1к6+2 рубящий", def: "" };
const SPELLS: Field = { key: "spells", label: "Заклинания", type: "area", hint: "По одной в строке. Например: Огненный снаряд — 3 круг, 3к6 огнём", def: "" };
const ROLEPLAY: Field = { key: "roleplay", label: "Характер и отыгрыш", type: "area", hint: "Черты, идеалы, привязанности, слабости, манера речи, что он хочет", def: "", wide: true };
const COMBAT_CARD: Field[] = [
  { key: "ac", label: "КД", type: "int", min: 0, max: 40 }, { key: "initiative", label: "Инициатива, бонус", type: "int", min: -10, max: 30 },
  { key: "speed", label: "Скорость", type: "text", hint: "30 фт.", def: "" },
];
/** Характеристики NPC: хранятся в portal.npc_stats (только Мастер), в форме NPC — отдельными полями. */
const NPC_STAT_FIELDS: Field[] = [...COMBAT_CARD, ...ABILITY_FIELDS, ...SAVES_SKILLS, ...SENSES_LANGUAGES,
  ATTACKS, { key: "traits", label: "Особенности", type: "area", hint: "Способности, сопротивления, уязвимости", def: "" }, SPELLS, ROLEPLAY];
export const ENTITIES: Record<Entity, Def> = {
  attacks: { one: "атаку", perHero: true, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true }, { key: "to_hit", label: "Бонус атаки", type: "text", hint: "+5" },
    { key: "damage", label: "Урон", type: "text", hint: "1к8+3 рубящий" }, { key: "notes", label: "Заметки", type: "text", wide: true, def: "" }, confirmed ] },
  features: { one: "умение", perHero: true, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true },
    { key: "origin", label: "Источник", type: "select", options: { class: "Класс", species: "Народ", background: "Предыстория", other: "Другое" } },
    { key: "level", label: "С уровня", type: "int", min: 1, max: 20, def: 1 }, body(), confirmed ] },
  spells: { one: "заклинание", perHero: true, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true }, { key: "level", label: "Круг (0: заговор)", type: "int", min: 0, max: 9, def: 0 }, body(), confirmed ] },
  resources: { one: "ресурс", perHero: true, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true },
    { key: "kind", label: "Вид", type: "select", options: { pool: "Ресурс", slot: "Ячейки заклинаний" } },
    { key: "slot_level", label: "Круг ячеек", type: "int", min: 1, max: 9 },
    { key: "max", label: "Всего", type: "int", min: 0, max: 99, def: 1 },
    { key: "recharge", label: "Восстановление", type: "select", options: { long: "Продолжительный отдых", short: "Короткий отдых", manual: "Вручную" } }, confirmed ] },
  inventory: { one: "предмет", perHero: true, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true }, { key: "qty", label: "Количество", type: "int", min: 0, max: 9999, def: 1 },
    { key: "weight", label: "Вес, фунты", type: "decimal" }, body(),
    { key: "equipped", label: "Экипировано", type: "check" }, { key: "consumable", label: "Расходуется", type: "check" }, confirmed, { key: "image", label: "Картинка", type: "image" } ] },
  campaign_entries: { one: "запись", perHero: false, title: "title", fields: [
    { key: "title", label: "Заголовок", type: "text", required: true, wide: true },
    { key: "kind", label: "Вид", type: "select", options: { session: "Сессия", event: "Событие", clue: "Зацепка", place: "Место" } },
    { key: "session_no", label: "Номер сессии", type: "int", min: 0, max: 999 }, { key: "happened_on", label: "Дата игры", type: "date" },
    { key: "summary", label: "Коротко: «В прошлый раз»", type: "area", def: "", hint: "2–3 предложения" }, body("Подробно"), visibility, { key: "image", label: "Картинка", type: "image" } ] },
  quests: { one: "задание", perHero: false, title: "title", fields: [
    { key: "title", label: "Название", type: "text", required: true, wide: true },
    { key: "status", label: "Состояние", type: "select", options: { active: "Активно", paused: "Отложено", done: "Выполнено", failed: "Провалено" } }, visibility, body() ] },
  npcs: { one: "NPC", perHero: false, title: "name", fields: [
    { key: "name", label: "Имя", type: "text", required: true }, { key: "role", label: "Кто это", type: "text", def: "" }, { key: "place", label: "Где встретить", type: "text", def: "" },
    visibility, body("Что известно"), { key: "image", label: "Портрет", type: "image" },
    ...NPC_STAT_FIELDS ] },
  gm_secrets: { one: "секрет", perHero: false, title: "title", fields: [
    { key: "title", label: "Заголовок", type: "text", required: true, wide: true }, body("Текст") ] },
  homebrew_rules: { one: "правило", perHero: false, title: "title", fields: [
    { key: "title", label: "Название", type: "text", required: true, wide: true }, body(), { key: "enabled", label: "Действует", type: "check" } ] },
  comics: { one: "комикс", perHero: false, title: "title", fields: [
    { key: "title", label: "Название", type: "text", required: true, wide: true }, { key: "subtitle", label: "Строка над названием", type: "text", def: "" }, visibility ] },
  comic_panels: { one: "кадр", perHero: false, title: "sort", fields: [
    { key: "sort", label: "Номер кадра", type: "int", min: 0, max: 999, def: 0, hint: "0: обложка" }, { key: "wide", label: "Во всю ширину", type: "check" },
    { key: "body", label: "Текст в кадре", type: "area", hint: "Каждая строка отдельно. Реплика: «— Имя: Привет!». Локация: «@ Город | где это». Стрелка в конце: «< To Be Continued». Положение: «[низ право]» в начале строки" },
    { key: "sketch", label: "Что нарисовать", type: "area", def: "", hint: "видите только вы" }, { key: "image", label: "Картинка", type: "image" } ] },
  foes: { one: "противника", perHero: false, title: "name", fields: [
    { key: "name", label: "Название", type: "text", required: true, wide: true },
    { key: "hp_max", label: "Максимум хитов", type: "int", min: 1, max: 999, required: true },
    ...COMBAT_CARD, ...ABILITY_FIELDS, ...SAVES_SKILLS, ...SENSES_LANGUAGES, ATTACKS,
    { key: "notes", label: "Особенности", type: "area", hint: "Способности, сопротивления, уязвимости", def: "" }, SPELLS, ROLEPLAY,
    { key: "image", label: "Картинка", type: "image" } ] },
};

export const HERO_FIELDS: Field[] = [
  { key: "name", label: "Имя", type: "text", required: true }, { key: "species", label: "Народ", type: "text" },
  { key: "class_key", label: "Правила класса", type: "select", optional: true, options: { barbarian: "Варвар", ranger: "Следопыт", monk: "Монах", rogue: "Плут", artificer: "Изобретатель", cleric: "Жрец" } },
  { key: "class_name", label: "Класс в карточке", type: "text" }, { key: "subclass", label: "Подкласс", type: "text" },
  { key: "background", label: "Предыстория", type: "text" }, { key: "age", label: "Возраст", type: "text" },
  { key: "appearance", label: "Внешность", type: "area", hint: "Пригодится и для кадров комикса" }, { key: "backstory", label: "Биография", type: "area" },
  { key: "goals", label: "Цели", type: "area" }, { key: "plans", label: "Планы развития", type: "area" }, { key: "handout", label: "Памятка игрока целиком", type: "area" },
  { key: "image", label: "Портрет: лицо крупно", type: "image" }, { key: "art", label: "Герой в полный рост", type: "image" },
];
export const STAT_FIELDS: Field[] = [
  { key: "str", label: "Сила", type: "int", min: 1, max: 30 }, { key: "dex", label: "Ловкость", type: "int", min: 1, max: 30 }, { key: "con", label: "Телосложение", type: "int", min: 1, max: 30 },
  { key: "int", label: "Интеллект", type: "int", min: 1, max: 30 }, { key: "wis", label: "Мудрость", type: "int", min: 1, max: 30 }, { key: "cha", label: "Харизма", type: "int", min: 1, max: 30 },
  { key: "ac", label: "КД", type: "int", min: 0, max: 40 }, { key: "hp_max", label: "Максимум хитов", type: "int", min: 1, max: 999 },
  { key: "speed", label: "Скорость, футы", type: "int", min: 0, max: 200 }, { key: "initiative", label: "Инициатива", type: "int", min: -10, max: 30, hint: "пусто: по Ловкости" },
  { key: "prof_bonus", label: "Бонус мастерства", type: "int", min: 2, max: 6 },
  { key: "hit_die", label: "Кость хитов", type: "select", optional: true, options: { "6": "к6", "8": "к8", "10": "к10", "12": "к12" } }, { key: "xp", label: "Опыт", type: "int", min: 0, max: 1000000 },
  { key: "pp", label: "Платина", type: "int", min: 0, max: 9999999 }, { key: "gp", label: "Золото", type: "int", min: 0, max: 9999999 }, { key: "ep", label: "Электрум", type: "int", min: 0, max: 9999999 },
  { key: "sp", label: "Серебро", type: "int", min: 0, max: 9999999 }, { key: "cp", label: "Медь", type: "int", min: 0, max: 9999999 },
  { key: "languages", label: "Языки", type: "area" }, { key: "proficiencies", label: "Владения", type: "area" },
];

export const REQUEST_FIELDS: Record<string, string> = {
  item: "Добавить предмет", gp: "Золото", sp: "Серебро", cp: "Медь", ep: "Электрум", pp: "Платина", xp: "Опыт", hp_max: "Максимум хитов", ac: "КД", speed: "Скорость",
  str: "Сила", dex: "Ловкость", con: "Телосложение", int: "Интеллект", wis: "Мудрость", cha: "Харизма", other: "Другое (описать словами)",
};
export const SHARE_FIELDS = { name: "Имя", portrait: "Портрет", class: "Класс и народ", level: "Уровень", background: "Предыстория", goals: "Цели", health: "Самочувствие" } as const;

const labels: Record<string, string> = {
  hp_current: "Хиты",  level: "Уровень", hp_temp: "Временные хиты", hit_dice_used: "Потрачено костей хитов", used: "Потрачено", max: "Всего", saves: "Спасброски", skills: "Навыки",
  death_success: "Успехи против смерти", death_fail: "Провалы против смерти", inspiration: "Вдохновение", owner_user_id: "Игрок", role: "Роль", display_name: "Имя", portrait_media_id: "Портрет", art_media_id: "Портрет в полный рост",
  media_id: "Картинка", visibility: "Кто видит", character_id: "Персонаж", key: "Состояние", progression: "Развитие", next_game: "Ближайшая игра", subtitle: "Подзаголовок", sort: "Порядок",
};
for (const e of [{ fields: HERO_FIELDS }, { fields: STAT_FIELDS }, ...Object.values(ENTITIES)]) for (const x of e.fields) labels[x.key] ??= x.label;
export const fieldLabel = (key: string) => labels[key] ?? key;
export const ENTITY_NAMES: Record<string, string> = {
  characters: "Карточка", character_stats: "Показатели", attacks: "Атака", features: "Умение", spells: "Заклинание", resources: "Ресурс", inventory: "Предмет", conditions: "Состояние",
  character_shares: "Что видит партия", campaign: "Кампания", homebrew_rules: "Домашнее правило", campaign_entries: "Хроника", quests: "Задание", npcs: "NPC", gm_secrets: "Секрет", comics: "Комикс", comic_panels: "Кадр комикса", profiles: "Доступ",
};
