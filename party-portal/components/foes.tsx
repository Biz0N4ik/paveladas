"use client";
import { useOptimistic, useState, useTransition } from "react";
import { changeFoeHp, type State } from "@/app/actions";
import { Message } from "@/components/forms";

/** Хиты противника: урон и лечение по числу. Видит только Мастер. */
export function FoeHp({ id, cur, max }: { id: string; cur: number; max: number }) {
  const [shown, apply] = useOptimistic(cur, (h: number, delta: number) => Math.max(0, Math.min(max, h + delta)));
  const [amount, setAmount] = useState("");
  const [state, setState] = useState<State>(null);
  const [pending, start] = useTransition();
  const n = Number(amount);
  const valid = Number.isInteger(n) && n > 0 && n < 1000;
  const go = (delta: number) => {
    setAmount("");
    start(async () => { apply(delta); setState(await changeFoeHp(id, delta)); });
  };
  const pct = (shown / max) * 100;
  const tone = shown === 0 ? "down" : shown * 2 <= max ? "low" : "ok";
  return (
    <div className={`hp hp-${tone} hp-compact`}>
      <div className="hp-top"><p className="hp-num" aria-live="polite">{shown}<small> / {max} хитов</small></p>
        {tone !== "ok" && <p className="hp-word">{tone === "down" ? "Без сознания" : "Меньше половины"}</p>}</div>
      <div className="hp-bar" aria-hidden="true"><i style={{ width: `${pct}%` }} /></div>
      <div className="hp-ctl">
        <button className="btn btn-hit" disabled={pending} onClick={() => go(valid ? -n : -1)}>Урон {valid ? n : 1}</button>
        <input inputMode="numeric" aria-label="Сколько хитов" placeholder="число" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 3))} />
        <button className="btn btn-heal" disabled={pending} onClick={() => go(valid ? n : 1)}>Лечение {valid ? n : 1}</button>
      </div>
      <Message state={state} />
    </div>
  );
}
