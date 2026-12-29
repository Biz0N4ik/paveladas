import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../lib/db";
import { GM, MIRA, OKTAV, STRANGER, testDb } from "./helpers";
import { newKey } from "../lib/keys";

let db: Db;
let SCREEN: string;
let id: Record<string, string>;
const as = (user: string, sql: string, params: unknown[] = []) => db.asUser(user, (t) => t.q(sql, params));
const seen = (user: string, media: string) => as(user, "select id from portal.media where id = $1", [media]).then((r) => r.length);
const view = async (user: string) => (await as(user, "select portal.screen_view() as v"))[0].v;
const cells = (battle: string) => as(GM, "select cell_x, cell_y from portal.battle_tokens where battle_id = $1 order by cell_y, cell_x", [battle]).then((r) => r.map((x) => [x.cell_x, x.cell_y]));
const battle = async (cols: number, rows: number) => (await as(GM, "insert into portal.battles (title, cols, rows) values ('Тест', $1, $2) returning id", [cols, rows]))[0].id as string;
const add = (b: string, who: string | null, npc: string | null = null, label = "") => as(GM, "select portal.battle_add_token($1, 'foe', $2, $3, $4) as id", [b, who, npc, label]).then((r) => r[0].id as string);

before(async () => {
  db = await testDb();
  id = Object.fromEntries((await db.asOwner((t) => t.q("select slug, id from portal.characters"))).map((r) => [r.slug, r.id]));
  const [p] = await as(GM, "insert into portal.profiles (display_name, role) values ('Экран', 'screen') returning user_id");
  SCREEN = p.user_id;
  await as(GM, "insert into portal.links (user_id, key) values ($1, $2)", [SCREEN, newKey()]);
});
after(() => db.close());

describe("бой", () => {
  test("поле и фишки видит только Мастер, экран только тогда, когда поле показано", async () => {
    const b = await battle(4, 3);
    for (const u of [MIRA, OKTAV, STRANGER, SCREEN]) {
      assert.equal((await as(u, "select * from portal.battles")).length, 0);
      assert.equal((await as(u, "select * from portal.battle_tokens")).length, 0);
    }
    await add(b, id.mira);
    assert.equal((await as(GM, "select * from portal.battle_tokens")).length, 1);
    assert.equal((await view(SCREEN)).kind, "blank");
    await as(GM, "update portal.screen set kind = 'combat', ref = $1", [b]);
    assert.equal((await view(SCREEN)).kind, "combat");
    assert.equal((await view(MIRA)), null);
    await as(GM, "update portal.screen set kind = 'blank', ref = null");
  });

  test("игрок и экран не ставят, не двигают и не назначают цели", async () => {
    const b = await battle(3, 3);
    const t = await add(b, id.mira);
    for (const u of [MIRA, SCREEN]) {
      await assert.rejects(as(u, "select portal.battle_add_token($1, 'foe', null, null, 'x')", [b]), /только Мастер/);
      await assert.rejects(as(u, "select portal.battle_move($1, 2, 2)", [t]), /только Мастер/);
      await assert.rejects(as(u, "select portal.battle_set_target($1, null)", [t]), /только Мастер/);
      await assert.rejects(as(u, "insert into portal.battle_tokens (battle_id, cell_x, cell_y) values ($1, 2, 2)", [b]), /row-level security/);
      assert.equal((await as(u, "update portal.battle_tokens set cell_x = 2 returning id")).length, 0);
    }
    assert.deepEqual(await cells(b), [[0, 0]]);
  });

  test("фишки ставятся в первую свободную клетку, полное поле отказывает", async () => {
    const b = await battle(2, 2);
    for (let i = 0; i < 4; i++) await add(b, null, null, `Гоблин ${i + 1}`);
    assert.deepEqual(await cells(b), [[0, 0], [1, 0], [0, 1], [1, 1]]);
    await assert.rejects(add(b, null, null, "Лишний"), /свободных клеток/);
  });

  test("перемещение: не за край, не на занятую клетку, на свободную — можно", async () => {
    const b = await battle(3, 2);
    const a = await add(b, id.mira), c = await add(b, null, null, "Волк");
    const move = (t: string, x: number, y: number) => as(GM, "select portal.battle_move($1, $2, $3)", [t, x, y]);
    await assert.rejects(move(a, 3, 0), /за краем/);
    await assert.rejects(move(a, -1, 0), /за краем/);
    await move(a, 1, 1);
    await assert.rejects(move(c, 1, 1), /занята/);
    await move(a, 2, 1);
    assert.deepEqual(await cells(b), [[1, 0], [2, 1]]);
  });

  test("цель только на этом же поле и не сама себя; null снимает цель", async () => {
    const b1 = await battle(3, 3), b2 = await battle(3, 3);
    const a = await add(b1, id.mira), g = await add(b1, null, null, "Гоблин");
    const other = await add(b2, null, null, "Чужой");
    await assert.rejects(as(GM, "select portal.battle_set_target($1, $2)", [a, other]), /этом же поле/);
    await assert.rejects(as(GM, "select portal.battle_set_target($1, $2)", [a, a]), /сама себя/);
    await as(GM, "select portal.battle_set_target($1, $2)", [a, g]);
    assert.equal((await as(GM, "select target_id from portal.battle_tokens where id = $1", [a]))[0].target_id, g);
    await as(GM, "select portal.battle_set_target($1, null)", [a]);
    assert.equal((await as(GM, "select target_id from portal.battle_tokens where id = $1", [a]))[0].target_id, null);
  });

  test("экран получает поле, свои фишки и картинки только пока поле показано; в ответе нет лишнего", async () => {
    const [map] = await as(GM, "insert into portal.media (title, mime, bytes) values ('карта', 'image/png', $1) returning id", [Buffer.from([1])]);
    const [tok] = await as(GM, "insert into portal.media (title, mime, bytes) values ('волк', 'image/png', $1) returning id", [Buffer.from([2])]);
    const b = await battle(4, 4), other = await battle(4, 4);
    await as(GM, "update portal.battles set media_id = $1 where id = $2", [map.id, b]);
    const wolf = await add(b, null, null, "Волк");
    await as(GM, "update portal.battle_tokens set media_id = $1 where id = $2", [tok.id, wolf]);
    await add(b, id.mira);
    await add(other, null, null, "Не на экране");
    assert.equal(await seen(SCREEN, map.id), 0);
    await as(GM, "update portal.screen set kind = 'combat', ref = $1", [b]);
    const v = await view(SCREEN);
    assert.equal(v.kind, "combat");
    assert.deepEqual([v.cols, v.rows, v.map === map.id], [4, 4, true]);
    assert.equal(v.tokens.length, 2);
    assert.ok(!v.tokens.some((t: any) => t.name === "Не на экране"));
    const allowed = ["id", "name", "side", "x", "y", "media", "target", "hp_current", "hp_max"];
    for (const t of v.tokens) assert.deepEqual(Object.keys(t).filter((k) => !allowed.includes(k)), []);
    const hero = v.tokens.find((t: any) => t.name !== "Волк");
    assert.ok(hero.hp_max > 0, "у героя есть хиты для шкалы");
    assert.deepEqual([await seen(SCREEN, map.id), await seen(SCREEN, tok.id), await seen(MIRA, map.id)], [1, 1, 0]);
    await as(GM, "update portal.screen set kind = 'blank', ref = null");
    assert.equal(await seen(SCREEN, map.id), 0);
  });

  test("удалённое поле гасит экран, если оно было на экране", async () => {
    const b = await battle(3, 3);
    await as(GM, "update portal.screen set kind = 'combat', ref = $1", [b]);
    await as(GM, "update portal.screen set kind = 'blank', ref = null where kind = 'combat' and ref = $1", [b]);
    await as(GM, "delete from portal.battles where id = $1", [b]);
    assert.equal((await view(SCREEN)).kind, "blank");
  });
});

