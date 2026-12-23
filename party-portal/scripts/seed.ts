import { connect, seedFile } from "../lib/db";
import { fromFile, seed } from "../lib/seed";
const url = process.env.DATABASE_URL;
if (!url) { console.error("Не задан DATABASE_URL (см. .env.example)"); process.exit(1); }
const file = seedFile();
const db = await connect(url);
try {
  const links = await seed(db, fromFile(file));
  console.log(`Загружено из ${file}.\n\nЛичные ссылки. Допишите перед ними адрес сайта. Первая ваша, никому её не давайте:`);
  for (const l of links) console.log(`${l.name}: ${l.path}`);
} catch (e) { console.error(e instanceof Error ? e.message : e); process.exitCode = 1; } finally { await db.close(); }
