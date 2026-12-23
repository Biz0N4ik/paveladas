"use client";
import { useOptimistic, useState, useTransition } from "react";
import { cancelRequest, changeHp, longRest, payHp, saveNote, sendRequest, setCondition, setDeathSaves, setInspiration, setTempHp, shortRest, useItem as spendItem, useResource as spendResource, type State } from "@/app/actions";
import { REQUEST_FIELDS } from "@/lib/entities";
import { CONDITIONS, RECHARGE } from "@/lib/rules";
import type { Condition, Item, Resource } from "@/lib/queries";
import { ActButton, ActionForm, Message } from "./forms";

type Hp = { cur: number | null; max: number | null; temp: number };

function hit(hp: Hp, delta: number): Hp {
  if (hp.cur === null || hp.max === null) return hp;
  if (delta > 0) return { ...hp, cur: Math.min(hp.max, hp.cur + delta) };
  const soak = Math.min(hp.temp, -delta);
  return { ...hp, temp: hp.temp - soak, cur: Math.max(0, hp.cur + delta + soak) };
}

export function HpPanel({ id, hp, deaths, compact }: { id: string; hp: Hp; deaths: [number, number]; compact?: boolean }) {
  const [shown, apply] = useOptimistic(hp, (h: Hp, a: { delta?: number; temp?: number }) => (a.temp !== undefined ? { ...h, temp: a.temp } : hit(h, a.delta!)));
  const [amount, setAmount] = useState("");
  const [why, setWhy] = useState("");
  const [state, setState] = useState<State>(null);
  const [pending, start] = useTransition();
  const n = Number(amount);
  const valid = Number.isInteger(n) && n > 0 && n < 1000;

  // Поля чистим сразу: пока идёт сохранение, игрок уже может вводить следующее число
  const clear = () => { setAmount(""); setWhy(""); };
  const go = (delta: number) => { clear(); start(async () => { apply({ delta }); setState(await changeHp(id, delta, why)); }); };
  const temp = () => { const v = Number(amount || 0); clear(); start(async () => { apply({ temp: v }); setState(await setTempHp(id, v, why)); }); };

  if (shown.cur === null || shown.max === null) return (
    <div className="hp hp-unknown"><p><strong>Хиты не указаны.</strong> Счётчик заработает, когда Мастер впишет максимум.</p></div>
  );
  const pct = (shown.cur / shown.max) * 100;
  const tone = shown.cur === 0 ? "down" : shown.cur * 2 <= shown.max ? "low" : "ok";
  return (
    <div className={`hp hp-${tone}${compact ? " hp-compact" : ""}`}>
      <div className="hp-top">
        <p className="hp-num" aria-live="polite">{shown.cur}<small> / {shown.max} хитов</small></p>
        {shown.temp > 0 && <p className="hp-temp">+{shown.temp}<small> врем.</small></p>}
        {tone !== "ok" && <p className="hp-word">{tone === "down" ? "Без сознания" : "Меньше половины"}</p>}
      </div>
      <div className="hp-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} />{shown.temp > 0 && <b style={{ width: `${Math.min(100, (shown.temp / shown.max) * 100)}%` }} />}</div>
      <div className="hp-ctl">
        <button className="btn btn-hit" disabled={pending} onClick={() => go(valid ? -n : -1)}>Урон {valid ? n : 1}</button>
        <input inputMode="numeric" aria-label="Сколько хитов" placeholder="число" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        <button className="btn btn-heal" disabled={pending} onClick={() => go(valid ? n : 1)}>Лечение {valid ? n : 1}</button>
      </div>
      {!compact && <div className="hp-more">
        <input aria-label="Причина" placeholder="Причина" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn btn-ghost" disabled={pending || (!valid && shown.temp === 0)} onClick={temp}>{valid ? `Временные: ${n}` : shown.temp ? "Убрать временные" : "Временные"}</button>
      </div>}
      {shown.cur === 0 && <DeathSaves id={id} deaths={deaths} />}
      {state?.error && <Message state={state} />}
    </div>
  );
}

