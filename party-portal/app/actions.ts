"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getDb, type Tx } from "@/lib/db";
import { ENTITIES, HERO_FIELDS, NPC_STAT_KEYS, REQUEST_FIELDS, SHARE_FIELDS, STAT_FIELDS, type Entity } from "@/lib/entities";
import { humanError, parseFields, parseImage, UserError } from "@/lib/parse";
import { ABILITY_KEYS, pickErrors, proposeLevelUp, SKILL_KEYS, type LevelUp, type Picks } from "@/lib/rules";
import { infusionDef, spellDef } from "@/lib/compendium";
import { parseBonuses, presetByName, presetRow } from "@/lib/foes";
import { newKey } from "@/lib/keys";
import { fromBundle, seed, type Source } from "@/lib/seed";
import { base, requireMember } from "@/lib/session";

const SCREEN_KINDS = ["blank", "hero", "npc", "entry", "media", "combat"];

export type State = { ok?: string; error?: string } | null;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** Все правки идут от имени владельца ссылки: права проверяет база. */
async function run(fn: (t: Tx) => Promise<unknown>, ok = "Сохранено", gm = false): Promise<State> {
  const user = await requireMember();
  if (gm && user.role !== "gm") return { error: "Это может сделать только Мастер" };
  try {
    await (await getDb()).asUser(user.id, fn);
  } catch (e) {
    return { error: humanError(e) };
  }
  revalidatePath("/", "layout");
  return { ok };
}
const asGm = (fn: (t: Tx) => Promise<unknown>, ok?: string) => run(fn, ok, true);

// saves и skills — jsonb только у листа героя; у противников и NPC это текст по строкам
const JSONB = new Set(["saves", "skills"]);
const cast = (table: string, k: string, i: number) => (table === "character_stats" && JSONB.has(k) ? `$${i}::text::jsonb` : `$${i}`);
async function insert(t: Tx, table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  const [r] = await t.q(`insert into portal.${table} (${keys.join(", ")}) values (${keys.map((k, i) => cast(table, k, i + 1)).join(", ")}) returning *`, keys.map((k) => row[k]));
  return r;
}
async function update(t: Tx, table: string, pk: string, id: string, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  const [r] = await t.q(`update portal.${table} set ${keys.map((k, i) => `${k} = ${cast(table, k, i + 1)}`).join(", ")} where ${pk} = $${keys.length + 1} returning *`, [...keys.map((k) => row[k]), id]);
  if (!r) throw new UserError("Запись не найдена: возможно, её уже удалили");
  return r;
}
const reason = (t: Tx, text: string) => t.q("select set_config('portal.reason', $1, true)", [text]);

/** Первая загрузка кампании. Только Мастер и только в пустой кабинет: существующие данные не трогает. */
export async function importCampaign(_: State, form: FormData): Promise<State> {
  if ((await requireMember()).role !== "gm") return { error: "Это может сделать только Мастер" };
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { error: "Выберите файл кампании" };
  let source: Source;
  try { source = fromBundle(Buffer.from(await file.arrayBuffer())); } catch { return { error: "Это не файл кампании, или он повреждён. Нужен файл с расширением .campaign" }; }
  const db = await getDb();
  if ((await db.asOwner((t) => t.q("select 1 from portal.campaign"))).length) return { error: "Кампания уже загружена. Обновите страницу" };
  try { await seed(db, source); } catch (e) { console.error(e); return { error: "Не удалось загрузить кампанию. В кабинете ничего не изменилось, попробуйте ещё раз" }; }
  revalidatePath("/", "layout");
  return { ok: "Кампания загружена" };
}

// ───────── Игра: владелец персонажа или Мастер ─────────

const call = (sql: string, params: unknown[], ok?: string) => run((t) => t.q(sql, params), ok);
const note = (s: string) => s.trim().slice(0, 200);

