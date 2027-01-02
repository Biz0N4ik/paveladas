// Локальная выгрузка кампании в файл .campaign (тот же формат, что загружает Мастер).
// Подключается к базе напрямую по DATABASE_URL и пишет файл на диск — без HTTP,
// поэтому не ограничен лимитом ответа хостинга (например, 4.5 МБ на Vercel Hobby).
// Запуск: npm run db:export  (нужен .env.local с DATABASE_URL)
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { connect } from "../lib/db";
import { exportCampaign } from "../lib/export";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Нет DATABASE_URL. Скопируйте .env.example в .env.local и заполните строку подключения к базе.");
  process.exit(1);
}

const db = await connect(url);
try {
  const { bytes, name, size } = await exportCampaign(db);
  // Личные материалы не кладём в git: пишем в private/publish, как scripts/bundle.ts
  const outDir = path.resolve("private/publish");
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  const file = path.join(outDir, name);
  writeFileSync(file, bytes);
  console.log(`Готово: ${file} (${(size / 1e6).toFixed(2)} МБ). Загрузите его по ссылке Мастера на новом сайте.`);
} finally {
  await db.close();
}
