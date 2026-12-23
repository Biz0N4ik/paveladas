import { connect, migrate } from "../lib/db";
const url = process.env.DATABASE_URL;
if (!url) { console.error("Не задан DATABASE_URL (см. .env.example)"); process.exit(1); }
const db = await connect(url);
try {
  const done = await migrate(db);
  console.log(done.length ? `Применено: ${done.join(", ")}` : "База уже обновлена");
} finally { await db.close(); }
