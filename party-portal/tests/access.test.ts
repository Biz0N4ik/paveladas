import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { Db } from "../lib/db";
import { GM, MIRA, OKTAV, STRANGER, testDb } from "./helpers";
import { playerId } from "../lib/seed";

let db: Db;
let id: Record<string, string>;
before(async () => {
  db = await testDb();
  id = Object.fromEntries((await db.asOwner((t) => t.q("select slug, id from portal.characters"))).map((r) => [r.slug, r.id]));
});
after(() => db.close());

const as = (user: string, sql: string, params: unknown[] = []) => db.asUser(user, (t) => t.q(sql, params));
const TABLES = ["profiles", "links", "campaign", "homebrew_rules", "media", "characters", "character_stats", "attacks", "features", "spells", "resources", "inventory",
  "conditions", "player_notes", "character_shares", "campaign_entries", "quests", "npcs", "npc_stats", "gm_secrets", "change_requests", "audit_log", "comics", "comic_panels", "screen", "battles", "battle_tokens", "foes"];

describe("чтение", () => {
  test("RLS включена на каждой таблице, и список в тесте полный", async () => {
    const rows = await db.asOwner((t) => t.q("select relname, relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'portal' and relkind = 'r'"));
    assert.deepEqual(rows.map((r) => r.relname).sort(), [...TABLES].sort());
    assert.ok(rows.every((r) => r.relrowsecurity));
  });

  test("без ссылки не видно ничего", async () => {
    for (const table of TABLES) assert.equal((await as("", `select * from portal.${table}`)).length, 0, table);
  });

  test("ссылки видит и меняет только Мастер, в журнал ключи не попадают", async () => {
    assert.equal((await as(MIRA, "select * from portal.links")).length, 0);
    assert.equal((await as(MIRA, "update portal.links set key = 'xxxxxxxxxxxxxxxxxxxxxxxxxx' returning *")).length, 0);
    await assert.rejects(as(MIRA, "insert into portal.profiles (display_name, role) values ('Я', 'gm')"), /row-level security/);
    const [l] = await as(GM, "update portal.links set key = 'new-key-new-key-new-key-1' where user_id = $1 returning key", [MIRA]);
    assert.equal(l.key, "new-key-new-key-new-key-1");
    assert.equal((await as(GM, "select * from portal.audit_log where entity = 'links' or coalesce(after::text, '') like '%new-key-new%'")).length, 0);
  });

  test("человек с закрытым доступом не видит ничего, кроме своего профиля", async () => {
    for (const table of TABLES.filter((t) => t !== "profiles")) assert.equal((await as(STRANGER, `select * from portal.${table}`)).length, 0, table);
    assert.equal((await as(STRANGER, "select * from portal.party_roster()")).length, 0);
    assert.equal((await as(STRANGER, "select * from portal.profiles")).length, 1);
  });

  test("игрок видит свою карточку и не видит чужую, даже зная id", async () => {
    assert.deepEqual((await as(MIRA, "select slug from portal.characters")).map((r) => r.slug), ["mira"]);
    assert.equal((await as(MIRA, "select * from portal.characters where id = $1", [id.oktav])).length, 0);
    for (const t of ["character_stats", "attacks", "features", "spells", "resources", "inventory", "conditions", "player_notes", "character_shares", "change_requests", "audit_log"])
      assert.equal((await as(MIRA, `select * from portal.${t} where character_id = $1`, [id.oktav])).length, 0, t);
  });

  test("мастерские данные не приходят игроку", async () => {
    assert.equal((await as(MIRA, "select * from portal.gm_secrets")).length, 0);
    assert.equal((await as(MIRA, "select * from portal.campaign_entries where visibility = 'gm'")).length, 0);
    assert.equal((await as(MIRA, "select * from portal.quests where title = 'Старый долг'")).length, 0);
    assert.equal((await as(OKTAV, "select * from portal.quests where title = 'Старый долг'")).length, 1);
    assert.equal((await as(GM, "select * from portal.gm_secrets")).length, 1);
  });

  test("в списке партии только открытые поля", async () => {
    const [mira, oktav, agnia] = await as(MIRA, "select * from portal.party_roster()");
    assert.equal(mira.health, "hurt");
    assert.equal(oktav.goals, null);
    assert.equal(oktav.background, null);
    assert.equal(agnia.health, null);
    assert.ok(!("hp_current" in oktav));
  });

  test("картинку видно только вместе с материалом, к которому она прикреплена", async () => {
    const [m] = await as(GM, "insert into portal.media (mime, bytes) values ('image/png', $1) returning id", [Buffer.from([1, 2, 3])]);
    const seen = (u: string) => as(u, "select id from portal.media where id = $1", [m.id]).then((r) => r.length);
    assert.equal(await seen(MIRA), 0);
    await as(GM, "update portal.characters set portrait_media_id = $1 where id = $2", [m.id, id.oktav]);
    assert.equal(await seen(OKTAV), 1);
    assert.equal(await seen(MIRA), 0);
    await as(GM, "update portal.character_shares set portrait = true where character_id = $1", [id.oktav]);
    assert.equal(await seen(MIRA), 1);
  });

  test("картинку предмета и портрет в полный рост видит только владелец", async () => {
    const add = async () => (await as(GM, "insert into portal.media (mime, bytes) values ('image/png', $1) returning id", [Buffer.from([4, 5, 6])]))[0].id;
    const seen = (u: string, m: string) => as(u, "select id from portal.media where id = $1", [m]).then((r) => r.length);
    const thing = await add(), art = await add(), common = await add();
    await as(GM, "insert into portal.inventory (character_id, name, media_id) values ($1, 'Медальон', $2), (null, 'Знамя', $3)", [id.agnia, thing, common]);
    await as(GM, "update portal.characters set art_media_id = $1 where id = $2", [art, id.agnia]);
    const agnia = playerId(3);
    assert.deepEqual([await seen(agnia, thing), await seen(agnia, art), await seen(agnia, common)], [1, 1, 1]);
    assert.deepEqual([await seen(MIRA, thing), await seen(MIRA, art), await seen(MIRA, common)], [0, 0, 1]);
    assert.equal(await seen(STRANGER, common), 0);
  });

  test("комикс видит только тот, кому он открыт, ненарисованные кадры видит только Мастер", async () => {
    const [m] = await as(GM, "insert into portal.media (title, mime, bytes) values ('кадр', 'image/webp', '\\x00') returning id");
    const [c] = await as(GM, "insert into portal.comics (title) values ('Приквел') returning id");
    await as(GM, "insert into portal.comic_panels (comic_id, sort, sketch, media_id) values ($1, 0, '', $2), ($1, 1, 'тайный набросок', null)", [c.id, m.id]);
    const sees = async (u: string) => [(await as(u, "select id from portal.comics where id = $1", [c.id])).length, (await as(u, "select id from portal.comic_panels where comic_id = $1", [c.id])).length, (await as(u, "select id from portal.media where id = $1", [m.id])).length];
    assert.deepEqual([await sees(GM), await sees(MIRA), await sees(OKTAV)], [[1, 2, 1], [0, 0, 0], [0, 0, 0]]);
    await as(GM, "update portal.comics set visibility = 'character', character_id = $2 where id = $1", [c.id, id.mira]);
    assert.deepEqual([await sees(MIRA), await sees(OKTAV)], [[1, 1, 1], [0, 0, 0]]);
    assert.equal((await as(MIRA, "update portal.comic_panels set body = 'взлом' where comic_id = $1 returning id", [c.id])).length, 0);
    await as(GM, "delete from portal.comics where id = $1", [c.id]);
  });

  test("личное домашнее правило видит только владелец и только когда оно включено", async () => {
    const [r] = await as(GM, "insert into portal.homebrew_rules (title, enabled, character_id) values ('Личное', false, $1) returning id", [id.oktav]);
    const seen = (u: string) => as(u, "select id from portal.homebrew_rules where id = $1", [r.id]).then((x) => x.length);
    assert.equal(await seen(OKTAV), 0);
    await as(GM, "update portal.homebrew_rules set enabled = true where id = $1", [r.id]);
    assert.equal(await seen(OKTAV), 1);
    assert.equal(await seen(MIRA), 0);
  });
});

