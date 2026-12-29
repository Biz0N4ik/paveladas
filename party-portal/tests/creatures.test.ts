import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { cardsForTokens, foeCreature, npcCreature, NPC_BY_ID, NPC_SELECT } from "../lib/creatures";
import { ABILITY_KEYS, FOE_PRESETS, presetRow, type Foe } from "../lib/foes";

describe("готовые противники с полной карточкой", () => {
  test("у каждого пресета есть все шесть характеристик", () => {
    for (const p of FOE_PRESETS) for (const k of ABILITY_KEYS) assert.ok(Number.isInteger(p.abilities[k]) && p.abilities[k] >= 1, `${p.name} ${k}`);
  });

  test("строка для базы переносит характеристики и чувства", () => {
    const wolf = FOE_PRESETS.find((p) => p.name === "Волк")!;
    const row = presetRow(wolf);
    assert.equal(row.dex, 15);
    assert.equal(row.senses, "пассивное Восприятие 13");
    assert.equal(row.skills, "Восприятие +3\nСкрытность +4");
    assert.equal(row.hp_current, row.hp_max);
  });
});

describe("карточка существа", () => {
  const foe: Foe = {
    id: "f1", name: "Волк", ac: 13, hp_max: 11, hp_current: 7, initiative: 2, speed: "40 фт.", attacks: "Укус | +4 | 2к4+2 колющий",
    notes: "Сбивает с ног", media_id: null, on_table: true, str: 12, dex: 15, con: null, int: 3, wis: 12, cha: 6,
    saves: "", skills: "Скрытность +4", senses: "пассивное Восприятие 13", languages: "—", spells: "", roleplay: "Голодный",
  };

  test("противник: хиты, инициатива и характеристики из карточки", () => {
    const c = foeCreature(foe);
    assert.equal(c.kind, "Противник");
    assert.deepEqual(c.hp, { cur: 7, max: 11 });
    assert.equal(c.traits, "Сбивает с ног");
    assert.equal(c.abilities.dex, 15);
    assert.equal(c.abilities.con, null);
    assert.equal(c.edit, "/gm/creatures");
  });

  test("NPC: без хитов, описание из карточки и подпись из роли и места", () => {
    const c = npcCreature({
      id: "n1", name: "Староста", role: "староста", place: "Сосновый Брод", body: "Знает про обоз", media_id: null, on_table: true,
      ac: 10, initiative: 0, speed: "30 фт.", str: 10, dex: 10, con: 12, int: 14, wis: 13, cha: 11,
      saves: "", skills: "", senses: "", languages: "Общий", attacks: "", traits: "", spells: "", roleplay: "Осторожный, говорит медленно",
    });
    assert.equal(c.kind, "староста, Сосновый Брод");
    assert.equal(c.hp, null);
    assert.equal(c.about, "Знает про обоз");
    assert.equal(c.roleplay, "Осторожный, говорит медленно");
    assert.equal(c.edit, "/gm/creatures");
  });

  test("запрос NPC вытаскивает характеристики карточки только через левое соединение", () => {
    assert.match(NPC_SELECT, /left join portal\.npc_stats s on s\.npc_id = n\.id/);
    for (const k of ["ac", "initiative", "speed", "attacks", "traits", "roleplay"]) assert.match(NPC_SELECT, new RegExp(`s\\.${k}\\b`));
  });

  test("полная карточка NPC берётся по id с теми же характеристиками", () => {
    assert.match(NPC_BY_ID, /where n\.id = \$1$/);
    assert.match(NPC_BY_ID, /left join portal\.npc_stats s on s\.npc_id = n\.id/);
    assert.match(NPC_BY_ID, /s\.attacks\b/);
  });
});

describe("карточки на поле боя", () => {
  const wolf: Foe = { id: "f1", name: "Волк", ac: 13, hp_max: 11, hp_current: 7, initiative: 2, speed: "40 фт.", attacks: "", notes: "", media_id: null, on_table: false, str: 12, dex: 15, con: null, int: 3, wis: 12, cha: 6, saves: "", skills: "", senses: "", languages: "", spells: "", roleplay: "" };
  const elder = { id: "n1", name: "Староста", role: "староста", place: null, body: "", media_id: null, on_table: true, ac: 11, initiative: 1, speed: "30 фт.", str: 10, dex: 12, con: 11, int: 13, wis: 14, cha: 12, saves: "", skills: "", senses: "", languages: "", attacks: "", traits: "", spells: "", roleplay: "" } as any;

  test("фишка противника из списка получает его карточку с хитами", () => {
    const cards = cardsForTokens([{ id: "t1", foe_id: "f1", npc_id: null }], [wolf], []);
    assert.equal(cards.t1.kind, "Противник");
    assert.deepEqual(cards.t1.hp, { cur: 7, max: 11 });
  });

  test("фишка NPC получает его карточку без хитов", () => {
    const cards = cardsForTokens([{ id: "t2", foe_id: null, npc_id: "n1" }], [], [elder]);
    assert.equal(cards.t2.kind, "староста");
    assert.equal(cards.t2.hp, null);
  });

  test("героя и безымянного противника карточки не получают", () => {
    const cards = cardsForTokens([{ id: "t3", foe_id: null, npc_id: null }], [wolf], [elder]);
    assert.deepEqual(cards, {});
  });

  test("карточка удалённого противника не подставляется", () => {
    const cards = cardsForTokens([{ id: "t4", foe_id: "gone", npc_id: null }], [wolf], []);
    assert.equal(cards.t4, undefined);
  });
});

