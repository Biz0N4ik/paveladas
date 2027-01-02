// Общая логика перевода резервной копии кабинета (JSON таблиц) в файл кампании .campaign.
// Работает и в браузере (convert.html), и в Node (scripts/convert-backup.ts, lib/backup.ts).
// Формат .campaign: gzip(JSON.stringify({ campaign: <seedSchema>, files: { <путь>: <base64> } })).

/** Таблицы, которые отдаёт /gm-export. */
export const BACKUP_TABLES = [
  "campaign", "homebrew_rules", "characters", "character_stats", "attacks", "features",
  "spells", "resources", "inventory", "conditions", "player_notes", "character_shares",
  "campaign_entries", "quests", "npcs", "npc_stats", "comics", "comic_panels", "gm_secrets",
  "change_requests", "foes", "profiles", "links", "screen", "battles", "battle_tokens",
];

/** Таблицы, которые формат .campaign не умеет хранить (нужно будет внести заново на новом сайте). */
const LOSSES = {
  conditions: "состояния героев",
  player_notes: "личные заметки игроков",
  change_requests: "запросы на правки",
  comics: "комиксы",
  comic_panels: "кадры комиксов",
  npc_stats: "листы NPC",
  foes: "карточки противников",
  battles: "бои",
  battle_tokens: "фишки на поле боя",
  screen: "настройки экрана",
  audit_log: "журнал изменений",
};

const SHARES = ["name", "portrait", "class", "level", "background", "goals", "health"];
const STAT_KEYS = ["str", "dex", "con", "int", "wis", "cha", "ac", "hp_max", "hp_current", "speed", "initiative", "xp", "cp", "sp", "ep", "gp", "pp", "languages", "proficiencies"];
const STAT_LOSSES = { hp_temp: "временные хиты", inspiration: "вдохновение", death_success: "спасения от смерти (успехи)", death_fail: "спасения от смерти (провалы)", hit_dice_used: "потраченные кости хитов" };
const EXT_MIME = { ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".avif": "image/avif" };

const byId = (rows) => new Map((rows ?? []).filter((r) => r && r.id != null).map((r) => [r.id, r]));
// Служебные таблицы ссылаются на героя/пользователя составным ключом и не имеют колонки id
const byCol = (rows, key) => new Map((rows ?? []).filter((r) => r && r[key] != null).map((r) => [r[key], r]));
const list = (backup, table) => (Array.isArray(backup?.[table]) ? backup[table] : []);

function keep(row, keys) {
  const out = {};
  for (const k of keys) {
    const v = row?.[k];
    if (v !== undefined && v !== null) out[k] = v;
  }
  return out;
}

function parseJson(v) {
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return v; }
}

/** Расширение картинки по имени файлу или по сигнатуре байтов. */
export function extOf(name = "", bytes = new Uint8Array()) {
  const ext = /\.([a-z0-9]+)$/i.exec(String(name))?.[1]?.toLowerCase();
  if (ext && EXT_MIME[`.${ext}`]) return ext === "jpeg" ? "jpg" : ext;
  const b = bytes;
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === "RIFF" && String.fromCharCode(...b.subarray(8, 12)) === "WEBP") return "webp";
  if (b.length >= 12 && String.fromCharCode(...b.subarray(4, 8)) === "ftyp" && /avif|avis/.test(String.fromCharCode(...b.subarray(8, 12)))) return "avif";
  return "png";
}

export function toBase64(bytes) {
  let s = "";
  const chunk = 0x2000; // иначе String.fromCharCode(...) рискует переполнить стек
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}

async function gzip(bytes) {
  // В Node zlib быстрее и надёжнее: CompressionStream там работает, но close() не резолвится,
  // пока читающая сторона не начнёт потреблять поток.
  if (typeof process !== "undefined" && process.versions?.node) {
    const { gzipSync } = await import("node:zlib");
    return new Uint8Array(gzipSync(bytes, { level: 9 }));
  }
  const stream = new CompressionStream("gzip");
  const packed = new Response(stream.readable).arrayBuffer(); // потребляем параллельно с записью
  const writer = stream.writable.getWriter();
  writer.write(bytes);
  writer.close();
  return new Uint8Array(await packed);
}

