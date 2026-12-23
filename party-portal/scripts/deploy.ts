// Шаг сборки на хостинге: готовит базу и печатает ссылку Мастера. Повторный запуск ничего не портит.
import { connect, migrate, seedFile } from "../lib/db";
import { seed } from "../lib/seed";

const url = process.env.DATABASE_URL;
if (!url) console.log("База ещё не подключена: сайт соберётся, но попросит DATABASE_URL.");
else if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") console.log("Пробная сборка: базу не трогаем.");
else {
  const db = await connect(url);
  try {
    const done = await migrate(db);
    if (done.length) console.log(`Обновления базы: ${done.join(", ")}`);
    if (!(await db.asOwner((t) => t.q("select 1 from portal.campaign"))).length) { await seed(db, seedFile()); console.log("Кампания загружена."); }
    const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
    const gm = await db.asOwner((t) => t.q("select key from portal.links join portal.profiles using (user_id) where role = 'gm'"));
    for (const l of gm) console.log(`ССЫЛКА МАСТЕРА, никому не давайте: ${site ? `https://${site}` : ""}/k/${l.key}`);
  } finally { await db.close(); }
}