describe("запись", () => {
  test("игрок не может назначить себя Мастером, сменить владельца или править лист напрямую", async () => {
    const attempts: [string, unknown[]][] = [
      ["update portal.profiles set role = 'gm' where user_id = $1 returning 1", [MIRA]],
      ["update portal.characters set owner_user_id = $1 returning 1", [MIRA]],
      ["update portal.characters set level = 20 where id = $1 returning 1", [id.mira]],
      ["update portal.character_stats set hp_max = 999 where character_id = $1 returning 1", [id.mira]],
      ["update portal.character_shares set goals = true returning 1", []],
      ["update portal.change_requests set status = 'approved' returning 1", []],
      ["delete from portal.inventory returning 1", []],
    ];
    for (const [sql, params] of attempts) assert.equal((await as(MIRA, sql, params)).length, 0, sql);
    await assert.rejects(as(MIRA, "insert into portal.inventory (character_id, name) values ($1, 'Меч богов')", [id.mira]), /row-level security/);
    await assert.rejects(as(MIRA, "insert into portal.profiles (user_id, role) values ($1, 'gm')", [MIRA]), /row-level security/);
    await assert.rejects(as(MIRA, "delete from portal.audit_log"), /permission denied/);
  });

  test("чужого персонажа нельзя тронуть через игровые функции", async () => {
    const [res] = await db.asOwner((t) => t.q("select id from portal.resources where character_id = $1 limit 1", [id.agnia]));
    const [item] = await db.asOwner((t) => t.q("select id from portal.inventory where character_id = $1 limit 1", [id.oktav]));
    const [stash] = await db.asOwner((t) => t.q("select id from portal.inventory where character_id is null limit 1"));
    const calls: [string, unknown[]][] = [
      ["select portal.change_hp($1, -5)", [id.oktav]], ["select portal.set_temp_hp($1, 5)", [id.oktav]], ["select portal.long_rest($1)", [id.oktav]],
      ["select portal.short_rest($1, 0, 0)", [id.oktav]], ["select portal.set_condition($1, 'prone', true)", [id.oktav]], ["select portal.save_note($1, 'x')", [id.oktav]],
      ["select portal.set_death_saves($1, 1, 1)", [id.oktav]], ["select portal.set_inspiration($1, false)", [id.oktav]],
      ["select portal.request_change($1, 'level_up', null, null, '')", [id.oktav]],
      ["select portal.use_resource($1, 1)", [res.id]], ["select portal.use_item($1, 1)", [item.id]], ["select portal.use_item($1, 1)", [stash.id]],
    ];
    for (const [sql, params] of calls) await assert.rejects(as(MIRA, sql, params), /Нет доступа/, sql);
    await assert.rejects(as(MIRA, "select portal.revert_batch(1)"), /только Мастер/);
  });

  test("нельзя убрать последнего Мастера", async () => {
    await assert.rejects(as(GM, "update portal.profiles set role = 'player' where user_id = $1", [GM]), /хотя бы один Мастер/);
  });
});

