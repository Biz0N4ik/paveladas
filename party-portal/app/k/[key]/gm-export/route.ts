import { exportCampaign } from "@/lib/export";
import { requireGm } from "@/lib/session";
import { getDb } from "@/lib/db";

// Выгрузка кампании в формате файла кампании (.campaign): gzipped-бандл { campaign, files }.
// Это тот же формат, что загружает Мастер, поэтому файл можно загрузить на другом сайте
// (например, после переезда на CloudVPS). Внутри — герои, хроника, тайны и картинки.
//
// Примечание: ответ ограничен лимитом тела функции хостинга (4.5 МБ на Vercel Hobby).
// Если комбайн с картинками получается больше — используйте локальную выгрузку:
// npm run db:export (пишет файл на диск, без HTTP-лимита).
export async function GET(request: Request) {
  await requireGm();
  const url = new URL(request.url);
  let bytes: Buffer;
  let name: string;
  let size: number;
  try {
    ({ bytes, name, size } = await exportCampaign(await getDb()));
  } catch (e) {
    const message = e instanceof Error ? e.message : "Не удалось выгрузить кампанию";
    return new Response(`Не удалось выгрузить кампанию: ${message}`, {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex, nofollow" },
    });
  }
  const downloadName = url.searchParams.get("name")?.replace(/[^\p{L}\p{N}._-]+/gu, "-") || name;
  // Стримимо тело, чтобы не держать весь буфер в памяти и избежать срывов на больших файлах
  const stream = new ReadableStream({ start: (controller) => {
    controller.enqueue(bytes as unknown as Uint8Array);
    controller.close();
  } });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${encodeURIComponent(downloadName)}"`,
      "Content-Length": String(size),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "same-origin",
      "X-Robots-Tag": "noindex, nofollow",
      "Cache-Control": "no-store",
    },
  });
}
