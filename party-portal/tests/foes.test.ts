import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../lib/db";
import { GM, MIRA, OKTAV, STRANGER, testDb } from "./helpers";
import { parseAttacks } from "../lib/foes";

let db: Db;
const as = (user: string, sql: string, params: unknown[] = []) => db.asUser(user, (t) => t.q(sql, params));
const hp = async (id: string) => (await as(GM, "select hp_current, hp_max from portal.foes where id = $1", [id]))[0];

before(async () => { db = await testDb(); });
after(() => db.close());

describe("противники", () => {
  test("карточки видит и меняет только Мастер", async () => {
    const [foe] = await as(GM, "insert into portal.foes (name, hp_max, hp_current, ac, attacks) values ('Волк', 11, 11, 13, 'Укус | +4 | 2к4+2 колющий') returning id");
    for (const u of [MIRA, OKTAV, STRANGER]) {
      assert.equal((await as(u, "select * from portal.foes")).length, 0);
      assert.equal((await as(u, "update portal.foes set name = 'Чужой' where id = $1 returning id", [foe.id])).length, 0);
      await assert.rejects(as(u, "insert into portal.foes (name, hp_max, hp_current) values ('Тайный', 5, 5)"));
    }
    assert.equal((await as(GM, "select name from portal.foes")).length, 1);
  });

  test("хиты не выходят за пределы от 0 до максимума", async () => {
    const [foe] = await as(GM, "insert into portal.foes (name, hp_max, hp_current) values ('Скелет', 13, 13) returning id");
    const change = (d: number) => as(GM, "update portal.foes set hp_current = greatest(0, least(hp_max, hp_current + $2)) where id = $1", [foe.id, d]);
    await change(-5);
    assert.equal((await hp(foe.id)).hp_current, 8);
    await change(-50);
    assert.equal((await hp(foe.id)).hp_current, 0);
    await change(100);
    assert.equal((await hp(foe.id)).hp_current, 13);
    await assert.rejects(as(GM, "update portal.foes set hp_current = -1 where id = $1", [foe.id]));
    await assert.rejects(as(GM, "update portal.foes set hp_current = hp_max + 1 where id = $1", [foe.id]));
  });

  test("разбор атак: по строке на атаку, пустые строки пропускаются", () => {
    assert.deepEqual(parseAttacks("Укус | +4 | 2к4+2 колющий\n\n Коготь |  | 1к6 \nОбычная строка"), [
      { name: "Укус", bonus: "+4", damage: "2к4+2 колющий" },
      { name: "Коготь", bonus: "", damage: "1к6" },
      { name: "Обычная строка", bonus: "", damage: "" },
    ]);
    assert.deepEqual(parseAttacks(""), []);
  });
});
