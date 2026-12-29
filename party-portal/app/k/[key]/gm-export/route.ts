import { requireGm } from "@/lib/session";
import { getDb } from "@/lib/db";

// Резервная копия всей кампании (без картинок и личных ссылок). Только Мастер.
export async function GET() {
  const user = await requireGm();
  const tables = ["campaign", "homebrew_rules", "characters", "character_stats", "attacks", "features", "spells", "resources", "inventory", "conditions", "player_notes", "character_shares", "campaign_entries", "quests", "npcs", "npc_stats", "comics", "comic_panels", "gm_secrets", "change_requests", "foes"];
  const data = await (await getDb()).asUser(user.id, async (t) => {
    const out: Record<string, unknown> = {};
    for (const name of tables) out[name] = await t.q(`select * from portal.${name}`);
    return out;
  });
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify({ exported_at: new Date().toISOString(), ...data }, null, 2), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": `attachment; filename="campaign-${date}.json"`, "Cache-Control": "no-store" },
  });
}
