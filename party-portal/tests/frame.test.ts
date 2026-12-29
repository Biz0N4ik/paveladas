import { test } from "node:test";
import assert from "node:assert/strict";
import { battleFrame, DEFAULT_SPAN, MIN_ROWS } from "../lib/frame";

const middle = { cx: 2, cy: 2 };
const base = { cols: 30, rows: 20, showAll: false, middle };

test("без фокуса — середина героев, масштаб по умолчанию", () => {
  assert.deepEqual(battleFrame({ ...base, focus: null, target: null }), { cx: 2, cy: 2, fit: null });
});

test("фокус на одной фишке — центр на ней, масштаб по умолчанию", () => {
  assert.deepEqual(battleFrame({ ...base, focus: { x: 5, y: 7 }, target: null }), { cx: 5.5, cy: 7.5, fit: null });
});

test("пара далеко — оба в кадре, масштаб подбирается под пару", () => {
  const f = battleFrame({ ...base, focus: { x: 2, y: 2 }, target: { x: 25, y: 14 } });
  // коробка: от x=1 до x=27 (правый край клетки 25 + запас), y=1..16
  assert.equal(f.cx, (1 + 27) / 2);
  assert.equal(f.cy, (1 + 16) / 2);
  assert.ok(f.fit);
  assert.equal(f.fit!.w, 26);
  assert.equal(f.fit!.h, 15);
});

test("пара рядом — масштаб не приближается сильнее обычного", () => {
  const f = battleFrame({ ...base, focus: { x: 3, y: 3 }, target: { x: 4, y: 3 } });
  assert.deepEqual(f.fit, { w: DEFAULT_SPAN, h: MIN_ROWS });
});

test("пара у края поля — коробка не выходит за карту", () => {
  const f = battleFrame({ ...base, focus: { x: 0, y: 0 }, target: { x: 29, y: 19 } });
  assert.equal(f.cx, 15);
  assert.equal(f.cy, 10);
});

test("вся карта — центр карты, масштаб по всему полю", () => {
  assert.deepEqual(battleFrame({ ...base, showAll: true, focus: { x: 2, y: 2 }, target: { x: 25, y: 14 } }),
    { cx: 15, cy: 10, fit: { w: 30, h: 20 } });
});