export async function changeHp(id: string, delta: number, why = "") {
  return call("select portal.change_hp($1, $2, $3)", [id, delta, note(why) || (delta < 0 ? "Урон" : "Лечение")]);
}
export async function payHp(rule: string, name: string) {
  return call("select portal.pay_hp($1, $2)", [rule, name], "Хиты списаны");
}
export async function setTempHp(id: string, value: number, why = "") {
  return call("select portal.set_temp_hp($1, $2, $3)", [id, value, note(why) || "Временные хиты"]);
}
export async function setDeathSaves(id: string, success: number, fail: number) {
  return call("select portal.set_death_saves($1, $2, $3)", [id, success, fail]);
}
export async function setInspiration(id: string, on: boolean) {
  return call("select portal.set_inspiration($1, $2)", [id, on]);
}
export async function useResource(id: string, delta: number, why = "") {
  return call("select portal.use_resource($1, $2, $3)", [id, delta, note(why) || (delta > 0 ? "Потрачено" : "Возвращено")]);
}
export async function useItem(id: string, why = "") {
  return call("select portal.use_item($1, 1, $2)", [id, note(why) || "Использовано"]);
}
export async function setCondition(id: string, key: string, on: boolean, level: number | null = null) {
  return call("select portal.set_condition($1, $2, $3, $4)", [id, key, on, level]);
}
export async function shortRest(_: State, form: FormData) {
  return call("select portal.short_rest($1, $2, $3)", [str(form, "id"), Number(str(form, "dice") || 0), Number(str(form, "rolled") || 0)], "Короткий отдых завершён");
}
export async function longRest(id: string) {
  return call("select portal.long_rest($1)", [id], "Продолжительный отдых завершён");
}
export async function saveNote(_: State, form: FormData) {
  return call("select portal.save_note($1, $2)", [str(form, "id"), String(form.get("body") ?? "")], "Заметка сохранена");
}
export async function sendRequest(_: State, form: FormData) {
  const kind = str(form, "kind") === "level_up" ? "level_up" : "change";
  const field = str(form, "field");
  if (kind === "change" && !Object.hasOwn(REQUEST_FIELDS, field)) return { error: "Выберите, что изменить" };
  return call("select portal.request_change($1, $2, $3, $4, $5)", [str(form, "id"), kind, field || null, str(form, "value") || null, str(form, "message")], "Запрос отправлен Мастеру");
}
export async function cancelRequest(id: string) {
  return call("select portal.cancel_request($1)", [id], "Запрос отменён");
}

// ───────── Мастер ─────────

async function attachImage(t: Tx, form: FormData, title: string, row: Record<string, unknown>, column: string, key = "image") {
  const image = await parseImage(form, key);
  if (image) row[column] = (await insert(t, "media", { title, ...image })).id;
  else if (form.get(`remove_${key}`) === "on") row[column] = null;
}

/** Характеристики NPC: отделяем от колонок portal.npcs и проверяем строки навыков и спасбросков. */
function takeNpcStats(row: Record<string, unknown>): Record<string, unknown> {
  const stats: Record<string, unknown> = {};
  for (const k of NPC_STAT_KEYS) { stats[k] = row[k]; delete row[k]; }
  for (const [k, title] of [["saves", "Спасброски"], ["skills", "Навыки"]] as const) {
    const bad = parseBonuses(String(stats[k] ?? "")).bad;
    if (bad.length) throw new UserError(`«${title}»: пишите так: Ловкость +5. Не поняли строку «${bad[0]}»`);
  }
  return stats;
}

/** Текст навыков и спасбросков хранится как есть, поэтому здесь без приведения к jsonb (см. JSONB выше). */
async function saveNpcStats(t: Tx, npcId: string, stats: Record<string, unknown>) {
  const keys = Object.keys(stats);
  await t.q(
    `insert into portal.npc_stats (npc_id, ${keys.join(", ")}) values ($1, ${keys.map((_, i) => `$${i + 2}`).join(", ")})
     on conflict (npc_id) do update set ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}`,
    [npcId, ...keys.map((k) => stats[k])],
  );
}

export async function saveRow(_: State, form: FormData): Promise<State> {
  const entity = str(form, "entity") as Entity, heroId = str(form, "hero_id");
  let id = str(form, "row_id");
  if (!Object.hasOwn(ENTITIES, entity)) return { error: "Неизвестный раздел" };
  const def = ENTITIES[entity];
  return asGm(async (t) => {
    const row = parseFields(def.fields, form);
    const npcStats = entity === "npcs" ? takeNpcStats(row) : null;
    if (entity === "foes") {
      // Новый противник открывается с полными хитами; при уменьшении максимума текущие хиты не выше максимума
      if (id) row.hp_current = Math.min(Number((await t.q("select hp_current from portal.foes where id = $1", [id]))[0]?.hp_current ?? 0), Number(row.hp_max));
      else row.hp_current = row.hp_max;
    }
    if (entity === "resources") {
      if (id) row.used = Math.min(Number(row.max), (await t.q("select used from portal.resources where id = $1", [id]))[0]?.used ?? 0);
      if (row.kind === "pool") row.slot_level = null;
      else if (row.slot_level === null) throw new UserError("Укажите круг ячеек");
    }
    if (def.fields.some((f) => f.type === "image")) await attachImage(t, form, String(row.title ?? row.name ?? "Кадр комикса"), row, "media_id");
    if (id) await update(t, entity, "id", id, row);
    else {
      if (def.perHero) row.character_id = heroId || null;
      if (entity === "comic_panels") row.comic_id = str(form, "comic_id");
      id = (await insert(t, entity, row)).id;
    }
    if (npcStats) await saveNpcStats(t, id, npcStats);
  }, id ? "Сохранено" : "Добавлено");
}

