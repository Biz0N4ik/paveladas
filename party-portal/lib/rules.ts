// Справочник D&D 5e (2014). Только то, что однозначно следует из правил.
// Личный выбор игрока (стиль боя, компетентность, заклинания) здесь не угадывается.

export const ABILITIES = {
  str: ["Сила", "Сил", "Strength"],
  dex: ["Ловкость", "Лов", "Dexterity"],
  con: ["Телосложение", "Тел", "Constitution"],
  int: ["Интеллект", "Инт", "Intelligence"],
  wis: ["Мудрость", "Мдр", "Wisdom"],
  cha: ["Харизма", "Хар", "Charisma"],
} as const;
export type Ability = keyof typeof ABILITIES;
export const ABILITY_KEYS = Object.keys(ABILITIES) as Ability[];

export const SKILLS = {
  acrobatics: ["Акробатика", "dex", "Acrobatics"],
  animal: ["Уход за животными", "wis", "Animal Handling"],
  arcana: ["Магия", "int", "Arcana"],
  athletics: ["Атлетика", "str", "Athletics"],
  deception: ["Обман", "cha", "Deception"],
  history: ["История", "int", "History"],
  insight: ["Проницательность", "wis", "Insight"],
  intimidation: ["Запугивание", "cha", "Intimidation"],
  investigation: ["Анализ", "int", "Investigation"],
  medicine: ["Медицина", "wis", "Medicine"],
  nature: ["Природа", "int", "Nature"],
  perception: ["Внимательность", "wis", "Perception"],
  performance: ["Выступление", "cha", "Performance"],
  persuasion: ["Убеждение", "cha", "Persuasion"],
  religion: ["Религия", "int", "Religion"],
  sleight: ["Ловкость рук", "dex", "Sleight of Hand"],
  stealth: ["Скрытность", "dex", "Stealth"],
  survival: ["Выживание", "wis", "Survival"],
} as const satisfies Record<string, readonly [string, Ability, string]>;
export type Skill = keyof typeof SKILLS;
export const SKILL_KEYS = Object.keys(SKILLS) as Skill[];
export type Training = "prof" | "expert";

export const CONDITIONS: Record<string, string> = {
  blinded: "Ослеплён", charmed: "Очарован", deafened: "Оглохший", frightened: "Испуган",
  grappled: "Схвачен", incapacitated: "Недееспособен", invisible: "Невидим", paralyzed: "Парализован",
  petrified: "Окаменел", poisoned: "Отравлен", prone: "Сбит с ног", restrained: "Опутан",
  stunned: "Ошеломлён", unconscious: "Без сознания", exhaustion: "Истощение",
};

export const RECHARGE: Record<string, string> = {
  short: "после короткого отдыха", long: "после продолжительного отдыха", manual: "восстанавливает Мастер",
};

export const mod = (score: number) => Math.floor((score - 10) / 2);
export const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);
export const profBonus = (level: number) => 2 + Math.floor((level - 1) / 4);

type Feature = { name: string; body: string };
type Pool = { name: string; max: number; recharge: "short" | "long" | "manual" };
type Step = {
  features?: Feature[];
  /** Что игрок и Мастер должны выбрать сами. */
  choices?: string[];
  pools?: Pool[];
  /** Ячейки по кругам: [1-й, 2-й, 3-й]. */
  slots?: number[];
};
type ClassRules = { name: string; hitDie: number; saves: Ability[]; levels: Record<number, Step> };

const f = (name: string, body: string): Feature => ({ name, body });
const ASI = "Увеличение характеристик: +2 к одной или +1 к двум (либо черта, если Мастер разрешает)";

