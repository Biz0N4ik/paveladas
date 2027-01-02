import { gzipSync } from "node:zlib";
import type { Db, Tx } from "./db";
import type { Source } from "./seed";

/**
 * Выгрузка кампании из базы в формат файла кампании (тот же, что загружает Мастер).
 * Результат — gzipped-бандл { campaign, files }: campaign — как в lib/seed.ts,
 * files — картинки в base64 по относительным путям. Импорт на другом сайте
 * (подключение к новой базе) работает через fromBundle/importCampaign.
 *
 * В бандле нет tables, которые сайт не умеет восстанавливать из campaign-файла
 * (бой, комиксы, готовые существа, экран): они остаются только в базе.
 * Зато всё, что образует кампанию — герои, хроника, тайны, картинки — пойдёт целиком.
 */

const EXT: Record<string, string> = { "image/webp": ".webp", "image/jpeg": ".jpg", "image/png": ".png", "image/avif": ".avif" };
const asNum = (v: unknown) => (v == null ? null : Number(v));
const asText = (v: unknown) => (v == null ? null : String(v));

/** visibility в базе -> visibility в файле кампании. */
const vis = (v: string, characterId: string | null, slug: (id: string | null) => string | null) => {
  if (v === "character") {
    const s = characterId ? slug(characterId) : null;
    return s ? `character:${s}` : "gm";
  }
  return v === "party" ? "party" : "gm";
};

type Campaign = {
  campaign: { title: string; subtitle: string; progression: "milestone" | "xp"; next_game: string | null };
  characters: unknown[]; stash: unknown[]; entries: unknown[]; quests: unknown[];
  npcs: unknown[]; rules: unknown[]; secrets: unknown[];
};

export type ExportResult = { bytes: Buffer; name: string; size: number };

