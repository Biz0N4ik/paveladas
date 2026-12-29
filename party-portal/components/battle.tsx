"use client";
import { useState, useTransition } from "react";
import { addBattleToken, deleteBattle, moveBattleToken, removeBattleToken, saveBattle, setBattleFocus, setBattleShowAll, setBattleTarget, showOnScreen, type State } from "@/app/actions";
import { ActButton, ActionForm, Message } from "@/components/forms";
import { Board, type Piece } from "@/components/board";
import { FOE_PRESETS } from "@/lib/foes";
import type { Creature } from "@/lib/creatures";
import { CreatureCard } from "@/components/creature";

export type Battle = { id: string; title: string; cols: number; rows: number; media_id: string | null; focus_token: string | null; show_all: boolean };
export type Option = { id: string; name: string };
const IMAGE = "image/webp,image/jpeg,image/png,image/avif";

/** Редактор поля для Мастера: выбрать фишку, переставить её клеткой или назначить цель. */
/** cards — полные карточки фишек противников и NPC (ключ — id фишки); у героев и безымянных противников их нет. */
export function BattleBoard({ battle, pieces, cards, heroes, npcs, onScreen }: { battle: Battle; pieces: Piece[]; cards: Record<string, Creature>; heroes: Option[]; npcs: Option[]; onScreen: boolean }) {
  const [sel, setSel] = useState<string | null>(null);
  const [showCard, setShowCard] = useState(false);
  const [aim, setAim] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const chosen = sel ? byId.get(sel) ?? null : null;
  const focusOn = !!chosen && battle.focus_token === chosen.id;
  const card = chosen ? cards[chosen.id] ?? null : null;
  const send = (act: () => Promise<State>) => start(async () => setError((await act())?.error ?? null));

  const onPiece = (id: string) => {
    if (aim && chosen && chosen.id !== id) {
      setAim(false);
      send(() => setBattleTarget(chosen.id, chosen.target === id ? null : id));
      return;
    }
    setAim(false);
    setSel(id === sel ? null : id);
  };
  const onCell = (x: number, y: number) => {
    setAim(false);
    if (!chosen || (chosen.x === x && chosen.y === y)) return;
    send(() => moveBattleToken(chosen.id, x, y));
  };

  const hint = aim && chosen ? `Нажмите фигуру, которую атакует ${chosen.name}. Нажмите ту же фигуру, чтобы снять цель.`
    : chosen ? `Выбрана: ${chosen.name}. Нажмите клетку, чтобы переставить${chosen.target ? `. Сейчас атакует: ${byId.get(chosen.target)?.name ?? "?"}` : ""}.`
    : "Нажмите фигуру, чтобы выбрать её. Затем клетку, чтобы переставить, или «Назначить цель».";

  return <div className="battle-page-inner">
    <section className="sheet battle-top" role="toolbar" aria-label="Действия с полем">
      <button type="button" className={battle.show_all ? "btn btn-main" : "btn"} aria-pressed={battle.show_all} onClick={() => send(() => setBattleShowAll(battle.id, !battle.show_all))}>Вся карта</button>
      <ActButton act={() => showOnScreen("combat", battle.id)} className={onScreen ? "btn btn-main" : "btn"} confirm={onScreen ? undefined : "Точно показать поле на экране?"}>
        {onScreen ? "На экране" : "На экран"}
      </ActButton>
      <button type="button" className={showCard && card ? "btn btn-main" : "btn"} aria-pressed={showCard && !!card} disabled={!card} title={card ? undefined : "У фишки нет карточки: выберите противника или NPC из списка"}
        onClick={() => setShowCard(!showCard)}>Характеристики</button>
      <button type="button" className={aim ? "btn btn-main" : "btn"} aria-pressed={aim} disabled={!chosen} onClick={() => setAim(!aim)}>Выбрать цель</button>
      <button type="button" className={focusOn ? "btn btn-main" : "btn"} aria-pressed={focusOn} disabled={!chosen}
        onClick={() => chosen && send(() => setBattleFocus(battle.id, focusOn ? null : chosen.id))}>
        {focusOn ? "Сбросить центр" : chosen ? `Центр на «${chosen.name}»` : "Центр экрана"}
      </button>
    </section>

    <Board cols={battle.cols} rows={battle.rows} map={battle.media_id} pieces={pieces} selected={sel} onCell={onCell} onPiece={onPiece} label={`Поле: ${battle.title}`} maxVh={82} />
    <p className="battle-hint" aria-live="polite">{hint}</p>
    {chosen && card && showCard && <section className="battle-card" aria-label={`Карточка: ${chosen.name}`}>
      <div className="row"><button type="button" className="btn btn-quiet" onClick={() => setShowCard(false)}>Скрыть карточку</button></div>
      <CreatureCard c={card} />
    </section>}
    <Message state={error ? { error } : null} />

    <section className="sheet battle-below">
      {chosen && <div className="battle-actions">
        {chosen.target && <button type="button" className="btn" onClick={() => send(() => setBattleTarget(chosen.id, null))}>Снять цель</button>}
        <button type="button" className="btn btn-danger" onClick={() => { if (window.confirm(`Убрать «${chosen.name}» с поля?`)) { setSel(null); send(() => removeBattleToken(chosen.id)); } }}>Убрать с поля</button>
      </div>}

      <h2>Фишки на поле</h2>
      {pieces.length
        ? <ul className="plain battle-list">{pieces.map((p) => <li key={p.id}>
            <button type="button" className={`battle-pick${p.id === sel ? " battle-on" : ""}`} aria-pressed={p.id === sel} onClick={() => onPiece(p.id)}>
              <strong>{p.name}</strong> <small className="soft">{p.side === "party" ? "партия" : "противник"}{p.target && byId.get(p.target) ? ` · атакует ${byId.get(p.target)!.name}` : ""}</small>
            </button></li>)}</ul>
        : <p className="empty">На поле пока никого. Добавьте ниже.</p>}

      <details className="give" open={pieces.length === 0}><summary className="link">Поставить фишку</summary>
        <ActionForm action={addBattleToken} submit="Поставить на поле">
          <input type="hidden" name="battle_id" value={battle.id} />
          <label className="field"><span>Кто</span><select name="who" defaultValue="foe">
            {heroes.length > 0 && <optgroup label="Герои">{heroes.map((h) => <option key={h.id} value={`hero:${h.id}`}>{h.name}</option>)}</optgroup>}
            {npcs.length > 0 && <optgroup label="NPC">{npcs.map((n) => <option key={n.id} value={`npc:${n.id}`}>{n.name}</option>)}</optgroup>}
            <optgroup label="Противники">{FOE_PRESETS.map((p) => <option key={p.name} value={`preset:${p.name}`}>{p.name}</option>)}</optgroup>
            <option value="foe">Противник без карточки</option>
          </select></label>
          <label className="field"><span>Имя противника <small>только для безымянных</small></span><input name="label" maxLength={80} placeholder="Гоблин 1" /></label>
          <label className="field"><span>Сторона</span><select name="side" defaultValue="foe"><option value="party">Партия</option><option value="foe">Противники</option></select></label>
          <label className="field field-wide"><span>Картинка фишки <small>необязательно</small></span><input type="file" name="token_image" accept={IMAGE} /></label>
        </ActionForm>
      </details>

      <details className="give"><summary className="link">Настройки поля</summary>
        <ActionForm action={saveBattle} submit="Сохранить поле">
          <input type="hidden" name="id" value={battle.id} />
          <label className="field"><span>Название</span><input name="title" defaultValue={battle.title} maxLength={200} required /></label>
          <label className="field"><span>Клеток по ширине</span><input name="cols" type="number" min={2} max={30} defaultValue={battle.cols} required /></label>
          <label className="field"><span>Клеток по высоте</span><input name="rows" type="number" min={2} max={30} defaultValue={battle.rows} required /></label>
          <label className="field field-wide"><span>Карта поля</span><input type="file" name="image" accept={IMAGE} /></label>
          {battle.media_id && <label className="check"><input type="checkbox" name="remove_image" />Убрать карту</label>}
        </ActionForm>
        <ActButton act={() => deleteBattle(battle.id)} className="btn btn-quiet" confirm="Точно удалить поле и всех фишек?">Удалить поле</ActButton>
      </details>
    </section>
  </div>;
}
