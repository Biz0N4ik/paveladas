import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { parsePanel } from "../lib/comic";
import { applyUpdate, open, seal } from "../lib/update";
import { GM, testDb } from "./helpers";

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
    await applyUpdate(db, "c", open(seal({ reason: "тест", comics: [{ title: "Приквел", hero: hero.slug, panels: [{ sort: 0, body: "новый", was: "" }, { sort: 1, body: "новый", was: "черновик" }] }] }, key), key));
    const after = await db.asOwner((t) => t.q("select body, visibility, character_id from portal.comic_panels p join portal.comics c on c.id = comic_id order by p.sort"));
    assert.deepEqual(after.map((r) => r.body), ["новый", "правка Мастера"]);
    assert.ok(after.every((r) => r.visibility === "character" && r.character_id === hero.id));
  } finally { await db.close(); }
});

test("текст кадра: рассказчик, реплика и место", () => {
  const [a, b, c] = parsePanel("Вечер: город спит\n— Мира: Тише!\n[верх лево] — Браво!");
  assert.deepEqual([a.bubble, a.text, a.low, a.side], [false, "Вечер: город спит", false, "l"]);
  assert.deepEqual([b.bubble, b.who, b.text, b.low, b.side], [true, "Мира", "Тише!", true, "r"]);
  assert.deepEqual([c.bubble, c.who, c.low, c.side], [true, "", false, "l"]);
});
