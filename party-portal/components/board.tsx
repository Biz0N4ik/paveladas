import type { CSSProperties } from "react";
import { Media } from "./link";

/** Фишка на поле. hp — только у героев, у противников хитов в базе нет. */
export type Piece = { id: string; name: string; side: "party" | "foe"; x: number; y: number; media: string | null; target: string | null; hp: { cur: number; max: number } | null };

const at = (n: number, d: number) => `${(n / d) * 100}%`;

/** Поле боя: карта, сетка, стрелки целей и круглые фишки, каждая строго в своей клетке.
 * Без onCell и onPiece это только картинка (для экрана). */
export function Board({ cols, rows, map, pieces, selected = null, onCell, onPiece, maxVh, label, fill }: {
  cols: number; rows: number; map: string | null; pieces: Piece[]; selected?: string | null;
  onCell?: (x: number, y: number) => void; onPiece?: (id: string) => void; maxVh?: number; label: string;
  /** Экран боя: поле на весь экран, центр — (cx, cy) в клетках. fit — сколько клеток должно влезть по ширине и высоте;
   * без него 16 клеток по ширине. */
  fill?: { cx: number; cy: number; fit?: { w: number; h: number } | null };
}) {
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const box = (x: number, y: number) => ({ left: at(x, cols), top: at(y, rows), width: at(1, cols), height: at(1, rows) });
  return (
    <div
      className={fill ? "board board-fill" : "board"}
      role="group"
      aria-label={label}
      style={fill
        ? ({ "--cols": cols, "--rows": rows, "--cx": fill.cx, "--cy": fill.cy,
            ...(fill.fit ? { "--cell": `min(calc(100vw / ${fill.fit.w}), calc(100vh / ${fill.fit.h}))` } : {}) } as CSSProperties)
        : { aspectRatio: `${cols} / ${rows}`, width: maxVh ? `min(100%, calc(${maxVh}vh * ${cols} / ${rows}))` : "100%" }}
    >
      {map ? <Media className="board-map" id={map} alt="" /> : <div className="board-map board-empty" />}
      <div className="board-grid" style={{ backgroundSize: `${100 / cols}% 100%, 100% ${100 / rows}%` }} />
      <svg className="board-arrows" viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <marker id="board-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="0.32" markerHeight="0.32" orient="auto">
            <path d="M0,0 L10,5 L0,10 z" />
          </marker>
        </defs>
        {pieces.map((p) => {
          const g = p.target ? byId.get(p.target) : undefined;
          return g ? <line key={p.id} className={`arrow arrow-${p.side}`} x1={p.x + 0.5} y1={p.y + 0.5} x2={g.x + 0.5} y2={g.y + 0.5} markerEnd="url(#board-arrow)" /> : null;
        })}
      </svg>
      {onCell && Array.from({ length: cols * rows }, (_, i) => {
        const x = i % cols, y = Math.floor(i / cols);
        return <button key={`c${x}-${y}`} type="button" className="cell-btn" style={box(x, y)} aria-label={`Клетка ${x + 1}, ${y + 1}`} onClick={() => onCell(x, y)} />;
      })}
      {pieces.map((p) => {
        const inner = (
          <>
            <span className="piece-disc">{p.media ? <Media id={p.media} alt="" /> : <span aria-hidden="true">{p.name.trim()[0] ?? "?"}</span>}</span>
            <span className="piece-name">{p.name}</span>
          </>
        );
        const cls = `piece piece-${p.side}${p.id === selected ? " piece-sel" : ""}`;
        const title = `${p.name}${p.target && byId.get(p.target) ? ` → ${byId.get(p.target)!.name}` : ""}`;
        return onPiece
          ? <button key={p.id} type="button" className={cls} style={box(p.x, p.y)} title={title} aria-label={title} aria-pressed={p.id === selected} onClick={() => onPiece(p.id)}>{inner}</button>
          : <div key={p.id} className={cls} style={box(p.x, p.y)} title={title}>{inner}</div>;
      })}
    </div>
  );
}