/** Показать запись всей партии или снова спрятать. */
export async function setShown(entity: "campaign_entries" | "quests" | "npcs" | "comics", id: string, shown: boolean, hero?: string): Promise<State> {
  if (!["campaign_entries", "quests", "npcs", "comics"].includes(entity)) return { error: "Неизвестный раздел" };
  return asGm(async (t) => {
    const one = shown === true && typeof hero === "string" ? hero : null;
    await reason(t, one ? "Показано одному герою" : shown ? "Показано партии" : "Скрыто от игроков");
    await update(t, entity, "id", id, { visibility: one ? "character" : shown === true ? "party" : "gm", character_id: one });
  });
}

export async function deleteRow(entity: Entity, id: string): Promise<State> {
  if (!Object.hasOwn(ENTITIES, entity)) return { error: "Неизвестный раздел" };
  return asGm((t) => t.q(`delete from portal.${entity} where id = $1`, [id]), "Удалено");
}

export async function moveItem(_: State, form: FormData) {
  return asGm(async (t) => {
    await reason(t, "Предмет передан");
    await update(t, "inventory", "id", str(form, "row_id"), { character_id: str(form, "to") || null, equipped: false });
  }, "Предмет передан");
}

export async function saveHero(_: State, form: FormData) {
  return asGm(async (t) => {
    const id = str(form, "id");
    await reason(t, "Правка листа");
    const row = parseFields(HERO_FIELDS, form);
    await attachImage(t, form, String(row.name), row, "portrait_media_id");
    await attachImage(t, form, String(row.name), row, "art_media_id", "art");
    await update(t, "characters", "id", id, row);
    const stats = parseFields(STAT_FIELDS, form);
    // Текущие хиты в форме не правим: пока Мастер печатал, игрок мог их изменить
    const [now] = await t.q("select hp_current from portal.character_stats where character_id = $1 for update", [id]);
    stats.hp_current = stats.hp_max === null ? null : Math.min(now?.hp_current ?? Infinity, Number(stats.hp_max));
    stats.saves = JSON.stringify(ABILITY_KEYS.filter((k) => form.get(`save_${k}`) === "on"));
    stats.skills = JSON.stringify(Object.fromEntries(SKILL_KEYS.map((k) => [k, str(form, `skill_${k}`)]).filter(([, v]) => v === "prof" || v === "expert")));
    await update(t, "character_stats", "character_id", id, stats);
  });
}

/** Что уже есть на листе: заклинания и умения, чтобы не предлагать их второй раз. */
async function heroNames(t: Tx, id: string) {
  const spells = (await t.q<{ name: string }>("select name from portal.spells where character_id = $1", [id])).map((x) => x.name);
  const features = (await t.q<{ name: string }>("select name from portal.features where character_id = $1", [id])).map((x) => x.name);
  return { spells, features };
}

/** Герой для повышения, строка заблокирована до конца действия. */
async function levelHero(t: Tx, where: string, params: unknown[]) {
  const [c] = await t.q(`select c.*, s.con, s.hit_die, s.hp_max, s.hp_current from portal.characters c join portal.character_stats s on s.character_id = c.id where ${where} for update of c`, params);
  if (!c) throw new UserError("Персонаж не найден");
  return c;
}

/** Характеристики из формы или заявки: только выросшие, от 1 до 30. */
function cleanAsi(raw: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of ABILITY_KEYS) {
    const v = raw[k];
    if (v === undefined || v === null || v === "") continue;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 1 || n > 30) throw new UserError("Характеристика должна быть от 1 до 30");
    out[k] = n;
  }
  return out;
}

async function spellDuplicates(t: Tx, id: string, learn: string[] = []) {
  if (!learn.length) return;
  const have = (await t.q<{ name: string }>("select name from portal.spells where character_id = $1", [id])).map((x) => x.name);
  const dup = learn.find((n) => have.includes(n));
  if (dup) throw new UserError(`«${dup}» уже есть в листе`);
}