export async function exportCampaign(db: Db): Promise<ExportResult> {
  return db.asOwner(async (t) => {
    const files: Record<string, string> = {};
    const media = new Map<string, { title: string; mime: string; rel: string; bytes: Buffer }>();
    let seq = 0;
    const fileFor = async (id: string | null): Promise<string | null> => {
      if (!id) return null;
      if (!media.has(id)) {
        const [row] = await t.q<{ title: string; mime: string; bytes: Buffer }>(
          "select title, mime, bytes from portal.media where id = $1", [id]);
        if (!row) return null;
        const rel = `media/${id}-${(seq++).toString(36)}${EXT[row.mime] ?? ".png"}`;
        // bytea может идти как Buffer (postgres) или как массив чисел (PGlite): для base64 обязателен Buffer
        media.set(id, { title: row.title, mime: row.mime, rel, bytes: Buffer.from(row.bytes as Uint8Array | number[]) });
      }
      return media.get(id)!.rel;
    };

    // Справочники для перевода id -> slug/имя
    const [chars, entries, quests, npcs, rules, secrets, profiles] = await Promise.all([
      t.q<Record<string, any>>("select * from portal.characters order by sort, slug"),
      t.q<Record<string, any>>("select * from portal.campaign_entries order by created_at, id"),
      t.q<Record<string, any>>("select * from portal.quests order by created_at, id"),
      t.q<Record<string, any>>("select * from portal.npcs order by created_at, id"),
      t.q<Record<string, any>>("select * from portal.homebrew_rules order by id"),
      t.q<Record<string, any>>("select * from portal.gm_secrets order by created_at, id"),
      t.q<Record<string, any>>("select user_id, display_name from portal.profiles"),
    ]);
    const nameOf = new Map(profiles.map((p) => [String(p.user_id), p.display_name]));
    const slugOf = new Map(chars.map((c) => [String(c.id), c.slug]));
    const slug = (id: string | null) => (id ? slugOf.get(String(id)) ?? null : null);

    const [camp] = await t.q<Record<string, any>>("select * from portal.campaign");
    if (!camp) throw new Error("В базе нет кампании: нечего выгружать");

    const characters: unknown[] = [];
    for (const c of chars) {
      const [st] = await t.q<Record<string, any>>("select * from portal.character_stats where character_id = $1", [c.id]);
      const share = (await t.q<Record<string, any>>("select * from portal.character_shares where character_id = $1", [c.id]))[0] ?? {};
      const shareKeys = (Object.keys(share) as string[]).filter((k) => k !== "character_id" && share[k]);

      const out: Record<string, unknown> = {
        slug: c.slug, name: c.name, player: nameOf.get(String(c.owner_user_id)) ?? null,
        species: c.species, classKey: c.class_key, className: c.class_name, subclass: c.subclass,
        level: c.level, background: c.background, age: c.age, appearance: c.appearance,
        backstory: c.backstory, goals: c.goals, plans: c.plans,
        handout: c.handout, handoutFile: null,
        portrait: await fileFor(c.portrait_media_id), art: await fileFor(c.art_media_id),
        addClassRules: false, openChoices: false,
        stats: {
          str: asNum(st?.str), dex: asNum(st?.dex), con: asNum(st?.con), int: asNum(st?.int),
          wis: asNum(st?.wis), cha: asNum(st?.cha), ac: asNum(st?.ac), hp_max: asNum(st?.hp_max),
          hp_current: asNum(st?.hp_current), speed: asNum(st?.speed), initiative: asNum(st?.initiative),
          xp: asNum(st?.xp), cp: asNum(st?.cp), sp: asNum(st?.sp), ep: asNum(st?.ep),
          gp: asNum(st?.gp), pp: asNum(st?.pp), languages: asText(st?.languages),
          proficiencies: asText(st?.proficiencies), saves: st?.saves ?? [], skills: st?.skills ?? {},
        },
        shares: shareKeys,
      };
      const attacks = await t.q<Record<string, any>>("select * from portal.attacks where character_id = $1 order by sort", [c.id]);
      out.attacks = attacks.map(attackOut);
      const features = await t.q<Record<string, any>>("select * from portal.features where character_id = $1 order by sort", [c.id]);
      out.features = features.map(featureOut);
      const spells = await t.q<Record<string, any>>("select * from portal.spells where character_id = $1 order by id", [c.id]);
      out.spells = spells.map(spellOut);
      const resources = await t.q<Record<string, any>>("select * from portal.resources where character_id = $1 order by sort", [c.id]);
      out.resources = resources.map(resourceOut);
      const inv = await t.q<Record<string, any>>("select * from portal.inventory where character_id = $1 order by sort, id", [c.id]);
      out.inventory = await Promise.all(inv.map((r) => itemOut(r, fileFor)));
      characters.push(out);
    }

    // Общая добыча: инвентарь без владельца
    const stashRows = await t.q<Record<string, any>>("select * from portal.inventory where character_id is null order by sort, id");
    const stash = await Promise.all(stashRows.map((r) => itemOut(r, fileFor)));

    const entriesOut = await Promise.all(entries.map(async (e) => ({
      kind: e.kind, session_no: asNum(e.session_no), happened_on: asText(e.happened_on),
      title: e.title, summary: e.summary, body: e.body, image: await fileFor(e.media_id),
      visibility: vis(e.visibility, e.character_id, slug),
    })));
    const questsOut = quests.map((q) => ({
      title: q.title, body: q.body, status: q.status, visibility: vis(q.visibility, q.character_id, slug),
    }));
    const npcsOut = await Promise.all(npcs.map(async (n) => ({
      name: n.name, role: n.role, place: n.place, body: n.body, image: await fileFor(n.media_id),
      visibility: vis(n.visibility, n.character_id, slug),
    })));
    const rulesOut = rules.map((r) => ({
      title: r.title, body: r.body, enabled: r.enabled, character: slug(r.character_id),
      hp_costs: r.hp_costs ?? [],
    }));
    const secretsOut = secrets.map((s) => ({
      title: s.title, body: s.body, file: null, character: slug(s.character_id),
    }));

    const campaign: Campaign = {
      campaign: { title: camp.title, subtitle: camp.subtitle ?? "", progression: camp.progression, next_game: asText(camp.next_game) },
      characters, stash, entries: entriesOut, quests: questsOut, npcs: npcsOut, rules: rulesOut, secrets: secretsOut,
    };

    // Кодируем картинки и кладём в files
    for (const m of media.values()) files[m.rel] = m.bytes.toString("base64");
    const payload = JSON.stringify({ campaign, files });
    const bytes = gzipSync(Buffer.from(payload, "utf8"));
    const stamp = new Date().toISOString().slice(0, 10);
    return { bytes, name: `${(camp.title || "campaign").replace(/[^\p{L}\p{N}-]+/gu, "-").toLowerCase()}-${stamp}.campaign`, size: bytes.length };
  });
}

const attackOut = (r: Record<string, any>) => ({ name: r.name, to_hit: r.to_hit, damage: r.damage, notes: r.notes ?? "", confirmed: r.confirmed ?? true });
const spellOut = (r: Record<string, any>) => ({ name: r.name, level: r.level, body: r.body ?? "", confirmed: r.confirmed ?? true });
const featureOut = (r: Record<string, any>) => ({ name: r.name, origin: r.origin, level: r.level, body: r.body ?? "", confirmed: r.confirmed ?? true });
const resourceOut = (r: Record<string, any>) => ({ name: r.name, max: r.max, used: r.used, recharge: r.recharge, kind: r.kind, slot_level: asNum(r.slot_level), confirmed: r.confirmed ?? true });
const itemOut = async (r: Record<string, any>, fileFor: (id: string | null) => Promise<string | null>) => ({
  name: r.name, qty: r.qty, weight: asNum(r.weight), body: r.body ?? "",
  equipped: r.equipped, consumable: r.consumable, image: await fileFor(r.media_id), confirmed: r.confirmed ?? true,
});
