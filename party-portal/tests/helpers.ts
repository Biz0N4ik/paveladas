import path from "node:path";
import { connect, embedded, migrate, type Db } from "../lib/db";
import { GM_ID, playerId, fromFile, seed } from "../lib/seed";

export const GM = GM_ID, MIRA = playerId(1), OKTAV = playerId(2);
export const STRANGER = "00000000-0000-4000-8000-0000000000ff"; // доступ закрыт

/** По умолчанию встроенный Postgres; TEST_DATABASE_URL гоняет те же тесты на настоящем сервере. Нужна пустая база. */
export async function testDb(): Promise<Db> {
  const db = process.env.TEST_DATABASE_URL ? await connect(process.env.TEST_DATABASE_URL) : await embedded();
  if (process.env.TEST_DATABASE_URL) await db.exec("drop schema if exists portal cascade; drop table if exists public.portal_migrations;");
  await migrate(db);
  await seed(db, fromFile(path.resolve("demo/campaign.json")));
  await db.asOwner((t) => t.q("insert into portal.profiles (user_id, display_name, role) values ($1, 'Чужой', 'off')", [STRANGER]));
  return db;
}