/** Выбор с формы повышения (Мастер): подкласс, варианты, заклинания, инфузии. */
function picksFrom(form: FormData, up: LevelUp): Picks {
  const options: Record<string, string> = {};
  up.options.forEach((_, i) => { const v = str(form, `option_${i}`); if (v !== "") options[String(i)] = v; });
  return { subclass: str(form, "subclass") || undefined, options, learn: form.getAll("learn").map(String).filter(Boolean), infusions: form.getAll("infusion").map(String).filter(Boolean) };
}

type LevelWrite = {
  subclass: string | null; picks: Picks; hpGain: number | null; asi: Record<string, number>;
  /** Индексы умений и ячеек, которые добавляем на лист. */
  features: number[]; pools: number[];
  /** Ответы на «Нужно выбрать» по индексу. */
  choices: Record<string, string>; comment: string; requestId?: string;
};

/** Одна запись повышения: уровень, хиты, характеристики, умения, заклинания, инфузии, ячейки, закрытие заявки. */
async function writeLevel(t: Tx, c: any, up: LevelUp, w: LevelWrite) {
  await reason(t, `Повышение до ${up.to}-го уровня`);
  const char: Record<string, unknown> = { level: up.to };
  if (w.subclass) char.subclass = w.subclass.slice(0, 100);
  await update(t, "characters", "id", c.id, char);

  const stats: Record<string, unknown> = { prof_bonus: up.prof, ...w.asi };
  if (c.hp_max !== null) {
    if (w.hpGain === null || w.hpGain < 1) throw new UserError("Укажите прирост хитов: не меньше 1");
    stats.hp_max = c.hp_max + w.hpGain;
    stats.hp_current = c.hp_current + w.hpGain;
  }
  await update(t, "character_stats", "character_id", c.id, stats);

  for (const i of w.features) {
    const f = up.features[i];
    if (f) await insert(t, "features", { character_id: c.id, name: f.name, body: f.body, level: up.to, origin: "class" });
  }
  for (const [i, g] of up.options.entries()) {
    const v = w.picks.options?.[String(i)];
    const opt = v === undefined ? undefined : g.options[Number(v)];
    await insert(t, "features", { character_id: c.id, name: opt ? `${g.label}: ${opt.name}` : g.label, body: opt ? opt.body : "Выбор ещё не сделан", level: up.to, origin: "class", confirmed: !!opt, sort: 40 + i });
  }
  for (const n of w.picks.learn ?? []) {
    const def = spellDef(n);
    await insert(t, "spells", { character_id: c.id, name: n, level: up.learn!.level, body: def?.body ?? "", confirmed: true });
  }
  for (const n of w.picks.infusions ?? []) {
    const def = infusionDef(n);
    await insert(t, "features", { character_id: c.id, name: `Инфузия: ${n}`, body: def?.body ?? "", level: up.to, origin: "class", confirmed: true, sort: 45 });
  }
  for (const [i, choice] of up.choices.entries()) {
    const picked = (w.choices[String(i)] ?? "").slice(0, 500);
    await insert(t, "features", { character_id: c.id, name: choice, body: picked || "Выбор ещё не сделан", level: up.to, origin: "class", confirmed: !!picked, sort: 50 + i });
  }
  for (const i of w.pools) {
    const p = up.pools[i];
    if (!p) continue;
    const [old] = await t.q("select id from portal.resources where character_id = $1 and (name = $2 or (kind = 'slot' and slot_level = $3::int))", [c.id, p.name, p.slotLevel]);
    if (old) await update(t, "resources", "id", old.id, { max: p.max });
    else await insert(t, "resources", { character_id: c.id, name: p.name, max: p.max, recharge: p.recharge, kind: p.slotLevel ? "slot" : "pool", slot_level: p.slotLevel });
  }
  await t.q("update portal.change_requests set status = 'approved', gm_comment = $2, resolved_by = portal.uid(), resolved_at = now() where character_id = $1 and kind = 'level_up' and status = 'pending' and ($3::uuid is null or id = $3::uuid)", [c.id, w.comment, w.requestId ?? null]);
}

