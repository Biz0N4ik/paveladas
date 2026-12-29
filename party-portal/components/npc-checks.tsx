"use client";
import { useState } from "react";
import { abilityMod, parseBonuses } from "@/lib/foes";

/** Характеристики NPC из portal.npc_stats. null — значение не указано. */
export type NpcStatValues = { str: number | null; dex: number | null; con: number | null; int: number | null; wis: number | null; cha: number | null; saves: string; skills: string };

const ABILITIES = [["str", "Сила"], ["dex", "Ловкость"], ["con", "Телосложение"], ["int", "Интеллект"], ["wis", "Мудрость"], ["cha", "Харизма"]] as const;
const MODES = { normal: "Обычный бросок", adv: "С преимуществом", dis: "С помехой" } as const;
type Mode = keyof typeof MODES;
type Result = { label: string; rolls: number[]; bonus: number; mode: Mode };

/** Честный d20 через криптогенератор браузера. */
function d20() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return (a[0] % 20) + 1;
}
const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`);

/** Строка проверок под NPC: характеристики, спасброски, навыки и своя проверка. Видит только Мастер, броски нигде не сохраняются. */
/** showAbilities=false — характеристики уже показаны в карточке, здесь только спасброски, навыки и своя проверка. */
export function NpcChecks({ name, stats, showAbilities = true }: { name: string; stats: NpcStatValues; showAbilities?: boolean }) {
  const [mode, setMode] = useState<Mode>("normal");
  const [result, setResult] = useState<Result | null>(null);
  const [custom, setCustom] = useState("");
  const [customBonus, setCustomBonus] = useState("");
  const saves = parseBonuses(stats.saves).items;
  const skills = parseBonuses(stats.skills).items;
  const bonusValue = /^[+\-−]?\d{1,2}$/.test(customBonus.trim()) ? Number(customBonus.trim().replace("−", "-")) : null;

  const roll = (label: string, bonus: number) => {
    const rolls = mode === "normal" ? [d20()] : [d20(), d20()];
    setResult({ label, rolls, bonus, mode });
  };
  const kept = result ? (result.mode === "adv" ? Math.max(...result.rolls) : result.mode === "dis" ? Math.min(...result.rolls) : result.rolls[0]) : 0;
  const hasAny = ABILITIES.some(([k]) => stats[k] !== null) || saves.length > 0 || skills.length > 0;

  return (
    <div className="npc-checks" aria-label={`Проверки: ${name}`}>
      {!hasAny && <p className="soft">Характеристики не указаны. Внесите их в карточку, чтобы бросать проверки по ним.</p>}
      {showAbilities && <div className="row">
        {ABILITIES.map(([k, title]) => stats[k] !== null && (
          <button key={k} type="button" className="btn btn-quiet" onClick={() => roll(`Проверка: ${title}`, abilityMod(stats[k] as number))}>
            {title} {stats[k]} ({signed(abilityMod(stats[k] as number))})
          </button>
        ))}
      </div>}
      {saves.length > 0 && <div className="row"><span className="soft">Спасброски:</span>
        {saves.map((s) => <button key={s.name} type="button" className="btn btn-quiet" onClick={() => roll(`Спасбросок: ${s.name}`, s.bonus)}>{s.name} {signed(s.bonus)}</button>)}</div>}
      {skills.length > 0 && <div className="row"><span className="soft">Навыки:</span>
        {skills.map((s) => <button key={s.name} type="button" className="btn btn-quiet" onClick={() => roll(s.name, s.bonus)}>{s.name} {signed(s.bonus)}</button>)}</div>}
      <div className="row">
        <input aria-label="Своя проверка" placeholder="Своя проверка" value={custom} maxLength={60} onChange={(e) => setCustom(e.target.value)} />
        <input aria-label="Бонус своей проверки" placeholder="+0" inputMode="numeric" value={customBonus} maxLength={4} onChange={(e) => setCustomBonus(e.target.value)} />
        <button type="button" className="btn btn-quiet" disabled={bonusValue === null} onClick={() => roll(custom.trim() || "Проверка", bonusValue ?? 0)}>Бросить</button>
        <select aria-label="Режим броска" value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          {(Object.keys(MODES) as Mode[]).map((m) => <option key={m} value={m}>{MODES[m]}</option>)}
        </select>
      </div>
      {result && <p className="npc-result" aria-live="polite">
        <strong>{result.label}</strong>: d20 {result.rolls.join(" / ")}{result.mode !== "normal" && ` → ${kept}`} {signed(result.bonus)} = <strong>{kept + result.bonus}</strong>
      </p>}
      <p className="soft">Броски видите только вы. Игроки их не видят.</p>
    </div>
  );
}
