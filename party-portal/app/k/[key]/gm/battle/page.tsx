import Link from "@/components/link";
import { ActionForm } from "@/components/forms";
import { BattleBoard, type Battle, type Option } from "@/components/battle";
import type { Piece } from "@/components/board";
import { saveBattle } from "@/app/actions";
import { cardsForTokens, NPC_SELECT, type NpcRow } from "@/lib/creatures";
import type { Foe } from "@/lib/foes";
import { query, requireGm } from "@/lib/session";

const IMAGE = "image/webp,image/jpeg,image/png,image/avif";

export default async function Battles({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await requireGm();
  const wanted = (await searchParams).id ?? "";
  const data = await query(async (t) => {
    const battles = await t.q<Battle>("select id, title, cols, rows, media_id, focus_token, show_all from portal.battles order by sort, title");
    const battle = battles.find((b) => b.id === wanted) ?? battles[0] ?? null;
    const rows = battle ? await t.q<{ id: string; name: string; side: "party" | "foe"; x: number; y: number; media: string | null; target: string | null; hp_current: number | null; hp_max: number | null; foe_id: string | null; npc_id: string | null }>(
      `select t.id, t.side, t.cell_x as x, t.cell_y as y, t.target_id as target, t.foe_id, t.npc_id,
              coalesce(c.name, n.name, nullif(t.label, ''), '?') as name,
              coalesce(t.media_id, c.portrait_media_id, n.media_id) as media,
              coalesce(st.hp_current, f.hp_current) as hp_current, coalesce(st.hp_max, f.hp_max) as hp_max
       from portal.battle_tokens t
       left join portal.characters c on c.id = t.character_id
       left join portal.npcs n on n.id = t.npc_id
       left join portal.character_stats st on st.character_id = t.character_id
       left join portal.foes f on f.id = t.foe_id
       where t.battle_id = $1 order by t.cell_y, t.cell_x`, [battle.id]) : [];
    const [screen] = await t.q<{ kind: string; ref: string | null }>("select kind, ref from portal.screen");
    const maps = await t.q<{ id: string; title: string }>("select e.media_id as id, e.title from portal.campaign_entries e where e.media_id is not null and e.title like '%арта%' order by e.title");
    return {
      battles, battle, rows, screen, maps,
      foes: await t.q<Foe>("select * from portal.foes"),
      npcCards: await t.q<NpcRow>(NPC_SELECT),
      heroes: await t.q<Option>("select id, name from portal.characters order by sort"),
      npcs: await t.q<Option>("select id, name from portal.npcs order by name"),
    };
  });
  const { battles, battle, rows, screen, heroes, npcs, maps, foes, npcCards } = data;
  const cards = cardsForTokens(rows, foes, npcCards);
  const pieces: Piece[] = rows.map((r) => ({ id: r.id, name: r.name, side: r.side, x: r.x, y: r.y, media: r.media, target: r.target, hp: r.hp_max ? { cur: r.hp_current ?? 0, max: r.hp_max } : null }));
  return <>
    <h1 className="page-title">Бой</h1>
    {battles.length > 0 && <nav className="tabs" aria-label="Поля">{battles.map((b) => <Link key={b.id} href={`/gm/battle?id=${b.id}`} aria-current={battle?.id === b.id ? "page" : undefined}>{b.title}</Link>)}</nav>}
    {battle
      ? <section className="battle-page"><BattleBoard battle={battle} pieces={pieces} cards={cards} heroes={heroes} npcs={npcs} onScreen={screen?.kind === "combat" && screen.ref === battle.id} /></section>
      : <section className="sheet"><p className="empty">Поля ещё нет. Добавьте карту ниже: её увидите только вы, пока не покажете на экране.</p></section>}
    <section className="sheet"><h2>Новое поле</h2><p className="soft">Карта и сетка. Сетка по клеткам: фишки стоят строго в клетках.</p>
      <ActionForm action={saveBattle} submit="Добавить поле">
        <label className="field"><span>Название</span><input name="title" maxLength={200} required placeholder="Дорожная засада" /></label>
        <label className="field"><span>Клеток по ширине</span><input name="cols" type="number" min={2} max={30} defaultValue={12} required /></label>
        <label className="field"><span>Клеток по высоте</span><input name="rows" type="number" min={2} max={30} defaultValue={12} required /></label>
        <label className="field field-wide"><span>Карта из Хроники</span>
          <select name="map_media" defaultValue="">
            <option value="">— не выбрано —</option>
            {maps.map((m) => <option key={m.id} value={m.id}>{m.title}</option>)}
          </select>
        </label>
        <label className="field field-wide"><span>Или своя картинка</span><input type="file" name="image" accept={IMAGE} /></label>
      </ActionForm>
    </section>
  </>;
}
