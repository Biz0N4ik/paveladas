import { getDb } from "@/lib/db";
import { currentUser } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await currentUser();
  const none = () => new Response(null, { status: 404 }); // одинаково для «нет» и «нельзя»
  if (!user || !/^[0-9a-f-]{36}$/.test(id)) return none();
  const [m] = await (await getDb()).asUser(user.id, (t) => t.q("select mime, bytes from portal.media where id::text = $1", [id]));
  if (!m) return none();
  return new Response(new Uint8Array(m.bytes), { headers: { "Content-Type": m.mime, "Cache-Control": "private, no-cache", "Content-Security-Policy": "default-src 'none'" } });
}