export async function applyLevelUp(_: State, form: FormData): Promise<State> {
  const slug = str(form, "slug");
  const res = await asGm(async (t) => {
    const c = await levelHero(t, "c.slug = $1", [slug]);
    if (c.level !== Number(str(form, "from"))) throw new UserError("Уровень уже изменился: обновите страницу");
    if (c.level >= 20) throw new UserError("Это максимальный уровень");
    const subclass = str(form, "subclass") || null;
    const up = proposeLevelUp({ ...c, subclass: subclass ?? c.subclass, ...(await heroNames(t, c.id)) } as any);
    const picks = picksFrom(form, up);
    const bad = pickErrors(up, picks, subclass);
    if (bad) throw new UserError(bad);
    await spellDuplicates(t, c.id, picks.learn);
    const gain = str(form, "hp_gain");
    await writeLevel(t, c, up, {
      subclass, picks, hpGain: /^\d{1,3}$/.test(gain) ? Number(gain) : null,
      asi: cleanAsi(Object.fromEntries(ABILITY_KEYS.map((k) => [k, str(form, `new_${k}`)]))),
      features: up.features.map((_, i) => i).filter((i) => form.get(`feature_${i}`) === "on"),
      pools: up.pools.map((_, i) => i).filter((i) => form.get(`pool_${i}`) === "on"),
      choices: Object.fromEntries(up.choices.map((_, i) => [String(i), str(form, `choice_${i}`)])),
      comment: str(form, "comment"),
    });
  });
  if (res?.ok) redirect(`${await base()}/hero/${slug}`);
  return res;
}

/** Игрок отправляет выбор на повышение. Лист не меняется, пока Мастер не подтвердит. */
export async function requestLevelUp(_: State, form: FormData): Promise<State> {
  const id = str(form, "id");
  return run(async (t) => {
    const c = await levelHero(t, "c.id = $1::uuid", [id]);
    if (c.level >= 20) throw new UserError("Это максимальный уровень");
    const subclass = str(form, "subclass") || null;
    const up = proposeLevelUp({ ...c, subclass: subclass ?? c.subclass, ...(await heroNames(t, c.id)) } as any);
    const picks: Picks = { subclass: subclass ?? undefined, options: {}, learn: form.getAll("learn").map(String).filter(Boolean), infusions: form.getAll("infusion").map(String).filter(Boolean) };
    up.options.forEach((_, i) => { const v = str(form, `option_${i}`); if (v !== "") picks.options![String(i)] = v; });
    const bad = pickErrors(up, picks, subclass);
    if (bad) throw new UserError(bad);
    // Мастер подтверждает одной кнопкой, поэтому выбор «Нужно выбрать» игрок заполняет сам.
    const choices: Record<string, string> = {};
    for (const [i, name] of up.choices.entries()) {
      const v = str(form, `choice_${i}`);
      if (!v) throw new UserError(`Заполните: ${name}`);
      if (v.length > 500) throw new UserError("Слишком длинный ответ: до 500 символов");
      choices[String(i)] = v;
    }
    const asi = cleanAsi(Object.fromEntries(ABILITY_KEYS.map((k) => [k, str(form, `new_${k}`)])));
    await spellDuplicates(t, c.id, picks.learn);
    const payload = { from: c.level, subclass, options: picks.options, learn: picks.learn, infusions: picks.infusions, choices, asi };
    await t.q("select portal.request_level_up($1::uuid, $2::jsonb, $3)", [id, JSON.stringify(payload), str(form, "message")]);
  }, "Запрос отправлен Мастеру");
}

/** Одобрение заявки на повышение: всё из заявки, прирост хитов по среднему. Правки можно внести на странице повышения до одобрения. */
async function approveLevelUp(t: Tx, id: string, comment: string) {
  const [r] = await t.q<{ id: string; character_id: string; picks: Record<string, any> | null }>("select id, character_id, picks from portal.change_requests where id = $1 and kind = 'level_up' and status = 'pending' for update", [id]);
  if (!r) throw new UserError("Запрос уже закрыт");
  const c = await levelHero(t, "c.id = $1::uuid", [r.character_id]);
  const p = r.picks ?? {};
  if (c.level !== p.from) throw new UserError("Уровень уже изменился: отклоните запрос, и игрок отправит новый");
  if (c.level >= 20) throw new UserError("Это максимальный уровень");
  const subclass: string | null = p.subclass ?? null;
  const up = proposeLevelUp({ ...c, subclass: subclass ?? c.subclass, ...(await heroNames(t, c.id)) } as any);
  const picks: Picks = { subclass: subclass ?? undefined, options: p.options ?? {}, learn: p.learn ?? [], infusions: p.infusions ?? [] };
  const bad = pickErrors(up, picks, subclass);
  if (bad) throw new UserError(bad);
  if (up.choices.some((_, i) => !p.choices?.[String(i)])) throw new UserError("Игрок не заполнил выбор в заявке: отклоните и попросите заполнить");
  if (up.hpGain === null && c.hp_max !== null) throw new UserError("Не указаны Телосложение или кость хитов: откройте повышение и впишите прирост хитов");
  await spellDuplicates(t, c.id, picks.learn);
  await writeLevel(t, c, up, {
    subclass, picks, hpGain: up.hpGain, asi: cleanAsi(p.asi ?? {}),
    features: up.features.map((_, i) => i), pools: up.pools.map((_, i) => i),
    choices: p.choices ?? {}, comment, requestId: id,
  });
}