describe("центр экрана боя", () => {
  test("центр на выбранной фишке, сброс возвращает середину героев, чужое и другое поле отклоняются", async () => {
    const b = await battle(6, 4);
    const hero = await add(b, id.mira);
    const foe = await add(b, null, null, "Волк");
    await as(GM, "update portal.screen set kind = 'combat', ref = $1", [b]);
    assert.equal((await view(SCREEN)).focus_x, null);

    await as(GM, "select portal.battle_set_focus($1, $2)", [b, foe]);
    const cell = (await as(GM, "select cell_x, cell_y from portal.battle_tokens where id = $1", [foe]))[0];
    const v = await view(SCREEN);
    assert.equal(v.focus_x, cell.cell_x);
    assert.equal(v.focus_y, cell.cell_y);

    await assert.rejects(as(MIRA, "select portal.battle_set_focus($1, $2)", [b, hero]), /только Мастер/);
    const other = await battle(3, 3);
    const alien = await add(other, null, null, "Чужой");
    await assert.rejects(as(GM, "select portal.battle_set_focus($1, $2)", [b, alien]), /Фишки нет на этом поле/);

    await as(GM, "select portal.battle_set_focus($1, null)", [b]);
    assert.equal((await view(SCREEN)).focus_x, null);
    await as(GM, "update portal.screen set kind = 'blank', ref = null");
  });
});

describe("кадр экрана боя", () => {
  test("назначение цели переводит экран на атакующего и снимает «вся карта»", async () => {
    const b = await battle(8, 8);
    const a = await add(b, id.mira), g = await add(b, null, null, "Гоблин");
    await as(GM, "update portal.screen set kind = 'combat', ref = $1", [b]);
    await as(GM, "select portal.battle_set_show_all($1, true)", [b]);
    assert.equal((await view(SCREEN)).show_all, true);
    await as(GM, "select portal.battle_set_target($1, $2)", [a, g]);
    const v = await view(SCREEN);
    assert.equal(v.show_all, false);
    assert.equal(v.focus_token, a);
    const pair = v.tokens.filter((t: any) => t.id === a || t.id === g).map((t: any) => t.id).sort();
    assert.deepEqual(pair, [a, g].sort());
    await as(GM, "update portal.screen set kind = 'blank', ref = null");
  });

  test("«вся карта» включает и выключает только Мастер; центр на фишке снимает её", async () => {
    const b = await battle(4, 4);
    const t = await add(b, id.mira);
    for (const u of [MIRA, SCREEN]) {
      await assert.rejects(as(u, "select portal.battle_set_show_all($1, true)", [b]), /только Мастер/);
    }
    await as(GM, "select portal.battle_set_show_all($1, true)", [b]);
    assert.equal((await as(GM, "select show_all from portal.battles where id = $1", [b]))[0].show_all, true);
    await as(GM, "select portal.battle_set_focus($1, $2)", [b, t]);
    assert.equal((await as(GM, "select show_all from portal.battles where id = $1", [b]))[0].show_all, false);
  });
});