export const CLASSES: Record<string, ClassRules> = {
  barbarian: {
    name: "Варвар", hitDie: 12, saves: ["str", "con"],
    levels: {
      1: {
        features: [
          f("Ярость (Rage)", "Бонусное действие, длится до 1 минуты. Преимущество на проверки и спасброски Силы, +2 к урону рукопашными атаками от Силы, сопротивление дробящему, колющему и рубящему урону. Не работает в тяжёлом доспехе."),
          f("Защита без доспехов (Unarmored Defense)", "Без доспеха КД = 10 + Ловкость + Телосложение. Щит можно использовать."),
        ],
        pools: [{ name: "Ярость", max: 2, recharge: "long" }],
      },
      2: { features: [
        f("Безрассудная атака (Reckless Attack)", "Первой атакой в свой ход можно взять преимущество на рукопашные атаки от Силы. До следующего хода по вам тоже бьют с преимуществом."),
        f("Чувство опасности (Danger Sense)", "Преимущество на спасброски Ловкости от видимых эффектов, если вы не ослеплены, не оглохли и дееспособны."),
      ] },
      3: { features: [f("Путь дикости (Primal Path)", "Подкласс варвара.")], choices: ["Путь дикости (подкласс) и его умения 3-го уровня"], pools: [{ name: "Ярость", max: 3, recharge: "long" }] },
      4: { choices: [ASI] },
      5: { features: [
        f("Дополнительная атака (Extra Attack)", "Две атаки вместо одной в действии «Атака»."),
        f("Быстрое передвижение (Fast Movement)", "Скорость +10 футов без тяжёлого доспеха."),
      ] },
    },
  },
  ranger: {
    name: "Следопыт", hitDie: 10, saves: ["str", "dex"],
    levels: {
      1: { features: [
        f("Избранный враг (Favored Enemy)", "Преимущество на проверки Выживания, чтобы выследить избранных врагов, и на проверки Интеллекта, чтобы вспомнить о них сведения."),
        f("Исследователь природы (Natural Explorer)", "Преимущества в путешествиях и поиске по избранной местности; удвоенный бонус мастерства на связанные с ней проверки Интеллекта и Мудрости."),
      ], choices: ["Избранный враг", "Избранная местность"] },
      2: { features: [
        f("Боевой стиль (Fighting Style)", "Выбранный стиль ведения боя."),
        f("Использование заклинаний (Spellcasting)", "Базовая характеристика: Мудрость."),
      ], choices: ["Боевой стиль", "2 известных заклинания 1-го круга"], slots: [2] },
      3: { features: [
        f("Архетип следопыта (Ranger Archetype)", "Подкласс следопыта."),
        f("Первозданная осведомлённость (Primeval Awareness)", "Действием и ячейкой заклинания можно узнать о присутствии определённых существ поблизости."),
      ], choices: ["Архетип (подкласс) и его умения 3-го уровня", "Ещё 1 известное заклинание"], slots: [3] },
      4: { choices: [ASI], slots: [3] },
      5: { features: [f("Дополнительная атака (Extra Attack)", "Две атаки вместо одной в действии «Атака».")], choices: ["Ещё 1 известное заклинание"], slots: [4, 2] },
    },
  },
  monk: {
    name: "Монах", hitDie: 8, saves: ["str", "dex"],
    levels: {
      1: { features: [
        f("Защита без доспехов (Unarmored Defense)", "Без доспеха и щита КД = 10 + Ловкость + Мудрость."),
        f("Боевые искусства (Martial Arts)", "Без доспеха и щита: безоружные удары и монашеское оружие используют Ловкость и к4 урона; после действия «Атака» можно ударить без оружия бонусным действием."),
      ] },
      2: { features: [
        f("Ки (Ki)", "Очки ки тратятся на Шквал ударов, Терпеливую оборону и Поступь ветра."),
        f("Движение без доспехов (Unarmored Movement)", "Скорость +10 футов без доспеха и щита."),
      ], pools: [{ name: "Очки ки", max: 2, recharge: "short" }] },
      3: { features: [
        f("Монастырская традиция (Monastic Tradition)", "Подкласс монаха."),
        f("Отражение снарядов (Deflect Missiles)", "Реакцией уменьшить урон дальнобойной атаки оружием на 1к10 + Ловкость + уровень монаха."),
      ], choices: ["Монастырская традиция (подкласс) и её умения 3-го уровня"], pools: [{ name: "Очки ки", max: 3, recharge: "short" }] },
      4: { features: [f("Медленное падение (Slow Fall)", "Реакцией уменьшить урон от падения на 5 × уровень монаха.")], choices: [ASI], pools: [{ name: "Очки ки", max: 4, recharge: "short" }] },
      5: { features: [
        f("Дополнительная атака (Extra Attack)", "Две атаки вместо одной в действии «Атака». Кость боевых искусств становится к6."),
        f("Ошеломляющий удар (Stunning Strike)", "При попадании оружием в рукопашной за 1 ки цель проходит спасбросок Телосложения или ошеломлена до конца вашего следующего хода."),
      ], pools: [{ name: "Очки ки", max: 5, recharge: "short" }] },
    },
  },
  rogue: {
    name: "Плут", hitDie: 8, saves: ["dex", "int"],
    levels: {
      1: { features: [
        f("Компетентность (Expertise)", "Удвоенный бонус мастерства для двух выбранных навыков (или одного навыка и воровских инструментов)."),
        f("Скрытая атака (Sneak Attack)", "Раз в ход +1к6 урона фехтовальным или дальнобойным оружием при преимуществе либо если рядом с целью её враг."),
        f("Воровской жаргон (Thieves' Cant)", "Тайный язык и знаки плутов."),
      ], choices: ["Два навыка для Компетентности"] },
      2: { features: [f("Хитрое действие (Cunning Action)", "Рывок, Отход или Засада бонусным действием.")] },
      3: { features: [f("Архетип плута (Roguish Archetype)", "Подкласс плута. Скрытая атака увеличивается до 2к6.")], choices: ["Архетип (подкласс) и его умения 3-го уровня"] },
      4: { choices: [ASI] },
      5: { features: [f("Невероятное уклонение (Uncanny Dodge)", "Реакцией уменьшить вдвое урон от атаки видимого врага. Скрытая атака увеличивается до 3к6.")] },
    },
  },
  artificer: {
    name: "Изобретатель", hitDie: 8, saves: ["con", "int"],
    levels: {
      1: { features: [
        f("Магическое мастерство (Magical Tinkering)", "Наделить крошечный немагический предмет простым свойством: свет, запись, запах или звук, неподвижное изображение."),
        f("Использование заклинаний (Spellcasting)", "Базовая характеристика: Интеллект. Заклинания творятся через инструменты."),
      ], choices: ["2 заговора и подготовленные заклинания"], slots: [2] },
      2: { features: [f("Инфузирование предмета (Infuse Item)", "Известны 4 инфузии, одновременно действуют не более 2.")], choices: ["4 известные инфузии"], slots: [2] },
      3: { features: [
        f("Специализация изобретателя (Artificer Specialist)", "Подкласс изобретателя."),
        f("Нужный инструмент (The Right Tool for the Job)", "За 1 час работы создать нужный набор ремесленных инструментов."),
      ], choices: ["Специализация (подкласс) и её умения 3-го уровня"], slots: [3] },
      4: { choices: [ASI], slots: [3] },
      5: { choices: ["Умение специализации 5-го уровня"], slots: [4, 2] },
    },
  },
  cleric: {
    name: "Жрец", hitDie: 8, saves: ["wis", "cha"],
    levels: {
      1: { features: [f("Использование заклинаний (Spellcasting)", "Базовая характеристика: Мудрость.")], choices: ["3 заговора и подготовленные заклинания"], slots: [2] },
      2: { features: [f("Божественный канал (Channel Divinity)", "Изгнание нежити или вариант домена.")], choices: ["Умение домена 2-го уровня"], pools: [{ name: "Божественный канал", max: 1, recharge: "short" }], slots: [3] },
      3: { slots: [4, 2] },
      4: { choices: [ASI, "Ещё 1 заговор"], slots: [4, 3] },
      5: { features: [f("Уничтожение нежити (Destroy Undead)", "Изгнанная нежить с опасностью 1/2 и ниже уничтожается.")], slots: [4, 3, 2] },
    },
  },
};