export async function resolveRequest(_: State, form: FormData) {
  const approve = str(form, "decision") === "approve";
  return asGm(async (t) => {
    const id = str(form, "id"), comment = str(form, "comment");
    const [kind] = await t.q<{ kind: string }>("select kind from portal.change_requests where id = $1", [id]);
    if (approve && kind?.kind === "level_up") return approveLevelUp(t, id, comment);
    const [r] = await t.q(
      "update portal.change_requests set status = $2, gm_comment = $3, resolved_by = portal.uid(), resolved_at = now() where id = $1 and status = 'pending' returning *",
      [id, approve ? "approved" : "rejected", comment]);
    if (!r) throw new UserError("Запрос уже закрыт");
    if (!approve || r.field === "other" || r.kind === "level_up") return;
    await reason(t, "Одобрен запрос игрока");
    if (r.field === "item") return insert(t, "inventory", { character_id: r.character_id, name: r.value });
    if (!Object.hasOwn(REQUEST_FIELDS, r.field)) throw new UserError("Неизвестное поле");
    const n = Number(r.value);
    if (r.field === "hp_max") await t.q("update portal.character_stats set hp_max = $2::int, hp_current = least(coalesce(hp_current, $2::int), $2::int) where character_id = $1", [r.character_id, n]);
    else await update(t, "character_stats", "character_id", r.character_id, { [r.field]: n });
  }, approve ? "Одобрено" : "Отклонено");
}

export async function savePerson(_: State, form: FormData) {
  return asGm(async (t) => {
    const id = str(form, "user_id"), role = str(form, "role"), heroId = str(form, "hero");
    if (!["off", "player", "gm"].includes(role)) throw new UserError("Неизвестная роль");
    await reason(t, "Изменён доступ");
    await update(t, "profiles", "user_id", id, { role, display_name: str(form, "display_name").slice(0, 80) });
    await t.q("update portal.characters set owner_user_id = null where owner_user_id = $1 and id::text <> $2", [id, heroId]);
    if (heroId) await t.q("update portal.characters set owner_user_id = $1 where id = $2 and owner_user_id is distinct from $1", [id, heroId]);
  });
}

export async function addPerson(_: State, form: FormData) {
  return asGm(async (t) => {
    const name = str(form, "display_name").slice(0, 80);
    if (!name) throw new UserError("Напишите имя");
    const { user_id } = await insert(t, "profiles", { display_name: name });
    await insert(t, "links", { user_id, key: newKey() });
  }, "Ссылка создана");
}

/** Старая ссылка сразу перестаёт работать. */
export async function resetLink(userId: string): Promise<State> {
  const me = await requireMember(), key = newKey();
  const res = await asGm((t) => update(t, "links", "user_id", userId, { key }));
  if (res?.ok && me.id === userId) redirect(`/k/${key}/gm/people`);
  return res;
}

export async function saveShares(_: State, form: FormData) {
  return asGm(async (t) => {
    await reason(t, "Что видит партия");
    const row = Object.fromEntries(Object.keys(SHARE_FIELDS).map((k) => [k, form.get(k) === "on"]));
    if (!row.name && Object.values(row).some(Boolean)) throw new UserError("Чтобы открыть остальное, откройте имя");
    await update(t, "character_shares", "character_id", str(form, "id"), row);
  });
}

export async function saveCampaign(_: State, form: FormData) {
  return asGm(async (t) => {
    const title = str(form, "title"), progression = str(form, "progression");
    if (!title) throw new UserError("Укажите название");
    const nextGame = str(form, "next_game");
    if (nextGame && !/^\d{4}-\d{2}-\d{2}$/.test(nextGame)) throw new UserError("Неверная дата");
    await t.q("update portal.campaign set title = $1, subtitle = $2, progression = $3, next_game = $4::date", [title.slice(0, 200), str(form, "subtitle").slice(0, 200), progression === "xp" ? "xp" : "milestone", nextGame || null]);
  });
}