/** Плата текущими хитами: временные не тратятся. */
export function PayHp({ rule, costs }: { rule: string; costs: { name: string; hp: number }[] }) {
  if (!costs.length) return null;
  return <div className="pay" role="group" aria-label="Заплатить хитами">{costs.map((c) =>
    <ActButton key={c.name} act={() => payHp(rule, c.name)} confirm={`Списать ${c.hp}?`}>{`${c.name}: ${c.hp} ${c.hp === 1 ? "хит" : c.hp < 5 ? "хита" : "хитов"}`}</ActButton>)}</div>;
}

function DeathSaves({ id, deaths: [ok, bad] }: { id: string; deaths: [number, number] }) {
  const [pending, start] = useTransition();
  const row = (label: string, value: number, set: (n: number) => void) => (
    <div className="deaths-row"><span>{label}</span>{[1, 2, 3].map((n) => (
      <button key={n} className={`pip${n <= value ? " pip-on" : ""}`} disabled={pending} aria-pressed={n <= value} aria-label={`${label}: ${n}`} onClick={() => set(n === value ? n - 1 : n)} />))}</div>
  );
  return (
    <div className="deaths">
      <strong>{bad >= 3 ? "Три провала" : ok >= 3 ? "Состояние стабильно" : "Спасброски от смерти"}</strong>
      {row("Успехи", ok, (n) => start(async () => { await setDeathSaves(id, n, bad); }))}
      {row("Провалы", bad, (n) => start(async () => { await setDeathSaves(id, ok, n); }))}
    </div>
  );
}

function ResourceRow({ r }: { r: Resource }) {
  const [used, setUsed] = useOptimistic(r.used, (u: number, d: number) => Math.max(0, Math.min(r.max, u + d)));
  const [pending, start] = useTransition();
  const [why, setWhy] = useState("");
  const [state, setState] = useState<State>(null);
  const left = r.max - used;
  const go = (d: number) => { setWhy(""); start(async () => { setUsed(d); setState(await spendResource(r.id, d, why)); }); };
  return (
    <li className="res">
      <div className="res-head"><strong>{r.name}</strong><span>{left} из {r.max}</span></div>
      {r.max <= 12 && <div className="pips" aria-hidden="true">{Array.from({ length: r.max }, (_, i) => <i key={i} className={`pip${i < left ? " pip-on" : ""}`} />)}</div>}
      <small className="soft">Восстановление: {RECHARGE[r.recharge]}{!r.confirmed && ". Не подтверждено"}</small>
      <div className="res-ctl">
        <button className="btn btn-main" disabled={pending || left === 0} onClick={() => go(1)}>Потратить</button>
        <input aria-label={`На что: ${r.name}`} placeholder={r.kind === "slot" ? "Какое заклинание" : "На что"} maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} />
        <button className="btn" disabled={pending || used === 0} onClick={() => go(-1)}>Вернуть</button>
      </div>
      {state?.error && <Message state={state} />}
    </li>
  );
}
export const Resources = ({ list }: { list: Resource[] }) => <ul className="plain">{list.map((r) => <ResourceRow key={r.id} r={r} />)}</ul>;

export function ItemUse({ item }: { item: Pick<Item, "id" | "qty"> }) {
  return <ActButton act={() => spendItem(item.id)} className="btn">{item.qty > 0 ? "Использовать" : "Закончилось"}</ActButton>;
}