describe("игра", () => {
  const stats = (slug: string) => as(GM, "select * from portal.character_stats where character_id = $1", [id[slug]]).then((r) => r[0]);

  test("плата хитами по домашнему правилу не тратит временные и доступна только владельцу", async () => {
    const [r] = await as(GM, "insert into portal.homebrew_rules (title, enabled, character_id, hp_costs) values ('Плата', false, $1, $2::text::jsonb) returning id", [id.mira, '[{"name":"Голос","hp":5},{"name":"Много","hp":500}]']);
    const pay = (u: string, name = "Голос") => as(u, "select portal.pay_hp($1, $2)", [r.id, name]);
    await as(MIRA, "select portal.set_temp_hp($1, 4)", [id.mira]);
    const before = await stats("mira");
    await assert.rejects(pay(MIRA), /выключено/);
    await as(GM, "update portal.homebrew_rules set enabled = true where id = $1", [r.id]);
    await assert.rejects(pay(OKTAV), /Нет доступа/);
    await assert.rejects(pay(MIRA, "Много"), /Не хватает/);
    await assert.rejects(pay(MIRA, "Шёпот"), /нет/);
    await pay(MIRA);
    const s = await stats("mira");
    assert.deepEqual([s.hp_temp, s.hp_current], [4, before.hp_current - 5]);
    await as(MIRA, "select portal.change_hp($1, 5)", [id.mira]);
    await as(MIRA, "select portal.set_temp_hp($1, 0)", [id.mira]);
  });

  test("урон сначала снимает временные хиты, лечение не выше максимума", async () => {
    await as(MIRA, "select portal.set_temp_hp($1, 5)", [id.mira]);
    await as(MIRA, "select portal.change_hp($1, -8, 'Гоблин')", [id.mira]);
    let s = await stats("mira");
    assert.deepEqual([s.hp_temp, s.hp_current], [0, 14]);
    await as(MIRA, "select portal.change_hp($1, 100)", [id.mira]);
    s = await stats("mira");
    assert.equal(s.hp_current, 28);
    const log = await as(MIRA, "select * from portal.audit_log where reason = 'Гоблин'");
    assert.equal(log.length, 1);
    assert.deepEqual([log[0].actor, log[0].before.hp_current, log[0].after.hp_current], [MIRA, 17, 14]);
  });

  test("ресурс тратится, не уходит за пределы и возвращается после отдыха", async () => {
    const [slot] = await as(MIRA, "select * from portal.resources where kind = 'slot'");
    assert.equal(slot.max, 3);
    for (let i = 0; i < 3; i++) await as(MIRA, "select portal.use_resource($1, 1, 'Метка охотника')", [slot.id]);
    await assert.rejects(as(MIRA, "select portal.use_resource($1, 1)", [slot.id]), /больше не осталось/);
    await as(MIRA, "select portal.short_rest($1, 0, 0)", [id.mira]);
    assert.equal((await as(MIRA, "select used from portal.resources where id = $1", [slot.id]))[0].used, 3);
    await as(MIRA, "select portal.long_rest($1)", [id.mira]);
    assert.equal((await as(MIRA, "select used from portal.resources where id = $1", [slot.id]))[0].used, 0);
  });

  test("короткий отдых: кости хитов плюс Телосложение", async () => {
    await as(MIRA, "select portal.change_hp($1, -20)", [id.mira]);
    await assert.rejects(as(MIRA, "select portal.short_rest($1, 4, 20)", [id.mira]), /осталось: 3/);
    await assert.rejects(as(MIRA, "select portal.short_rest($1, 2, 21)", [id.mira]), /от 2 до 20/);
    await as(MIRA, "select portal.short_rest($1, 2, 9)", [id.mira]); // 8 + 9 + 2×2
    const s = await stats("mira");
    assert.deepEqual([s.hp_current, s.hit_dice_used], [21, 2]);
  });

  test("при 0 хитов продолжительный отдых не работает, лечение сбрасывает спасброски", async () => {
    await as(OKTAV, "select portal.change_hp($1, -50)", [id.oktav]);
    await as(OKTAV, "select portal.set_death_saves($1, 1, 2)", [id.oktav]);
    await assert.rejects(as(OKTAV, "select portal.long_rest($1)", [id.oktav]), /при 0 хитов/);
    await as(OKTAV, "select portal.change_hp($1, 1)", [id.oktav]);
    const s = await stats("oktav");
    assert.deepEqual([s.hp_current, s.death_success, s.death_fail], [1, 0, 0]);
  });

  test("запрос уровня один, сам игрок его не подтверждает, уровень не меняется", async () => {
    await as(MIRA, "select portal.request_change($1, 'level_up', null, null, 'Пора')", [id.mira]);
    await assert.rejects(as(MIRA, "select portal.request_change($1, 'level_up', null, null, '')", [id.mira]), /уже отправлен/);
    assert.equal((await as(MIRA, "update portal.change_requests set status = 'approved' returning 1")).length, 0);
    assert.equal((await as(MIRA, "select level from portal.characters"))[0].level, 3);
  });

  test("Мастер откатывает действие целиком", async () => {
    await db.asUser(GM, async (t) => {
      await t.q("select set_config('portal.reason', 'Ошибка', true)");
      await t.q("update portal.characters set level = 4 where id = $1", [id.agnia]);
      await t.q("update portal.character_stats set hp_max = 40, languages = 'Небесный' where character_id = $1", [id.agnia]);
      await t.q("insert into portal.features (character_id, name) values ($1, 'Лишнее')", [id.agnia]);
      await t.q("delete from portal.attacks where character_id = $1", [id.agnia]);
    });
    const [{ batch }] = await as(GM, "select distinct batch from portal.audit_log where reason = 'Ошибка'");
    await as(GM, "select portal.revert_batch($1)", [batch]);
    const s = await stats("agnia");
    assert.deepEqual([s.hp_max, s.languages], [24, null]);
    assert.equal((await as(GM, "select level from portal.characters where id = $1", [id.agnia]))[0].level, 3);
    assert.equal((await as(GM, "select 1 from portal.features where name = 'Лишнее'")).length, 0);
    assert.equal((await as(GM, "select 1 from portal.attacks where character_id = $1", [id.agnia])).length, 1);
    await assert.rejects(as(GM, "select portal.revert_batch($1)", [batch]), /уже откатили/);
  });

  test("текст секретов не попадает в журнал", async () => {
    await as(GM, "insert into portal.gm_secrets (title, body) values ('Тайна', 'Очень секретно')");
    const log = await as(GM, "select * from portal.audit_log where entity = 'gm_secrets'");
    assert.equal(log.length, 1);
    assert.ok(!JSON.stringify(log[0], (_, v) => (typeof v === "bigint" ? String(v) : v)).includes("секретно"));
  });
});