// ───────── Экран для телевизора ─────────

/** Показать на экране героя, NPC, запись или картинку; blank — погасить. Экран сам достаёт только это. */
export async function showOnScreen(kind: string, ref?: string): Promise<State> {
  if (!SCREEN_KINDS.includes(kind)) return { error: "Неизвестный тип" };
  if (kind !== "blank" && !/^[0-9a-f-]{36}$/.test(ref ?? "")) return { error: "Не выбрано, что показать" };
  return asGm((t) => t.q("update portal.screen set kind = $1, ref = $2, updated_at = now() where id", [kind, kind === "blank" ? null : ref]), kind === "blank" ? "Экран погашен" : "Показано на экране");
}

/** Новая ссылка для телевизора. Экранов может быть несколько (например, два телевизора). */
export async function addScreen(): Promise<State> {
  return asGm(async (t) => {
    const { user_id } = await insert(t, "profiles", { display_name: "Экран", role: "screen" });
    await insert(t, "links", { user_id, key: newKey() });
  }, "Ссылка для экрана создана");
}

/** Закрыть ссылку экрана: она перестаёт открываться. */
export async function closeScreen(userId: string): Promise<State> {
  return asGm(async (t) => {
    const [p] = await t.q("select role from portal.profiles where user_id = $1", [userId]);
    if (p?.role !== "screen") throw new UserError("Это не ссылка для экрана");
    await update(t, "profiles", "user_id", userId, { role: "off" });
  }, "Ссылка закрыта");
}

// ───────── Бой: только Мастер, правила проверяет база (функции battle_*) ─────────

const UUID = /^[0-9a-f-]{36}$/;

/** Урон или лечение противнику: хиты не опускаются ниже нуля и не поднимаются выше максимума. */
export async function changeFoeHp(id: string, delta: number): Promise<State> {
  if (!UUID.test(id) || !Number.isInteger(delta) || Math.abs(delta) > 999) return { error: "Неверное значение" };
  return asGm((t) => t.q("update portal.foes set hp_current = greatest(0, least(hp_max, hp_current + $2)) where id = $1", [id, delta]), delta < 0 ? "Урон записан" : "Лечение записано");
}

/** Новое поле или правка названия, размера и карты. */
export async function saveBattle(_: State, form: FormData): Promise<State> {
  const id = str(form, "id"), title = str(form, "title").slice(0, 200);
  const cols = Number(str(form, "cols")), rows = Number(str(form, "rows"));
  if (!title) return { error: "Напишите название поля" };
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 2 || cols > 30 || rows > 30) return { error: "Сетка от 2 до 30 клеток по каждой стороне" };
  if (id && !UUID.test(id)) return { error: "Неизвестное поле" };
  const picked = str(form, "map_media");
  if (picked && !UUID.test(picked)) return { error: "Неизвестная карта" };
  return asGm(async (t) => {
    const row: Record<string, unknown> = { title, cols, rows };
    if (picked) {
      // Карта из Хроники: только картинка, которая уже лежит у записи Хроники
      const [m] = await t.q("select m.id from portal.media m join portal.campaign_entries e on e.media_id = m.id where m.id = $1", [picked]);
      if (!m) throw new UserError("Такой карты нет в Хронике");
      row.media_id = picked;
    }
    await attachImage(t, form, title, row, "media_id");
    if (id) return update(t, "battles", "id", id, row);
    return insert(t, "battles", row);
  }, id ? "Поле сохранено" : "Поле добавлено");
}

/** Центр экрана боя на фишке; tokenId = null — снова середина героев. */
export async function setBattleFocus(battleId: string, tokenId: string | null): Promise<State> {
  if (!UUID.test(battleId) || (tokenId !== null && !UUID.test(tokenId))) return { error: "Неизвестная фишка" };
  return asGm(async (t) => {
    await t.q("select portal.battle_set_focus($1, $2)", [battleId, tokenId]);
  }, tokenId ? "Экран центрирован" : "Центр — середина героев");
}

/** «Вся карта» на экране: поле целиком, или вернуться к кадру фокуса. */
export async function setBattleShowAll(battleId: string, all: boolean): Promise<State> {
  if (!UUID.test(battleId)) return { error: "Неизвестное поле" };
  return asGm(async (t) => {
    await t.q("select portal.battle_set_show_all($1, $2)", [battleId, all]);
  }, all ? "На экране вся карта" : "Экран — по фокусу");
}

