"use client";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { deleteRow, saveRow, type State } from "@/app/actions";
import { ENTITIES, type Entity, type Field } from "@/lib/entities";

type Action = (prev: State, form: FormData) => Promise<State>;
export type HeroOption = { id: string; name: string };

export function Message({ state }: { state: State }) {
  return <p className={state?.error ? "msg msg-error" : "msg"} role={state?.error ? "alert" : "status"}>{state?.error ?? state?.ok ?? ""}</p>;
}

/** Форма, которая не теряет введённое при ошибке. */
export function ActionForm({ action, children, submit, className = "form", onDone, secondary }: { action: Action; children: ReactNode; submit?: string; className?: string; onDone?: () => void; secondary?: ReactNode }) {
  const [state, setState] = useState<State>(null);
  const [pending, start] = useTransition();
  return (
    <form className={className} onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
      start(async () => { const r = await action(null, data); setState(r); if (r?.ok) onDone?.(); });
    }}>
      {children}
      {submit && <div className="form-end"><button className="btn btn-main" disabled={pending}>{pending ? "Сохраняем…" : submit}</button>{secondary}</div>}
      <Message state={state} />
    </form>
  );
}

export function FieldInput({ f, value, heroes = [] }: { f: Field; value?: any; heroes?: HeroOption[] }) {
  const v = value ?? (value === undefined ? f.def : undefined) ?? "";
  const cls = `field${f.type === "area" || f.wide || f.type === "image" ? " field-wide" : ""}`;
  if (f.type === "check") return <label className="check"><input type="checkbox" name={f.key} defaultChecked={!!v} />{f.label}</label>;
  return (
    <label className={cls}>
      <span>{f.label}{f.hint && <small>{f.hint}</small>}</span>
      {f.type === "area" ? <textarea name={f.key} defaultValue={v} rows={f.key === "handout" || f.key === "body" ? 6 : 3} />
        : f.type === "select" ? <select name={f.key} defaultValue={String(v)}>{f.optional && <option value="">Не указано</option>}{Object.entries(f.options).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        : f.type === "visibility" ? <select name={f.key} defaultValue={v || "gm"}><option value="gm">Только Мастер</option><option value="party">Вся партия</option>{heroes.map((h) => <option key={h.id} value={`character:${h.id}`}>Только {h.name}</option>)}</select>
        : f.type === "image" ? <input type="file" name={f.key} accept="image/webp,image/jpeg,image/png,image/avif" />
        : <input name={f.key} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "int" ? "numeric" : f.type === "decimal" ? "decimal" : undefined} defaultValue={v} required={f.required} autoComplete="off" />}
    </label>
  );
}

export function RowForm({ entity, row, heroId, parent, heroes, onDone }: { entity: Entity; parent?: string; row?: Record<string, any>; heroId?: string; heroes?: HeroOption[]; onDone?: () => void }) {
  const def = ENTITIES[entity];
  return (
    <ActionForm action={saveRow} submit={row ? "Сохранить" : "Добавить"} onDone={onDone} secondary={row && <DeleteRow entity={entity} id={row.id} />}>
      <input type="hidden" name="entity" value={entity} />
      {row && <input type="hidden" name="row_id" value={row.id} />}
      {heroId && <input type="hidden" name="hero_id" value={heroId} />}
      {parent && <input type="hidden" name="comic_id" value={parent} />}
      <div className="grid-form">{def.fields.map((f) => <FieldInput key={f.key} f={f} value={row ? row[f.key] ?? null : undefined} heroes={heroes} />)}</div>
      {row?.media_id && <label className="check"><input type="checkbox" name="remove_image" />Убрать картинку</label>}
    </ActionForm>
  );
}

function DeleteRow({ entity, id }: { entity: Entity; id: string }) {
  const [sure, setSure] = useState(false);
  const [pending, start] = useTransition();
  const [state, setState] = useState<State>(null);
  return <>
    <button type="button" className={sure ? "btn btn-danger" : "btn btn-quiet"} disabled={pending} onClick={() => sure ? start(async () => setState(await deleteRow(entity, id))) : setSure(true)}>{sure ? "Точно удалить" : "Удалить"}</button>
    {state?.error && <Message state={state} />}
  </>;
}

/** Раскрывающаяся форма: «Добавить …» или «Изменить». */
export function Editor({ entity, row, heroId, parent, heroes, label }: { entity: Entity; /** Комикс, к которому добавляем кадр. */ parent?: string; row?: Record<string, any>; heroId?: string; heroes?: HeroOption[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const [n, setN] = useState(0);
  const text = label ?? (row ? "Изменить" : `Добавить ${ENTITIES[entity].one}`);
  return (
    <div className={row ? "editor" : "editor editor-add"}>
      <button type="button" className={row ? "link" : "btn"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Закрыть" : text}</button>
      {open && <RowForm key={n} entity={entity} row={row} heroId={heroId} parent={parent} heroes={heroes} onDone={() => { setN(n + 1); setOpen(false); }} />}
    </div>
  );
}

/** Кнопка одного действия с показом ошибки. */
export function ActButton({ act, children, className = "btn", confirm }: { act: () => Promise<State>; children: ReactNode; className?: string; confirm?: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<State>(null);
  const [sure, setSure] = useState(false);
  return <span className="act">
    <button type="button" className={className} disabled={pending} onClick={() => { if (confirm && !sure) return setSure(true); setSure(false); start(async () => setState(await act())); }}>{sure ? confirm : children}</button>
    {state?.error && <Message state={state} />}
  </span>;
}

/** Подтягивает свежие данные, когда вкладка снова открыта, и раз в 20 секунд. */
export function AutoRefresh() {
  const router = useRouter();
  const last = useRef(0);
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible" && Date.now() - last.current > 5000) { last.current = Date.now(); router.refresh(); } };
    last.current = Date.now();
    const timer = setInterval(go, 20000);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", go); };
  }, [router]);
  return null;
}