export function Conditions({ id, list }: { id: string; list: Condition[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<State>(null);
  const on = new Map(list.map((c) => [c.key, c.level]));
  const set = (key: string, value: boolean, level: number | null = null) => start(async () => setState(await setCondition(id, key, value, level)));
  const ex = on.get("exhaustion");
  return (
    <div className="conds">
      <div className="chips">
        {list.map((c) => <button key={c.key} className="chip chip-on" disabled={pending} onClick={() => set(c.key, false)} aria-label={`Снять: ${CONDITIONS[c.key]}`}>{CONDITIONS[c.key]}{c.level ? ` ${c.level}` : ""} <span aria-hidden="true">×</span></button>)}
        {!list.length && <span className="soft">Состояний нет</span>}
        <button className="chip" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Готово" : "Добавить"}</button>
      </div>
      {open && <div className="chips chips-pick">
        {Object.entries(CONDITIONS).filter(([k]) => k !== "exhaustion" && !on.has(k)).map(([k, l]) => <button key={k} className="chip" disabled={pending} onClick={() => set(k, true)}>{l}</button>)}
        {(ex ?? 0) < 6 && <button className="chip" disabled={pending} onClick={() => set("exhaustion", true, (ex ?? 0) + 1)}>Истощение {(ex ?? 0) + 1}</button>}
      </div>}
      {state?.error && <Message state={state} />}
    </div>
  );
}

export function Rest({ id, dice, die }: { id: string; dice: number; die: number | null }) {
  const [n, setN] = useState(0);
  return (
    <div className="rest">
      <ActionForm action={shortRest} onDone={() => setN(0)} className="rest-short">
        <input type="hidden" name="id" value={id} />
        <h3>Короткий отдых</h3>
        <p className="soft">Костей хитов: {dice}{die ? `, к${die}` : ""}. Телосложение прибавится само.</p>
        <div className="row">
          <label className="field"><span>Потратить костей</span><select name="dice" value={n} onChange={(e) => setN(Number(e.target.value))}>{Array.from({ length: dice + 1 }, (_, i) => <option key={i} value={i}>{i}</option>)}</select></label>
          {n > 0 && <label className="field"><span>Выпало в сумме</span><input name="rolled" inputMode="numeric" required /></label>}
        </div>
        <button className="btn">Отдохнуть 1 час</button>
      </ActionForm>
      <div><h3>Продолжительный отдых</h3><p className="soft">Все хиты, ячейки и половина костей хитов. Временные хиты сгорают.</p>
        <ActButton act={() => longRest(id)} confirm="Точно отдохнуть?">Отдохнуть 8 часов</ActButton></div>
    </div>
  );
}

export function Inspiration({ id, on, gm }: { id: string; on: boolean; gm: boolean }) {
  if (!on && !gm) return null;
  return <ActButton className={`chip${on ? " chip-brass" : ""}`} act={() => setInspiration(id, !on)}>{on ? "Вдохновение: потратить" : "Дать вдохновение"}</ActButton>;
}

export function NoteForm({ id, body }: { id: string; body: string }) {
  return <ActionForm action={saveNote} submit="Сохранить заметку"><input type="hidden" name="id" value={id} />
    <label className="field field-wide"><span>Видите вы и Мастер</span><textarea name="body" rows={6} defaultValue={body} maxLength={20000} /></label></ActionForm>;
}

export function RequestForm({ id }: { id: string }) {
  const [field, setField] = useState("item");
  const [n, setN] = useState(0);
  return (
    <ActionForm key={n} action={sendRequest} submit="Отправить Мастеру" onDone={() => setN(n + 1)}>
      <input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value="change" />
      <div className="grid-form">
        <label className="field"><span>Что изменить</span><select name="field" value={field} onChange={(e) => setField(e.target.value)}>{Object.entries(REQUEST_FIELDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
        {field !== "other" && <label className="field"><span>{field === "item" ? "Название предмета" : "Новое значение"}</span><input name="value" inputMode={field === "item" ? "text" : "numeric"} maxLength={200} required /></label>}
        <label className="field field-wide"><span>{field === "other" ? "Опишите изменение" : "Почему (необязательно)"}</span><textarea name="message" rows={2} maxLength={2000} required={field === "other"} /></label>
      </div>
    </ActionForm>
  );
}

export function LevelRequest({ id }: { id: string }) {
  return <ActionForm action={sendRequest} submit="Попросить повысить уровень"><input type="hidden" name="id" value={id} /><input type="hidden" name="kind" value="level_up" />
    <label className="field field-wide"><span>Что хотите выбрать (необязательно)</span><textarea name="message" rows={2} maxLength={2000} /></label></ActionForm>;
}

export const CancelRequest = ({ id }: { id: string }) => <ActButton className="link" act={() => cancelRequest(id)}>Отменить</ActButton>;