/** Удалить поле вместе с фишками. Если оно на экране, экран гаснет. */
export async function deleteBattle(id: string): Promise<State> {
  if (!UUID.test(id)) return { error: "Неизвестное поле" };
  return asGm(async (t) => {
    await t.q("update portal.screen set kind = 'blank', ref = null where kind = 'combat' and ref = $1", [id]);
    await t.q("delete from portal.battles where id = $1", [id]);
  }, "Поле удалено");
}

/** Противник из готового списка: карточка с характеристиками из справочника кампании. */
export async function addFoePreset(_: State, form: FormData): Promise<State> {
  const p = presetByName(str(form, "preset"));
  if (!p) return { error: "Нет такого противника" };
  return asGm(async (t) => {
    await insert(t, "foes", presetRow(p));
  }, "Противник добавлен");
}

/** Поставить фишку на первую свободную клетку. who: hero:<id>, npc:<id> или foe. */
/** Выставить существо на стол или убрать со стола. Карточка не меняется и не удаляется. */
export async function setOnTable(kind: "foe" | "npc", id: string, on: boolean): Promise<State> {
  if (!UUID.test(id)) return { error: "Карточка не найдена" };
  return asGm(async (t) => {
    const [r] = await t.q(`update portal.${kind === "foe" ? "foes" : "npcs"} set on_table = $2 where id = $1 returning id`, [id, on]);
    if (!r) throw new UserError("Карточка не найдена");
  }, on ? "Выставлено на стол" : "Убрано со стола");
}

export async function addBattleToken(_: State, form: FormData): Promise<State> {
  const battle = str(form, "battle_id"), [pick, ref = ""] = str(form, "who").split(":");
  const side = str(form, "side") === "party" ? "party" : "foe";
  // Готовый противник из списка: имя берём с сервера, а не из формы
  const preset = pick === "preset" ? presetByName(ref) : null;
  const kind = preset ? "foe" : pick;
  const label = preset ? preset.name : str(form, "label").slice(0, 80);
  if (!UUID.test(battle)) return { error: "Сначала выберите поле" };
  if (pick === "preset" && !preset) return { error: "Нет такого противника" };
  if (!["hero", "npc", "foe"].includes(kind)) return { error: "Выберите, кто это" };
  if (kind !== "foe" && !UUID.test(ref)) return { error: "Выберите героя или NPC" };
  if (kind === "foe" && !label) return { error: "Напишите имя противника" };
  return asGm(async (t) => {
    const [r] = await t.q("select portal.battle_add_token($1, $2, $3, $4, $5) as id", [battle, side, kind === "hero" ? ref : null, kind === "npc" ? ref : null, label]);
    if (preset) {
      // Карточка создаётся вместе с фишкой: хиты и атаки видны Мастеру на поле
      // Противник с поля сразу на столе Мастера
      const foe = await insert(t, "foes", { ...presetRow(preset), on_table: true });
      await t.q("update portal.battle_tokens set foe_id = $2 where id = $1", [r.id, foe.id]);
    }
    const image = await parseImage(form, "token_image");
    if (image) {
      const m = await insert(t, "media", { title: label || "Фишка", ...image });
      await t.q("update portal.battle_tokens set media_id = $2 where id = $1", [r.id, m.id]);
    }
  }, "Фишка поставлена");
}

export async function moveBattleToken(id: string, x: number, y: number): Promise<State> {
  if (!UUID.test(id)) return { error: "Фишка не найдена" };
  return call("select portal.battle_move($1, $2, $3)", [id, x, y]);
}

/** Кого атакует фишка. target null — снять цель. */
export async function setBattleTarget(id: string, target: string | null): Promise<State> {
  if (!UUID.test(id) || (target !== null && !UUID.test(target))) return { error: "Фишка не найдена" };
  return call("select portal.battle_set_target($1, $2)", [id, target]);
}

export async function removeBattleToken(id: string): Promise<State> {
  if (!UUID.test(id)) return { error: "Фишка не найдена" };
  return asGm((t) => t.q("delete from portal.battle_tokens where id = $1", [id]), "Фишка убрана с поля");
}

export async function revertBatch(batch: string) {
  if (!/^\d+$/.test(batch)) return { error: "Неизвестное изменение" };
  return asGm((t) => t.q("select portal.revert_batch($1::text::bigint)", [batch]), "Изменение отменено");
}
