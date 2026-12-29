import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { parsePanel } from "../lib/comic";
import { applyUpdate, open, seal } from "../lib/update";
import { GM, MIRA, OKTAV, testDb } from "./helpers";

test("дополнение применяется один раз и не затирает правки Мастера", async () => {
  const db = await testDb(), key = randomBytes(32), image = { mime: "image/webp" as const, data: "AAAA" };
  try {
    const [npc] = await db.asOwner((t) => t.q("select name from portal.npcs where media_id is null limit 1"));
    const first = seal({ reason: "тест", portraits: [{ npc: npc.name, image }], comics: [{ title: "Приквел", panels: [{ sort: 0, image }, { sort: 1, body: "черновик" }] }] }, key);
    assert.throws(() => open(first, randomBytes(32)));
    assert.match(await applyUpdate(db, "a", open(first, key)), /применено\./);
    assert.match(await applyUpdate(db, "a", open(first, key)), /уже применено/);
    await db.asUser(GM, (t) => t.q("update portal.comic_panels set body = 'правка Мастера' where sort = 1"));
    await applyUpdate(db, "b", open(seal({ reason: "тест", comics: [{ title: "Приквел", panels: [{ sort: 1, body: "черновик", image }] }] }, key), key));
    const rows = await db.asOwner((t) => t.q("select body, media_id, visibility from portal.comic_panels p join portal.comics c on c.id = comic_id order by p.sort"));
    assert.equal(rows.length, 2);
    assert.ok(rows.every((r) => r.media_id && r.visibility === "gm"));
    assert.equal(rows[1].body, "правка Мастера");
    const [hero] = await db.asOwner((t) => t.q("select id, slug from portal.characters limit 1"));
    await applyUpdate(db, "c", open(seal({ reason: "тест", comics: [{ title: "Приквел", hero: hero.slug, panels: [{ sort: 0, wide: true, body: "новый", was: "", image: { ...image, data: "BBBB" }, wasImage: createHash("sha256").update(Buffer.from("AAAA", "base64")).digest("hex") }, { sort: 1, wide: true, body: "новый", was: "черновик", image: { ...image, data: "BBBB" }, wasImage: "другая" }] }] }, key), key));
    const after = await db.asOwner((t) => t.q("select body, wide, visibility, character_id, encode(m.bytes, 'base64') as pic from portal.comic_panels p join portal.comics c on c.id = comic_id join portal.media m on m.id = p.media_id order by p.sort"));
    assert.deepEqual(after.map((r) => r.body), ["новый", "правка Мастера"]);
    assert.deepEqual(after.map((r) => r.wide), [true, false]);
    assert.deepEqual(after.map((r) => r.pic), ["BBBB", "AAAA"]);
    assert.ok(after.every((r) => r.visibility === "character" && r.character_id === hero.id));
  } finally { await db.close(); }
});

test("запись хроники приходит скрытой и открывается одному герою", async () => {
  const db = await testDb(), key = randomBytes(32), image = { mime: "image/webp" as const, data: "AAAA" };
  try {
    const entry = (title: string, body: string) => ({ kind: "clue" as const, title, body, image });
    await applyUpdate(db, "a", open(seal({ reason: "тест", entries: [entry("Письмо 1", "тайна"), entry("Письмо 2", "тайна")] }, key), key));
    await applyUpdate(db, "b", open(seal({ reason: "тест", entries: [entry("Письмо 1", "другое")] }, key), key));
    const seen = async (u: string) => (await db.asUser(u, (t) => t.q("select title, body from portal.campaign_entries where title like 'Письмо%' order by title"))).map((r) => `${r.title}: ${r.body}`);
    const media = async (u: string) => (await db.asUser(u, (t) => t.q("select 1 from portal.media where title like 'Письмо%'"))).length;
    assert.deepEqual(await seen(GM), ["Письмо 1: тайна", "Письмо 2: тайна"]);
    assert.deepEqual([await seen(MIRA), await seen(OKTAV)], [[], []]);
    await db.asUser(GM, (t) => t.q("update portal.campaign_entries set visibility = 'character', character_id = (select id from portal.characters where owner_user_id = $1) where title = 'Письмо 1'", [MIRA]));
    assert.deepEqual([await seen(MIRA), await seen(OKTAV)], [["Письмо 1: тайна"], []]);
    assert.deepEqual([await media(MIRA), await media(OKTAV)], [1, 0]);
    const wasImage = createHash("sha256").update(Buffer.from("AAAA", "base64")).digest("hex"), next = { ...image, data: "BBBB" };
    await applyUpdate(db, "c", open(seal({ reason: "тест", entries: [{ ...entry("Письмо 1", "новое"), was: "тайна", image: next, wasImage }, { ...entry("Письмо 2", "новое"), was: "другое", image: next, wasImage: "другая" }] }, key), key));
    const after = await db.asOwner((t) => t.q("select body, visibility, encode(m.bytes, 'base64') as pic from portal.campaign_entries e join portal.media m on m.id = media_id where e.title like 'Письмо%' order by e.title"));
    assert.deepEqual(after.map((r) => [r.body, r.visibility, r.pic]), [["новое", "character", "BBBB"], ["тайна", "gm", "AAAA"]]);
    assert.deepEqual([await seen(MIRA), await seen(OKTAV)], [["Письмо 1: новое"], []]);
  } finally { await db.close(); }
});

test("текст кадра: рассказчик, реплика и место", () => {
  const [a, b, c] = parsePanel("Вечер: город спит\n— Мира: Тише!\n[верх лево] — Браво!");
  assert.deepEqual([a.kind, a.text, a.low, a.side], ["caption", "Вечер: город спит", false, "l"]);
  assert.deepEqual([b.kind, b.who, b.text, b.low, b.side], ["bubble", "Мира", "Тише!", true, "r"]);
  const [d, e] = parsePanel("@ Город, порт | Север\n< To Be Continued");
  assert.deepEqual([d.kind, d.text, d.sub, d.low], ["place", "Город, порт", "Север", false]);
  assert.deepEqual([e.kind, e.text, e.low, e.side], ["end", "To Be Continued", true, "l"]);
  assert.deepEqual([c.kind, c.who, c.low, c.side], ["bubble", "", false, "l"]);
});
