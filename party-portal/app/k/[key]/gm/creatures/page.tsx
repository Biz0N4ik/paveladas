import { addFoePreset, setOnTable } from "@/app/actions";
import { ActButton, ActionForm, Editor } from "@/components/forms";
import { LibraryRow } from "@/components/library";
import { NPC_SELECT, type NpcRow } from "@/lib/creatures";
import { FOE_PRESETS, type Foe } from "@/lib/foes";
import { query, requireGm } from "@/lib/session";

export default async function Creatures() {
  await requireGm();
  const { foes, npcs, heroes } = await query(async (t) => ({
    foes: await t.q<Foe>("select * from portal.foes order by sort, created_at"),
    npcs: await t.q<NpcRow & { visibility: string; character_id: string | null }>(NPC_SELECT),
    heroes: await t.q<{ id: string; name: string }>("select id, name from portal.characters order by sort"),
  }));
  return <>
    <h1 className="page-title">Существа</h1>
    <p className="soft">Все противники и NPC кампании. На главной Мастера видны только те, что стоят на столе. Карточку можно убрать со стола в любой момент: она останется здесь.</p>

    <section className="sheet"><h2>Новый противник</h2>
      <ActionForm action={addFoePreset} submit="Добавить из списка" className="form row">
        <label className="field"><span>Готовый противник<small>Характеристики из справочника кампании и стандартных блоков 5e</small></span>
          <select name="preset">{FOE_PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name} · КД {p.ac} · хитов {p.hp}</option>)}</select></label>
      </ActionForm>
      <p className="soft">Или заполните карточку вручную:</p>
      <Editor entity="foes" />
    </section>

    <section className="sheet"><h2>Новый NPC</h2>
      <Editor entity="npcs" heroes={heroes} />
    </section>

    <h2 className="section-head">Противники</h2>
    {foes.length === 0 && <p className="empty">Противников пока нет. Добавьте готового или заполните карточку вручную.</p>}
    {foes.map((f) => <LibraryRow key={f.id} name={f.name} media={f.media_id} onTable={f.on_table}
      kind={`КД ${f.ac ?? "—"} · хитов ${f.hp_max}`}
      toggle={<ActButton act={setOnTable.bind(null, "foe", f.id, !f.on_table)}>{f.on_table ? "Убрать со стола" : "На стол"}</ActButton>}
      editor={<Editor entity="foes" row={f} />} />)}

    <h2 className="section-head">NPC</h2>
    {npcs.length === 0 && <p className="empty">NPC пока нет. Добавьте первого выше.</p>}
    {npcs.map((n) => <LibraryRow key={n.id} name={n.name} media={n.media_id} onTable={n.on_table}
      kind={[n.role, n.place].filter(Boolean).join(", ") || "NPC"}
      toggle={<ActButton act={setOnTable.bind(null, "npc", n.id, !n.on_table)}>{n.on_table ? "Убрать со стола" : "На стол"}</ActButton>}
      editor={<Editor entity="npcs" heroes={heroes} row={{ ...n, visibility: n.visibility === "character" ? `character:${n.character_id}` : n.visibility }} />} />)}
  </>;
}
