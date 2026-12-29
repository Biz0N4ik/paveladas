import Link from "@/components/link";
import { notFound } from "next/navigation";
import { setOnTable } from "@/app/actions";
import { ActButton } from "@/components/forms";
import { CreatureCard } from "@/components/creature";
import { foeCreature, npcCreature, NPC_BY_ID, type NpcRow } from "@/lib/creatures";
import type { Foe } from "@/lib/foes";
import { query, requireGm } from "@/lib/session";

const UUID = /^[0-9a-f-]{36}$/;

/** Полная карточка противника или NPC: та же, что была на главной. Открывается по клику на минимальную карточку. */
export default async function TableCreature({ params }: { params: Promise<{ kind: string; id: string }> }) {
  await requireGm();
  const { kind, id } = await params;
  if ((kind !== "foe" && kind !== "npc") || !UUID.test(id)) notFound();
  const row = await query(async (t) => kind === "foe"
    ? (await t.q<Foe>("select * from portal.foes where id = $1", [id]))[0]
    : (await t.q<NpcRow>(NPC_BY_ID, [id]))[0]);
  if (!row) notFound();
  const c = kind === "foe" ? foeCreature(row as Foe) : npcCreature(row as NpcRow);
  const onTable = row.on_table;
  return <>
    <h1 className="page-title">{kind === "foe" ? "Противник" : "NPC"}</h1>
    <p className="under"><Link href="/gm">К столу</Link> · <Link href="/gm/creatures">Библиотека существ</Link></p>
    <CreatureCard c={c} action={<ActButton act={setOnTable.bind(null, kind, id, !onTable)}>{onTable ? "Убрать со стола" : "Выставить на стол"}</ActButton>} />
  </>;
}
