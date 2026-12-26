/** Кадр экрана боя: центр и масштаб. Чистая функция, без базы и React.
 *
 * Без выбора — центр на середине героев, масштаб по умолчанию (16 клеток по ширине).
 * Фокус на атакующем с целью — кадр на обеих фишках, масштаб такой, чтобы пара влезла целиком.
 * «Вся карта» — всё поле целиком. */

export type Cell = { x: number; y: number };
export type Frame = { cx: number; cy: number; fit: { w: number; h: number } | null };

/** Масштаб по умолчанию: столько клеток по ширине экрана. */
export const DEFAULT_SPAN = 16;
/** Не приближать пару сильнее, чем по умолчанию: по высоте не меньше стольких клеток. */
export const MIN_ROWS = 9;
/** Запас вокруг пары, клетки: чтобы имена под фишками не резались. */
export const PAD = 1;

export function battleFrame(o: {
  cols: number; rows: number; showAll: boolean;
  focus: Cell | null; target: Cell | null; middle: { cx: number; cy: number };
}): Frame {
  if (o.showAll) return { cx: o.cols / 2, cy: o.rows / 2, fit: { w: o.cols, h: o.rows } };
  if (o.focus && o.target) {
    const left = Math.max(0, Math.min(o.focus.x, o.target.x) - PAD);
    const top = Math.max(0, Math.min(o.focus.y, o.target.y) - PAD);
    const right = Math.min(o.cols, Math.max(o.focus.x, o.target.x) + 1 + PAD);
    const bottom = Math.min(o.rows, Math.max(o.focus.y, o.target.y) + 1 + PAD);
    return {
      cx: (left + right) / 2, cy: (top + bottom) / 2,
      fit: { w: Math.max(right - left, DEFAULT_SPAN), h: Math.max(bottom - top, MIN_ROWS) },
    };
  }
  if (o.focus) return { cx: o.focus.x + 0.5, cy: o.focus.y + 0.5, fit: null };
  return { cx: o.middle.cx, cy: o.middle.cy, fit: null };
}
