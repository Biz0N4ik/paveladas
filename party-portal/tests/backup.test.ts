import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { embedded, migrate } from "../lib/db";
import { GM_ID, fromBundle, fromFile, seed } from "../lib/seed";
import { exportBackupJson, exportCampaignBundle } from "../lib/backup";
import { convertBackup, packCampaign } from "../public/convert-core.js";

const demo = () => JSON.parse(readFileSync("demo/campaign.json", "utf8"));

test("резервная копия JSON → .campaign → загрузка в пустую базу без потерь основного содержимого", async () => {
  const oldDb = await embedded();
  const newDb = await embedded();
  try {
    await migrate(oldDb);
    await migrate(newDb);
    await seed(oldDb, fromFile("demo/campaign.json"));
    // Добавляем содержимое, которого нет в demo: заметку, состояние, запрос, тайну
    const [mira] = await oldDb.asOwner((t) => t.q("select id from portal.characters where slug = 'mira'"));
    await oldDb.asOwner((t) => t.q("insert into portal.player_notes (character_id, body) values ($1, 'Заметка игрока')", [mira.id]));
    await oldDb.asOwner((t) => t.q("insert into portal.conditions (character_id, key) values ($1, 'poisoned')", [mira.id]));
    await oldDb.asOwner((t) => t.q("update portal.character_stats set hp_temp = 5, inspiration = true where character_id = $1", [mira.id]));
    await oldDb.asOwner((t) => t.q("insert into portal.gm_secrets (title, body) values ('Секрет', 'Тайна')"));

    const backup = await exportBackupJson(oldDb, GM_ID);
    const { campaign, files, warnings } = convertBackup(backup);
    const bytes = Buffer.from(await packCampaign(campaign, files));
    assert.deepEqual(files, {});
    assert.ok(warnings.some((w) => w.includes("личные заметки игроков")));
    assert.ok(warnings.some((w) => w.includes("состояния героев")));
    assert.ok(warnings.some((w) => w.includes("временные хиты")));

    await seed(newDb, fromBundle(bytes));
    // Поля, которых в формате .campaign намеренно нет (о них конвертер предупреждает)
    const lost = new Set(["hp_temp", "inspiration", "death_success", "death_fail", "hit_dice_used"]);
    for (const table of ["campaign", "characters", "character_stats", "attacks", "features", "spells", "resources", "inventory", "character_shares", "campaign_entries", "quests", "npcs", "homebrew_rules", "gm_secrets"]) {
      const norm = (rows: Record<string, any>[]) => rows
        .map(({ id, created_at, character_id, ...r }) => { if (table === "character_stats") for (const k of lost) delete r[k]; return r; })
        .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
      assert.deepEqual(
        norm(await oldDb.asOwner((t) => t.q(`select * from portal.${table}`))),
        norm(await newDb.asOwner((t) => t.q(`select * from portal.${table}`))),
        table,
      );
    }
  } finally { await oldDb.close(); await newDb.close(); }
});

test("экспорт .campaign с картинками восстанавливает медиа и связи", async () => {
  const oldDb = await embedded();
  const newDb = await embedded();
  try {
    await migrate(oldDb);
    await migrate(newDb);
    await seed(oldDb, fromFile("demo/campaign.json"));
    const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
    await oldDb.asOwner((t) => t.q("insert into portal.media (title, mime, bytes) values ('Портрет', 'image/png', $1)", [png]));
    const [m] = await oldDb.asOwner((t) => t.q("select id from portal.media"));
    const [c] = await oldDb.asOwner((t) => t.q("select id from portal.characters where slug = 'mira'"));
    await oldDb.asOwner((t) => t.q("update portal.characters set portrait_media_id = $1 where id = $2", [m.id, c.id]));

    // Без приложенных картинок конвертер честно предупреждает о потерях
    const withoutFiles = convertBackup(await exportBackupJson(oldDb, GM_ID));
    assert.ok(withoutFiles.warnings.some((w) => w.includes("картинок нет")));
    assert.equal(withoutFiles.missingMedia.length, 1); // единственная ссылка — портрет Миры

    const bytes = await exportCampaignBundle(oldDb, GM_ID);
    const source = fromBundle(bytes);
    assert.equal(Object.keys(source.data.characters).length, 3);
    await seed(newDb, source);
    const [restored] = await newDb.asOwner((t) => t.q("select m.bytes, c.portrait_media_id from portal.characters c join portal.media m on m.id = c.portrait_media_id where c.slug = 'mira'"));
    assert.deepEqual(new Uint8Array(restored.bytes), new Uint8Array(png));
  } finally { await oldDb.close(); await newDb.close(); }
});

