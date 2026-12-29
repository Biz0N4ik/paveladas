import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../lib/db";
import { GM, MIRA, OKTAV, STRANGER, testDb } from "./helpers";

let db: Db;
let SCREEN: string;
let id: Record<string, string>;
const as = (user: string, sql: string, params: unknown[] = []) => db.asUser(user, (t) => t.q(sql, params));
const show = (kind: string, ref: string | null) => as(GM, "update portal.screen set kind = $1, ref = $2 where id", [kind, ref]);
const view = async (user: string) => (await as(user, "select portal.screen_view() as v"))[0].v;
const seen = (user: string, media: string) => as(user, "select id from portal.media where id = $1", [media]).then((r) => r.length);
/** Что экран может получить о герое: только эти поля. */
const HERO_KEYS = ["campaign", "kind", "name", "species", "class", "level", "portrait", "art", "ac", "hp_current", "hp_max", "conditions"];

before(async () => {
  db = await testDb();
  id = Object.fromEntries((await db.asOwner((t) => t.q("select slug, id from portal.characters"))).map((r) => [r.slug, r.id]));
  const [p] = await as(GM, "insert into portal.profiles (display_name, role) values ('Экран', 'screen') returning user_id");
  SCREEN = p.user_id;
  await as(GM, "insert into portal.links (user_id, key) values ($1, $2)", [SCREEN, "screen-key-screen-key-01"]);
});
after(() => db.close());

