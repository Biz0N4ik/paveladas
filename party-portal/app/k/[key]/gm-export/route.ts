import { requireGm } from "@/lib/session";
import { getDb } from "@/lib/db";
import { exportBackupJson, exportCampaignBundle } from "@/lib/backup";

// Без картинок и личных ссылок; ?format=campaign — файл, который сразу можно загрузить на новый сайт.
export async function GET(request: Request) {
  const user = await requireGm();
  const db = await getDb();
  const campaign = new URL(request.url).searchParams.get("format") === "campaign";
  const date = new Date().toISOString().slice(0, 10);
  if (campaign) {
    const bytes = await exportCampaignBundle(db, user.id);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="campaign-${date}.campaign"`,
        "Cache-Control": "no-store",
      },
    });
  }
  const data = await exportBackupJson(db, user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="campaign-${date}.json"`, "Cache-Control": "no-store" },
  });
}
