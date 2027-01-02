import assert from "node:assert/strict";
import { test } from "node:test";
import { embedded, migrate } from "../lib/db";
import { ensureGm, fromBundle, fromFile, seed } from "../lib/seed";
import { exportCampaign } from "../lib/export";

test("выгрузка даёт .campaign-бандл, который грузится в пустую базу", async () => {
  const src = await embedded();
  const dst = await embedded();
  try {
    await migrate(src);
    await ensureGm(src);
    await seed(src, fromBundle(await bundleFrom("demo/campaign.json")));

    const { bytes, name, size } = await exportCampaign(src);
    assert.match(name, /\.campaign$/);
    assert.ok(size > 0);

    await migrate(dst);
    await ensureGm(dst);
    const source = fromBundle(bytes);
    const links = await seed(dst, source);
    assert.ok(links.length >= 1);

    // То же содержимое кампании: названия и количество героев
    const title = await src.asOwner((t) => t.q("select title from portal.campaign"));
    const title2 = await dst.asOwner((t) => t.q("select title from portal.campaign"));
    assert.deepEqual(title2, title);
    const counts = (db: typeof src) => db.asOwner((t) => Promise.all([
      t.q("select count(*)::int as n from portal.characters"),
      t.q("select count(*)::int as n from portal.campaign_entries"),
      t.q("select count(*)::int as n from portal.gm_secrets"),
      t.q("select count(*)::int as n from portal.media"),
    ]));
    assert.deepEqual(await counts(dst), await counts(src));
  } finally { await src.close(); await dst.close(); }
});

/** Собирает бандл из демо-файла кампании, как scripts/bundle.ts. */
async function bundleFrom(file: string) {
  const source = fromFile(file);
  const { gzipSync } = await import("node:zlib");
  return gzipSync(Buffer.from(JSON.stringify({ campaign: source.data, files: {} }), "utf8"));
}

test("выгрузка тянет картинки в files и они возвращаются при загрузке", async () => {
  const src = await embedded();
  const dst = await embedded();
  try {
    await migrate(src);
    await ensureGm(src);
    await seed(src, fromFile("demo/campaign.json"));
    // Повесим на первого героя портрет: картинка должна попасть в бандл
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const [m] = await src.asOwner((t) => t.q("insert into portal.media (title, mime, bytes) values ('портрет', 'image/png', $1) returning id", [png]));
    const [c] = await src.asOwner((t) => t.q("select id from portal.characters order by sort limit 1"));
    await src.asOwner((t) => t.q("update portal.characters set portrait_media_id = $1 where id = $2", [m.id, c.id]));

    const { bytes } = await exportCampaign(src);
    const { files } = JSON.parse((await import("node:zlib")).gunzipSync(bytes).toString("utf8")) as { files: Record<string, string> };
    assert.equal(Object.keys(files).length, 1, "в files должна быть одна картинка");
    assert.deepEqual(Buffer.from(files[Object.keys(files)[0]], "base64"), png, "содержимое картинки не изменилось");

    await migrate(dst);
    await ensureGm(dst);
    await seed(dst, fromBundle(bytes));
    const n = await dst.asOwner((t) => t.q("select count(*)::int as n from portal.media"));
    assert.equal(n[0].n, 1, "картинка вернулась при загрузке");
  } finally { await src.close(); await dst.close(); }
});