describe("экран для телевизора", () => {
  test("экран не видит героев, записи, кампанию и журнал, только свою строку профиля", async () => {
    for (const t of ["characters", "character_stats", "campaign", "campaign_entries", "npcs", "inventory", "gm_secrets", "comics", "comic_panels", "quests", "character_shares", "conditions", "player_notes", "change_requests", "audit_log", "links", "homebrew_rules", "resources", "attacks", "features", "spells", "screen"])
      assert.equal((await as(SCREEN, `select * from portal.${t}`)).length, 0, t);
    assert.equal((await as(SCREEN, "select * from portal.party_roster()")).length, 0);
    assert.equal((await as(SCREEN, "select * from portal.profiles")).length, 1);
  });

  test("без показа экран пуст, а показ отдаёт только выбранное и только нужные поля", async () => {
    await show("blank", null);
    assert.equal((await view(SCREEN)).kind, "blank");
    await show("hero", id.mira);
    const v = await view(SCREEN);
    assert.equal(v.kind, "hero");
    assert.deepEqual(Object.keys(v).filter((k) => !HERO_KEYS.includes(k)), []);
    assert.equal(v.name, (await db.asOwner((t) => t.q("select name from portal.characters where id = $1", [id.mira])))[0].name);
    await show("blank", null);
  });

  test("картинка героя видна экрану, только пока герой на экране", async () => {
    const [m] = await as(GM, "insert into portal.media (title, mime, bytes) values ('портрет Миры', 'image/png', $1) returning id", [Buffer.from([7])]);
    const [o] = await as(GM, "insert into portal.media (title, mime, bytes) values ('чужой арт', 'image/png', $1) returning id", [Buffer.from([8])]);
    await as(GM, "update portal.characters set portrait_media_id = $1 where id = $2", [m.id, id.mira]);
    await as(GM, "update portal.characters set art_media_id = $1 where id = $2", [o.id, id.oktav]);
    assert.equal(await seen(SCREEN, m.id), 0);
    await show("hero", id.mira);
    assert.deepEqual([await seen(SCREEN, m.id), await seen(SCREEN, o.id)], [1, 0]);
    await show("blank", null);
    assert.equal(await seen(SCREEN, m.id), 0);
    await as(GM, "update portal.characters set portrait_media_id = null where id = $1", [id.mira]);
    await as(GM, "update portal.characters set art_media_id = null where id = $1", [id.oktav]);
  });

  test("запись Хроники и картинка видны экрану только через показ, и не открывают других записей", async () => {
    const [e] = await as(GM, "insert into portal.campaign_entries (kind, title, body, visibility) values ('clue', 'Тайная зацепка', 'секрет Мастера', 'gm') returning id");
    const [other] = await as(GM, "insert into portal.campaign_entries (kind, title, body, visibility) values ('event', 'Другая запись', 'не для экрана', 'gm') returning id");
    assert.equal((await as(SCREEN, "select id from portal.campaign_entries where id = $1", [e.id])).length, 0);
    await show("entry", e.id);
    const v = await view(SCREEN);
    assert.deepEqual([v.kind, v.title, v.body], ["entry", "Тайная зацепка", "секрет Мастера"]);
    assert.ok(!JSON.stringify(v).includes("не для экрана"));
    await show("blank", null);
    const [pic] = await as(GM, "insert into portal.media (title, mime, bytes) values ('карта', 'image/png', $1) returning id", [Buffer.from([9])]);
    await show("media", pic.id);
    assert.equal(await seen(SCREEN, pic.id), 1);
    assert.equal((await view(SCREEN)).media, pic.id);
    await show("blank", null);
    assert.equal(await seen(SCREEN, pic.id), 0);
    await as(GM, "delete from portal.campaign_entries where id = any($1::uuid[])", [[e.id, other.id]]);
  });

  test("игрок и посторонний не читают экран и не могут его менять; экран не может менять ничего", async () => {
    await show("hero", id.mira);
    for (const u of [MIRA, STRANGER]) assert.equal(await view(u), null);
    assert.equal((await as(MIRA, "select * from portal.screen")).length, 0);
    assert.equal((await as(MIRA, "update portal.screen set kind = 'media' returning id")).length, 0);
    assert.equal((await as(SCREEN, "update portal.screen set kind = 'media' returning id")).length, 0);
    assert.equal((await as(SCREEN, "update portal.profiles set role = 'gm' where user_id = $1 returning user_id", [SCREEN])).length, 0);
    await assert.rejects(as(SCREEN, "insert into portal.links (user_id, key) values ($1, 'screen-key-screen-key-02')", [SCREEN]), /permission denied|row-level security/);
    await assert.rejects(as(SCREEN, "select portal.change_hp($1, -1)", [id.mira]), /Нет доступа/);
    await assert.rejects(as(SCREEN, "select portal.revert_batch(1)"), /только Мастер/);
    assert.equal((await as(SCREEN, "update portal.characters set name = 'Взлом' returning id")).length, 0);
    await show("blank", null);
    assert.equal((await as(GM, "select kind from portal.screen"))[0].kind, "blank");
  });

  test("Мастер видит тот же экран, что и телевизор", async () => {
    await show("hero", id.mira);
    assert.equal((await view(GM)).kind, "hero");
    await show("blank", null);
  });
});

describe("NPC на экране", () => {
  test("экран получает только имя, роль и портрет: без места, описания и характеристик", async () => {
    const [n] = await as(GM, "insert into portal.npcs (name, role, place, body, media_id, visibility) values ('Староста', 'староста', 'Сосновый Брод', 'Знает про обоз, но боится говорить', null, 'party') returning id");
    await as(GM, "insert into portal.npc_stats (npc_id, ac, dex, roleplay, attacks) values ($1, 11, 11, 'Осторожен', 'Дубинка | +2 | 1к4')", [n.id]);
    await show("npc", n.id);
    const v = await view(SCREEN);
    assert.equal(v.kind, "npc");
    assert.deepEqual(Object.keys(v).sort(), ["campaign", "kind", "media", "name", "role"]);
    assert.equal(v.name, "Староста");
    assert.equal(v.role, "староста");
    assert.equal(JSON.stringify(v).includes("Сосновый Брод"), false);
    assert.equal(JSON.stringify(v).includes("обоз"), false);
    assert.equal(JSON.stringify(v).includes("Дубинка"), false);
    await show("blank", null);
  });
});
