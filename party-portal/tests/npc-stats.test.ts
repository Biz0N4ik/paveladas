import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../lib/db";
import { abilityMod, FOE_PRESETS, parseBonuses, presetByName } from "../lib/foes";
import { GM, MIRA, OKTAV, STRANGER, testDb } from "./helpers";

let db: Db;
const as = (user: string, sql: string, params: unknown[] = []) => db.asUser(user, (t) => t.q(sql, params));

before(async () => { db = await testDb(); });
after(() => db.close());

describe("строки навыков и спасбросков", () => {
  test("разбирает «Название +N» и отмечает непонятные строки", () => {
    const r = parseBonuses("Ловкость +5\nСкрытность −1\n\nВосприятие +3\nчушь без числа");
    assert.deepEqual(r.items, [{ name: "Ловкость", bonus: 5 }, { name: "Скрытность", bonus: -1 }, { name: "Восприятие", bonus: 3 }]);
    assert.deepEqual(r.bad, ["чушь без числа"]);
  });

  test("модификатор характеристики по правилам 5e", () => {
    assert.equal(abilityMod(10), 0);
    assert.equal(abilityMod(15), 2);
    assert.equal(abilityMod(9), -1);
    assert.equal(abilityMod(1), -5);
  });
});

describe("готовые противники", () => {
  test("КД и хиты из справочника кампании", () => {
    assert.deepEqual(FOE_PRESETS.map((p) => [p.name, p.ac, p.hp]), [["Бандит 1", 12, 11], ["Бандит 2", 12, 11], ["Скелет", 13, 13], ["Волк", 13, 11]]);
    assert.equal(presetByName("Волк")?.hp, 11);
    assert.equal(presetByName("Дракон"), null);
  });
});

describe("характеристики NPC", () => {
  let npc: string;
  before(async () => {
    [{ id: npc }] = await as(GM, "insert into portal.npcs (name) values ('Староста') returning id");
  });

  test("видит и меняет только Мастер", async () => {
    await as(GM, "insert into portal.npc_stats (npc_id, dex, skills) values ($1, 14, 'Скрытность +6')", [npc]);
    assert.equal((await as(GM, "select dex from portal.npc_stats where npc_id = $1", [npc]))[0].dex, 14);
    for (const u of [MIRA, OKTAV, STRANGER]) {
      assert.equal((await as(u, "select * from portal.npc_stats")).length, 0);
      assert.equal((await as(u, "update portal.npc_stats set dex = 1 where npc_id = $1 returning npc_id", [npc])).length, 0);
      await assert.rejects(as(u, "insert into portal.npc_stats (npc_id, dex) values ($1, 9)", [npc]));
    }
    assert.equal((await as(GM, "select dex from portal.npc_stats where npc_id = $1", [npc]))[0].dex, 14);
  });

  test("характеристики уходят вместе с NPC", async () => {
    await as(GM, "delete from portal.npcs where id = $1", [npc]);
    assert.equal((await as(GM, "select 1 from portal.npc_stats where npc_id = $1", [npc])).length, 0);
  });

  test("значения вне 1…30 не сохраняются", async () => {
    const [{ id }] = await as(GM, "insert into portal.npcs (name) values ('Стражник') returning id");
    await assert.rejects(as(GM, "insert into portal.npc_stats (npc_id, str) values ($1, 31)", [id]));
  });
});

describe("поля карточки существа", () => {
  test("боевые поля и характер NPC видит только Мастер", async () => {
    const [{ id }] = await as(GM, "insert into portal.npcs (name) values ('Трактирщик') returning id");
    await as(GM, "insert into portal.npc_stats (npc_id, ac, speed, attacks, roleplay) values ($1, 12, '30 фт.', 'Дубинка | +2 | 1к4', 'Болтлив')", [id]);
    assert.equal((await as(GM, "select roleplay from portal.npc_stats where npc_id = $1", [id]))[0].roleplay, "Болтлив");
    for (const u of [MIRA, OKTAV, STRANGER]) assert.equal((await as(u, "select * from portal.npc_stats where npc_id = $1", [id])).length, 0);
  });

  test("у противника новые поля сохраняются как текст, а не как jsonb", async () => {
    const [{ id }] = await as(GM, "insert into portal.foes (name, hp_max, hp_current, saves, skills, roleplay) values ('Скелет', 13, 13, 'Ловкость +4', 'Скрытность +6', 'Молчит') returning id");
    const [row] = await as(GM, "select saves, skills, roleplay from portal.foes where id = $1", [id]);
    assert.equal(row.saves, "Ловкость +4");
    assert.equal(row.skills, "Скрытность +6");
  });
});

describe("стол Мастера", () => {
  test("новые противники и NPC лежат в библиотеке, а не на столе", async () => {
    const [foe] = await as(GM, "insert into portal.foes (name, hp_max, hp_current) values ('Гоблин', 7, 7) returning id, on_table");
    const [npc] = await as(GM, "insert into portal.npcs (name) values ('Кузнец') returning id, on_table");
    assert.equal(foe.on_table, false);
    assert.equal(npc.on_table, false);
  });

  test("ставить на стол и убирать может только Мастер; карточка остаётся", async () => {
    const [foe] = await as(GM, "select id from portal.foes where name = 'Гоблин'");
    for (const u of [MIRA, OKTAV, STRANGER]) assert.equal((await as(u, "update portal.foes set on_table = true where id = $1 returning id", [foe.id])).length, 0);
    const [on] = await as(GM, "update portal.foes set on_table = true where id = $1 returning on_table", [foe.id]);
    assert.equal(on.on_table, true);
    const [off] = await as(GM, "update portal.foes set on_table = false where id = $1 returning id, name", [foe.id]);
    assert.equal(off.name, "Гоблин");
  });
});