/** Собирает .campaign из пары { campaign, files } и возвращает сжатые байты. */
export async function packCampaign(campaign, files) {
  return gzip(new TextEncoder().encode(JSON.stringify({ campaign, files })));
}

/**
 * Преобразует JSON резервной копии в содержимое файла кампании.
 * @param {any} backup — результат /gm-export (объект с массивами_tables) или campaign.json ({ campaign: {...}, ... })
 * @param {Array<{id: string, name: string, bytes: Uint8Array}>} mediaFiles — картинки, найденные по id из медиа
 * @returns {{ campaign: any, files: Record<string, string>, warnings: string[], missingMedia: string[], stats: Record<string, number> }}
 */
export function convertBackup(backup, mediaFiles = []) {
  if (!backup || typeof backup !== "object") throw new Error("Файл не похож на резервную копию кабинета");
  const isDbDump = Array.isArray(backup.campaign) || list(backup, "characters").some((c) => c && "owner_user_id" in c);
  if (!isDbDump) {
    // Уже campaign.json (исходник для npm run bundle): берём как есть, прикладываем переданные картинки.
    const files = {};
    for (const f of mediaFiles) files[f.name] = toBase64(f.bytes);
    return {
      campaign: backup,
      files: { ...(backup.files ?? {}), ...files },
      warnings: [],
      missingMedia: [],
      stats: { characters: (backup.characters ?? []).length },
    };
  }
  if (!list(backup, "campaign").length || !Array.isArray(backup.characters)) {
    throw new Error("Это не резервная копия кабинета: нет таблиц campaign / characters");
  }

  const warnings = [];
  for (const [table, label] of Object.entries(LOSSES)) {
    const n = list(backup, table).length;
    if (n) warnings.push(`В формат .campaign не входят ${label} (${n}): после загрузки их нужно будет внести заново`);
  }

  const files = {};
  const mediaPaths = new Map();
  for (const f of mediaFiles) {
    if (!f?.id) continue;
    const rel = `media/${f.id}.${extOf(f.name, f.bytes)}`;
    files[rel] = toBase64(f.bytes);
    mediaPaths.set(f.id, rel);
  }
  const missingMedia = new Set();
  const mediaRef = (id) => {
    if (!id) return undefined;
    const path = mediaPaths.get(id);
    if (!path) { missingMedia.add(id); return undefined; }
    return path;
  };

  const profiles = byCol(backup.profiles, "user_id");
  const statsById = byCol(backup.character_stats, "character_id");
  const sharesById = byCol(backup.character_shares, "character_id");
  const slugById = new Map(list(backup, "characters").map((c) => [c.id, c.slug]));
  const vis = (row) => {
    if (row.visibility !== "character") return row.visibility ?? "gm";
    const slug = slugById.get(row.character_id);
    if (slug) return `character:${slug}`;
    warnings.push(`Запись «${row.title ?? row.name ?? row.id}» открыта персонажу, которого нет в копии: сделана скрытой для Мастера`);
    return "gm";
  };
  const image = (row, key = "media_id") => {
    const p = mediaRef(row?.[key]);
    return p ? { image: p } : {};
  };
  const item = (r) => {
    const out = keep(r, ["name", "qty", "weight", "body", "equipped", "consumable", "confirmed"]);
    if (r.weight !== undefined && r.weight !== null) out.weight = Number(r.weight);
    return { ...out, ...image(r) };
  };
  // Сортировка стабильная: при равных sort строки остаются в порядке выгрузки — так же, как на старом сайте.
  const bySort = (rows) => rows.slice().sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const ordered = (table, characterId) => bySort(list(backup, table).filter((r) => r.character_id === characterId));

  const c0 = list(backup, "campaign")[0] ?? {};
  const campaign = {
    title: String(c0.title ?? "Кампания"),
    subtitle: c0.subtitle ?? "",
    progression: c0.progression === "xp" ? "xp" : "milestone",
    ...(c0.next_game ? { next_game: String(c0.next_game).slice(0, 10) } : {}),
  };

  const characters = bySort(list(backup, "characters"))
    .map((c) => {
      const st = statsById.get(c.id);
      const sh = sharesById.get(c.id);
      const display = profiles.get(c.owner_user_id)?.display_name;
      const player = display && display !== `Игрок: ${c.name}` ? display : undefined;
      const stats = keep(st, STAT_KEYS);
      for (const key of ["saves", "skills"]) {
        const v = parseJson(st?.[key]);
        if (v !== undefined && v !== null) stats[key] = v;
      }
      for (const [key, label] of Object.entries(STAT_LOSSES)) {
        const v = st?.[key];
        if (v !== undefined && v !== null && v !== 0 && v !== false && v !== "[]" && v !== "{}") {
          warnings.push(`У героя «${c.name}» не переносится ${label} (${key})`);
        }
      }
      const out = {
        slug: c.slug,
        name: c.name,
        ...(player ? { player } : {}),
        ...keep(c, ["species", "subclass", "level", "background", "age", "appearance", "backstory", "goals", "plans", "handout"]),
        ...(c.class_key ? { classKey: c.class_key } : {}),
        ...(c.class_name ? { className: c.class_name } : {}),
        ...(mediaRef(c.portrait_media_id) ? { portrait: mediaRef(c.portrait_media_id) } : {}),
        ...(mediaRef(c.art_media_id) ? { art: mediaRef(c.art_media_id) } : {}),
        addClassRules: false,
        openChoices: false,
        stats,
        attacks: ordered("attacks", c.id).map((r) => keep(r, ["name", "to_hit", "damage", "notes", "confirmed"])),
        features: ordered("features", c.id).map((r) => keep(r, ["name", "origin", "level", "body", "confirmed"])),
        spells: ordered("spells", c.id).map((r) => keep(r, ["name", "level", "body", "confirmed"])),
        resources: ordered("resources", c.id).map((r) => keep(r, ["name", "max", "used", "recharge", "kind", "slot_level", "confirmed"])),
        inventory: ordered("inventory", c.id).map(item),
        shares: SHARES.filter((k) => sh?.[k] === true),
      };
      return out;
    });

  const stash = bySort(list(backup, "inventory").filter((r) => r.character_id === null || r.character_id === undefined)).map(item);

  const entries = list(backup, "campaign_entries").map((r) => ({
    ...keep(r, ["kind", "session_no", "happened_on", "title", "summary", "body"]),
    ...image(r),
    visibility: vis(r),
  }));
  const quests = list(backup, "quests").map((r) => ({ ...keep(r, ["title", "body", "status"]), visibility: vis(r) }));
  const npcs = list(backup, "npcs").map((r) => ({ ...keep(r, ["name", "role", "place", "body"]), ...image(r), visibility: vis(r) }));
  const rules = list(backup, "homebrew_rules").map((r) => {
    const hp_costs = parseJson(r.hp_costs);
    return {
      ...keep(r, ["title", "body", "enabled"]),
      ...(Array.isArray(hp_costs) ? { hp_costs } : {}),
      ...(slugById.get(r.character_id) ? { character: slugById.get(r.character_id) } : {}),
    };
  });
  const secrets = list(backup, "gm_secrets").map((r) => ({
    ...keep(r, ["title", "body"]),
    ...(slugById.get(r.character_id) ? { character: slugById.get(r.character_id) } : {}),
  }));

  if (missingMedia.size) {
    warnings.push(`В JSON-копии картинок нет: ${missingMedia.size} ссылок на изображения останутся пустыми. Приложите файлы картинок, чтобы сохранить их`);
  }

  return {
    campaign: { campaign, characters, stash, entries, quests, npcs, rules, secrets },
    files,
    warnings,
    missingMedia: [...missingMedia],
    stats: {
      characters: characters.length,
      entries: entries.length,
      quests: quests.length,
      npcs: npcs.length,
      rules: rules.length,
      secrets: secrets.length,
      files: Object.keys(files).length,
    },
  };
}
