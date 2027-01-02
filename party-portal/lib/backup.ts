// Экспорт кампании Мастером: JSON резервной копии и готовый к загрузке файл .campaign.
// Ссылки (portal.links) намеренно не попадают ни в один формат: см. README «Как устроена защита».
import { gzipSync } from "node:zlib";
import type { Db } from "./db";
import { fromBundle } from "./seed";
import { convertBackup } from "../public/convert-core.js";

export const EXPORT_TABLES = [
  "campaign", "homebrew_rules", "characters", "character_stats", "attacks", "features", "spells",
  "resources", "inventory", "conditions", "player_notes", "character_shares", "campaign_entries",
  "quests", "npcs", "npc_stats", "comics", "comic_panels", "gm_secrets", "change_requests", "foes", "profiles",
];

/** Резервная копия таблиц в JSON: удобно читать, но для загрузки на новый сайт нужен .campaign. */
export async function exportBackupJson(db: Db, userId: string) {
  return db.asUser(userId, async (t) => {
    const out: Record<string, unknown> = {};
    for (const name of EXPORT_TABLES) out[name] = await t.q(`select * from portal.${name}`);
    return { exported_at: new Date().toISOString(), ...out };
  });
}

const mimeExt = (mime: string) => ({ "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png", "image/avif": "avif" }[mime] ?? "png");

/** Файл кампании .campaign: всё, что принимает начальная загрузка, включая картинки. */
export async function exportCampaignBundle(db: Db, userId: string): Promise<Buffer> {
  const backup = await exportBackupJson(db, userId);
  const media = await db.asUser(userId, (t) => t.q<{ id: string; mime: string; bytes: Uint8Array }>("select id, mime, bytes from portal.media"));
  const { campaign, files } = convertBackup(backup, media.map((m) => ({ id: m.id, name: `${m.id}.${mimeExt(m.mime)}`, bytes: new Uint8Array(m.bytes) })));
  const bytes = gzipSync(JSON.stringify({ campaign, files }), { level: 9 });
  fromBundle(bytes); // не отдадим файл, который сайт не примет обратно
  return bytes;
}