/** Домен Мира (Tasha's Cauldron of Everything). */
const PEACE: Record<number, Step> = {
  1: {
    features: [
      f("Орудие мира (Implement of Peace)", "Владение одним навыком: Проницательность, Выступление или Убеждение."),
      f("Ободряющая связь (Emboldening Bond)", "Действием связать существ числом до бонуса мастерства в пределах 30 футов на 10 минут. В пределах 30 футов друг от друга каждое раз в ход может добавить к4 к атаке, проверке или спасброску."),
    ],
    choices: ["Навык от «Орудия мира»"],
    pools: [{ name: "Ободряющая связь", max: 2, recharge: "long" }],
  },
  2: { features: [f("Бальзам мира (Balm of Peace)", "Божественный канал: пройти рядом с союзниками без провоцированных атак и восстановить каждому 2к6 + Мудрость хитов.")] },
  5: { pools: [{ name: "Ободряющая связь", max: 3, recharge: "long" }] },
};

export function step(classKey: string | null, subclass: string | null, level: number): Required<Step> | null {
  const base = classKey ? CLASSES[classKey]?.levels[level] : undefined;
  if (!base) return null;
  const peace = classKey === "cleric" && /мира/i.test(subclass ?? "") ? PEACE[level] : undefined;
  return {
    features: [...(base.features ?? []), ...(peace?.features ?? [])],
    choices: [...(base.choices ?? []).filter((c) => !(peace?.features && c.startsWith("Умение домена"))), ...(peace?.choices ?? [])],
    pools: [...(base.pools ?? []), ...(peace?.pools ?? [])],
    slots: base.slots ?? [],
  };
}

export const slotName = (level: number) => `Ячейки ${level}-го круга`;

export type LevelUp = {
  from: number;
  to: number;
  /** null: не хватает Телосложения или кости хитов, прирост вводит Мастер. */
  hpGain: number | null;
  hpHow: string;
  prof: number;
  features: Feature[];
  pools: (Pool & { slotLevel: number | null })[];
  choices: string[];
  known: boolean;
};

export function proposeLevelUp(c: {
  level: number; class_key: string | null; subclass: string | null; species: string | null; con: number | null; hit_die: number | null;
}): LevelUp {
  const to = c.level + 1;
  const s = step(c.class_key, c.subclass, to);
  const tough = /холмов\S* дварф|дварф\S*.*холм/i.test(c.species ?? "") ? 1 : 0; // «Дварфская выдержка»
  const con = c.con === null ? null : mod(c.con);
  const avg = c.hit_die ? c.hit_die / 2 + 1 : null;
  const hpGain = con === null || avg === null ? null : Math.max(1, avg + con) + tough;
  return {
    from: c.level, to, hpGain,
    hpHow: hpGain === null
      ? "Не указаны Телосложение или кость хитов: впишите прирост сами"
      : `Среднее к${c.hit_die} (${avg}) ${signed(con!)} Тел${tough ? " +1 холмовой дварф" : ""}`,
    prof: profBonus(to),
    features: s?.features ?? [],
    pools: [
      ...(s?.pools ?? []).map((p) => ({ ...p, slotLevel: null })),
      ...(s?.slots ?? []).map((max, i) => ({ name: slotName(i + 1), max, recharge: "long" as const, slotLevel: i + 1 })),
    ],
    choices: s?.choices ?? [],
    known: s !== null,
  };
}
