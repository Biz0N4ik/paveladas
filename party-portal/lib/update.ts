// Дополнение кампании: картинки, записи хроники и комикс одним зашифрованным файлом updates/<имя>.bin.
// Ключ в git не лежит, без него файл бесполезен. Уже изменённое Мастером дополнение не трогает.
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod";
import type { Db } from "./db";
import { GM_ID } from "./seed";

const image = z.strictObject({ mime: z.enum(["image/webp", "image/jpeg", "image/png"]), data: z.base64() });
const schema = z.strictObject({
  reason: z.string(),
  portraits: z.array(z.strictObject({ npc: z.string(), image })).default([]),
  entries: z.array(z.strictObject({ kind: z.enum(["session", "event", "clue", "place"]), title: z.string(), summary: z.string().default(""), body: z.string().default(""), was: z.string().optional(), wasImage: z.string().optional(), image: image.optional() })).default([]),
  comics: z.array(z.strictObject({
    title: z.string(), subtitle: z.string().default(""),
    hero: z.string().optional(), // открыть этому герою, если комикс пока видит только Мастер
    panels: z.array(z.strictObject({ sort: z.number().int(), wide: z.boolean().default(false), body: z.string().default(""), was: z.string().optional(), wasImage: z.string().optional(), sketch: z.string().default(""), image: image.optional() })),
  })).default([]),
});
export type Update = z.input<typeof schema>;

export function seal(update: Update, key: Buffer): Buffer {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(gzipSync(JSON.stringify(schema.parse(update)))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
export function open(bytes: Buffer, key: Buffer) {
  const d = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(bytes.subarray(12, 28));
  return schema.parse(JSON.parse(gunzipSync(Buffer.concat([d.update(bytes.subarray(28)), d.final()])).toString("utf8")));
}

/** Применяет один раз. Новую запись хроники видит только Мастер, в записи с таким же заголовком меняет только текст, равный was, и картинку с sha256, равным wasImage. Новый комикс видит только Мастер; в существующем заполняет кадры без картинки, а текст, ширину и описание меняет, только если текст совпадает с was (картинку: если её sha256 совпадает с wasImage). */
export async function applyUpdate(db: Db, name: string, u: z.output<typeof schema>): Promise<string> {
  return db.asOwner(async (t) => {
    const mark = `update:${name}`, done: string[] = [];
    if ((await t.q("select 1 from public.portal_migrations where name = $1", [mark])).length) return `${name}: уже применено`;
    await t.q("select set_config('portal.user', $1, true), set_config('portal.reason', $2, true)", [GM_ID, u.reason]);
    const media = async (title: string, i: z.output<typeof image>) => (await t.q("insert into portal.media (title, mime, bytes) values ($1, $2, $3) returning id", [title, i.mime, Buffer.from(i.data, "base64")]))[0].id;
    for (const p of u.portraits) {
      const rows = await t.q("select id, media_id from portal.npcs where name = $1", [p.npc]);
      if (rows.length !== 1 || rows[0].media_id) { done.push(`${p.npc}: пропущено`); continue; }
      await t.q("update portal.npcs set media_id = $1 where id = $2", [await media(p.npc, p.image), rows[0].id]);
      done.push(p.npc);
    }
    for (const e of u.entries) {
      const found = await t.q("select e.id, body, encode(sha256(m.bytes), 'hex') as hash from portal.campaign_entries e left join portal.media m on m.id = media_id where e.title = $1", [e.title]), [old] = found;
      if (old) {
        const text = found.length === 1 && e.was === old.body, pic = found.length === 1 && e.image && e.wasImage && e.wasImage === old.hash;
        if (text) await t.q("update portal.campaign_entries set body = $1 where id = $2", [e.body, old.id]);
        if (pic) await t.q("update portal.campaign_entries set media_id = $1 where id = $2", [await media(e.title, e.image!), old.id]);
        done.push(`запись: текст ${text ? "заменён" : "не менялся"}, картинка ${pic ? "заменена" : "не менялась"}`);
        continue;
      }
      await t.q("insert into portal.campaign_entries (kind, title, summary, body, media_id, visibility) values ($1, $2, $3, $4, $5, 'gm')", [e.kind, e.title, e.summary, e.body, e.image ? await media(e.title, e.image) : null]);
      done.push("запись добавлена");
    }
    await t.q("select set_config('portal.batch', '', true)");
    for (const c of u.comics) {
      const [old] = await t.q("select id from portal.comics where title = $1", [c.title]);
      const id = old?.id ?? (await t.q("insert into portal.comics (title, subtitle) values ($1, $2) returning id", [c.title, c.subtitle]))[0].id;
      let drawn = 0;
      for (const p of c.panels) {
        const [row] = await t.q("select p.id, media_id, encode(sha256(m.bytes), 'hex') as hash from portal.comic_panels p left join portal.media m on m.id = media_id where comic_id = $1 and sort = $2", [id, p.sort]);
        const pic = p.image && (!row?.media_id || row.hash === p.wasImage) ? await media(`${c.title}, кадр ${p.sort}`, p.image) : null;
        if (pic) drawn++;
        if (row) {
          if (pic) await t.q("update portal.comic_panels set media_id = $1 where id = $2", [pic, row.id]);
          if (p.was !== undefined) await t.q("update portal.comic_panels set body = $1, wide = $4, sketch = $5 where id = $2 and body = $3", [p.body, row.id, p.was, p.wide, p.sketch]);
        }
        else await t.q("insert into portal.comic_panels (comic_id, sort, wide, body, sketch, media_id) values ($1, $2, $3, $4, $5, $6)", [id, p.sort, p.wide, p.body, p.sketch, pic]);
      }
      if (c.hero) {
        const open = await t.q("update portal.comics c set visibility = 'character', character_id = h.id from portal.characters h where c.id = $1 and c.visibility = 'gm' and h.slug = $2 returning c.id", [id, c.hero]);
        done.push(open.length ? "комикс открыт герою" : "доступ к комиксу не менялся");
      }
      done.push(`комикс: кадров ${c.panels.length}, с картинкой ${drawn}`);
    }
    await t.q("insert into public.portal_migrations (name) values ($1)", [mark]);
    return `${name}: применено. ${done.join("; ")}`;
  });
}

/** Ключ лежит рядом только на хостинге: файл update.key. */
export async function applyUpdates(db: Db, dir = "updates", keyFile = "update.key") {
  if (!existsSync(keyFile) || !existsSync(dir)) return;
  const key = Buffer.from(readFileSync(keyFile, "utf8").trim(), "hex");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".bin")).sort()) console.log(await applyUpdate(db, f.slice(0, -4), open(readFileSync(path.join(dir, f)), key)));
}
