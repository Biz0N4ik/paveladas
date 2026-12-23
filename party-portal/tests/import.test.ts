import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { embedded, migrate } from "../lib/db";
import { ensureGm, fromBundle, seed } from "../lib/seed";

const campaign = JSON.parse(readFileSync("demo/campaign.json", "utf8"));
const pack = (v: unknown) => gzipSync(JSON.stringify(v));

test("файл кампании: ссылка Мастера сохраняется, вторая загрузка отклоняется", async () => {
  const db = await embedded();
  try {
    await migrate(db);
    await ensureGm(db); await ensureGm(db);
    const keys = () => db.asOwner((t) => t.q("select key from portal.links join portal.profiles using (user_id) where role = 'gm'"));
    const before = await keys();
    assert.equal(before.length, 1);
    const source = fromBundle(pack({ campaign, files: {} }));
    const links = await seed(db, source);
    assert.equal(links.length, campaign.characters.length);
    assert.deepEqual(await keys(), before);
    await assert.rejects(seed(db, source), /уже есть кампания/);
  } finally { await db.close(); }
});

test("чужой или неполный файл не принимается", () => {
  assert.throws(() => fromBundle(Buffer.from("нет")));
  assert.throws(() => fromBundle(pack({ campaign: {}, files: {} })));
  assert.throws(() => fromBundle(pack({ campaign, files: {} })).read("../lib/db.ts"), /нет/);
});
