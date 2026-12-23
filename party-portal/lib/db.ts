import path from "node:path";
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";

export type Row = Record<string, any>;
export type Tx = { q<T = Row>(text: string, params?: unknown[]): Promise<T[]> };
export type Db = {
  /** Транзакция от имени пользователя: права проверяет Postgres (RLS). */
  asUser<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
  /** Служебное подключение: только миграции, начальная загрузка и поиск человека по ключу ссылки. */
  asOwner<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  exec(sql: string): Promise<void>;
  close(): Promise<void>;
};

const root = process.cwd();
const migrationsDir = path.join(/*turbopackIgnore: true*/ root, "migrations");

export function migrations() {
  return readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()
    .map((name) => ({ name, sql: readFileSync(path.join(migrationsDir, name), "utf8") }));
}

/** Postgres по сети: Supabase, Neon или любой свой сервер. */
export async function connect(url: string): Promise<Db> {
  const { default: postgres } = await import("postgres");
  // Neon дописывает channel_binding, драйвер принял бы его за настройку сервера и не подключился
  const u = new URL(url); u.searchParams.delete("channel_binding"); url = u.href;
  // prepare: false нужен для transaction pooler
  const sql = postgres(url, { prepare: false, max: 5, idle_timeout: 20, onnotice: () => {} });
  const wrap = (t: { unsafe: (s: string, p?: any[]) => any }): Tx => ({ q: async (text, params) => [...(await t.unsafe(text, params as any[]))] as any });
  return {
    asUser: (userId, fn) => sql.begin(async (t) => {
      await t.unsafe("select set_config('portal.user', $1, true)", [userId]);
      await t.unsafe("set local role portal_user");
      return fn(wrap(t));
    }) as Promise<any>,
    asOwner: (fn) => sql.begin((t) => fn(wrap(t))) as Promise<any>,
    exec: async (text) => { await sql.unsafe(text); },
    close: () => sql.end(),
  };
}

/** Встроенный Postgres (PGlite) для демо и тестов: те же миграции и та же RLS. */
export async function embedded(dataDir?: string): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dataDir) mkdirSync(path.dirname(dataDir), { recursive: true });
  const pg = await PGlite.create(dataDir ?? "memory://");
  const wrap = (t: { query: (s: string, p?: any[]) => Promise<{ rows: any[] }> }): Tx => ({ q: async (text, params) => (await t.query(text, params as any[])).rows });
  return {
    asUser: (userId, fn) => pg.transaction(async (t) => {
      await t.query("select set_config('portal.user', $1, true)", [userId]);
      await t.query("set local role portal_user");
      return fn(wrap(t));
    }) as Promise<any>,
    asOwner: (fn) => pg.transaction((t) => fn(wrap(t))) as Promise<any>,
    exec: async (text) => { await pg.exec(text); },
    close: () => pg.close(),
  };
}

export async function migrate(db: Db): Promise<string[]> {
  await db.exec("create table if not exists public.portal_migrations (name text primary key, at timestamptz not null default now()); alter table public.portal_migrations enable row level security;");
  const done = new Set((await db.asOwner((t) => t.q<{ name: string }>("select name from public.portal_migrations"))).map((r) => r.name));
  const applied: string[] = [];
  for (const m of migrations()) {
    if (done.has(m.name)) continue;
    // Одна строка запроса — одна неявная транзакция: миграция и отметка применяются вместе
    await db.exec(`${m.sql}\n;insert into public.portal_migrations (name) values ('${m.name.replaceAll("'", "''")}');`);
    applied.push(m.name);
  }
  return applied;
}

export type Mode = "demo" | "production" | "unconfigured";
export function mode(): Mode {
  if (process.env.PORTAL_MODE === "demo") {
    if (process.env.DATABASE_URL || process.env.VERCEL) throw new Error("PORTAL_MODE=demo нельзя включать вместе с DATABASE_URL или на хостинге: в этом режиме главная страница показывает все ссылки");
    return "demo";
  }
  return process.env.DATABASE_URL ? "production" : "unconfigured";
}

export function seedFile() {
  if (process.env.PORTAL_SEED) return path.resolve(/*turbopackIgnore: true*/ root, process.env.PORTAL_SEED);
  const own = path.join(/*turbopackIgnore: true*/ root, "private/campaign.json");
  return existsSync(own) ? own : path.join(/*turbopackIgnore: true*/ root, "demo/campaign.json");
}

const g = globalThis as { __portalDb?: Promise<Db> };
export function getDb(): Promise<Db> {
  g.__portalDb ??= (async () => {
    if (mode() === "production") return connect(process.env.DATABASE_URL!);
    if (mode() === "unconfigured") throw new Error("Кабинет не настроен: см. README.md");
    const { fromFile, seed } = await import("./seed");
    const db = await embedded(path.resolve(/*turbopackIgnore: true*/ root, process.env.PORTAL_DATA ?? ".data/portal"));
    await migrate(db);
    if (!(await db.asOwner((t) => t.q("select 1 from portal.campaign"))).length) await seed(db, fromFile(seedFile()));
    return db;
  })();
  g.__portalDb.catch(() => { g.__portalDb = undefined; });
  return g.__portalDb;
}