test("конвертер принимает и обычный campaign.json", () => {
  const { campaign, files } = convertBackup(demo());
  assert.equal(campaign.campaign.title, demo().campaign.title);
  assert.deepEqual(files, {});
});

test("выгрузка сайта (exported_at + массивы строк): порядок при равных sort и синтаксис строк сохраняются", async () => {
  const backup = {
    exported_at: "2027-01-02T09:36:26.788Z",
    campaign: [{ id: true, title: "Тест", subtitle: "", ruleset: "D&D 5e, 2014", progression: "milestone", next_game: "2026-12-25T00:00:00.000Z" }],
    characters: [
      { id: "c1", slug: "a", name: "А", sort: 1, level: 3, class_key: "barbarian", owner_user_id: "u1" },
      { id: "c2", slug: "b", name: "Б", sort: 0, level: 2, owner_user_id: "u2" },
    ],
    // у умений намеренно одинаковый sort: порядок выгрузки должен сохраниться
    features: [
      { id: "f1", character_id: "c1", sort: 2, name: "В", origin: "class", level: 1, body: "", confirmed: true },
      { id: "f2", character_id: "c1", sort: 0, name: "А", origin: "class", level: 1, body: "", confirmed: true },
      { id: "f3", character_id: "c1", sort: 0, name: "Б", origin: "species", level: 1, body: "", confirmed: true },
    ],
    character_stats: [{ character_id: "c1", str: 16, skills: { athletics: "prof" }, saves: ["str", "con"] }],
    character_shares: [{ character_id: "c1", name: true, health: true }],
    inventory: [{ id: "i1", character_id: "c1", sort: 0, name: "Меч", qty: 1, weight: null, body: "", equipped: true, consumable: false, confirmed: true }],
    campaign_entries: [
      { id: "e1", kind: "session", session_no: 1, happened_on: null, title: "Игра", summary: "", body: "Текст", media_id: null, visibility: "character", character_id: "c2", created_at: "x" },
      { id: "e2", kind: "clue", session_no: null, happened_on: null, title: "Улика", summary: "", body: "", media_id: null, visibility: "gm", character_id: null, created_at: "x" },
    ],
    gm_secrets: [{ id: "s1", title: "Тайна", body: "Тело", character_id: "c1", created_at: "x" }],
  };
  const { campaign, stats, warnings } = convertBackup(backup);
  assert.deepEqual(campaign.characters.map((c: any) => c.slug), ["b", "a"], "герои в порядке sort");
  assert.deepEqual(campaign.characters[1].features.map((f: any) => f.name), ["А", "Б", "В"], "умения в порядке выгрузки при равных sort");
  assert.equal(campaign.characters[1].classKey, "barbarian");
  assert.ok(!("className" in campaign.characters[1]), "имя класса выводит сам сайт из class_key — в файл его не кладём");
  assert.deepEqual(campaign.characters[1].shares, ["name", "health"]);
  assert.equal(campaign.entries[0].visibility, "character:b", "видимость персонажа → slug");
  assert.equal(campaign.campaign.next_game, "2026-12-25", "date → YYYY-MM-DD");
  assert.ok(!("ruleset" in campaign.campaign) && !("id" in campaign.campaign), "служебные колонки не попадают в .campaign");
  assert.equal(stats.characters, 2);
  const src = fromBundle(Buffer.from(await packCampaign(campaign, {})));
  assert.equal(src.data.secrets[0].character, "a");
  assert.equal(src.data.entries.length, 2);
  assert.ok(warnings.every((w) => !w.includes("не переносится")));
});
