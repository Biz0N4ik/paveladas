import { exportCampaign } from "@/lib/export";
import { requireGm } from "@/lib/session";
import { getDb } from "@/lib/db";

// Выгрузка кампании в формате файла кампании (.campaign): gzipped-бандл { campaign, files }.
// Это тот же формат, что загружает Мастер, поэтому файл можно загрузить на другом сайте
// (например, после переезда на CloudVPS). Внутри — герои, хроника, тайны и картинки.
export async function GET(request: Request) {
  await requireGm();
  const url = new URL(request.url);
  // ?name=... позволяет задать имя файла, иначе подбираем из названия кампании и даты
  const { bytes, name, size } = await exportCampaign(await getDb());
  const downloadName = url.searchParams.get("name")?.replace(/[^\p{L}\p{N}._-]+/gu, "-") || name;
  return new Response(bytes as unknown as BodyInit, {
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
