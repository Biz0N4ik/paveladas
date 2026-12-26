import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPicks, featureBody, pickErrors, proposeLevelUp } from "../lib/rules";
import { spellBody, spellDef } from "../lib/compendium";

const hero = { species: "человек", con: 14, hit_die: 8, subclass: null as string | null };

test("повышение с 1 до 2: новые умения и ячейки жреца", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "cleric" } as never);
  assert.equal(u.to, 2);
  assert.equal(u.hpGain, 7); // среднее d8 (5) + Телосложение +2
  assert.ok(u.pools.some((p) => p.name === "Ячейки 1-го круга" && p.max === 3));
  assert.ok(u.subclassChoice?.includes("Домен Мира"));
});

test("следопыт на 2-м уровне выбирает 2 заклинания 1-го круга и боевой стиль", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "ranger" } as never);
  assert.equal(u.learn?.count, 2);
  assert.equal(u.learn?.level, 1);
  assert.equal(u.options[0]?.label, "Боевой стиль");
  assert.equal(checkPicks(u, { learn: ["Тревога", "Тревога"] }), "Заклинания не должны повторяться");
  assert.equal(checkPicks(u, { learn: ["Тревога", "Опутывание"] }), null);
  assert.match(checkPicks(u, { learn: ["Огненный шар"] }) ?? "", /нет в списке/);
});

test("подкласс нельзя выбрать раньше своего уровня", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "barbarian" } as never);
  assert.equal(u.subclassChoice, null);
  assert.match(checkPicks(u, { subclass: "Путь берсерка" }) ?? "", /не выбирается/);
});

test("у умений и заклинаний есть описание", () => {
  assert.ok(featureBody("Ярость (Rage)").length > 20);
  assert.ok(spellBody("Тревога", "").length > 20);
  assert.equal(spellDef("Тревога")?.level, 1);
});

const artificer = { level: 1, class_key: "artificer", subclass: null, species: null, con: 13, hit_die: 8 };

test("изобретатель на 2-м уровне выбирает 4 инфузии из списка", () => {
  const up = proposeLevelUp(artificer as never);
  assert.equal(up.to, 2);
  assert.ok(up.infusions);
  assert.equal(up.infusions!.count, 4);
  assert.ok(up.infusions!.names.includes("Затачиватель разума (Mind Sharpener)"));
  // Нехватку инфузий проверяют действия (applyLevelUp, requestLevelUp), не checkPicks.
  assert.equal(checkPicks(up, { infusions: ["Повторяющийся выстрел (Repeating Shot)"] }), null);
});

test("инфузии: лишние, неизвестные и повторные отклоняются", () => {
  const up = proposeLevelUp(artificer as never);
  const five = up.infusions!.names.slice(0, 5);
  assert.match(checkPicks(up, { infusions: five }) ?? "", /Можно выбрать инфузий: 4/);
  assert.match(checkPicks(up, { infusions: ["Несуществующая"] }) ?? "", /нет в списке инфузий/);
  assert.match(checkPicks(up, { infusions: ["Слуга-гомункул (Homunculus Servant)", "Слуга-гомункул (Homunculus Servant)"] }) ?? "", /не должны повторяться/);
});

test("не изобретатель: инфузий нет", () => {
  const up = proposeLevelUp({ ...artificer, class_key: "monk" } as never);
  assert.equal(up.infusions, null);
});

test("уже известное заклинание не предлагается к изучению", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "ranger", spells: ["Тревога"] } as never);
  assert.ok(u.learn);
  assert.ok(!u.learn!.names.includes("Тревога"));
  assert.ok(u.learn!.names.includes("Опутывание"));
  assert.equal(u.learn!.count, 2);
  assert.match(checkPicks(u, { learn: ["Тревога"] }) ?? "", /нет в списке/);
});

test("если все заклинания круга уже известны, блок выбора пропадает", () => {
  const all = proposeLevelUp({ ...hero, level: 1, class_key: "ranger" } as never).learn!.names;
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "ranger", spells: all } as never);
  assert.equal(u.learn, null);
});

test("выбранный боевой стиль не предлагается второй раз", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "ranger", features: ["Боевой стиль: Стрельба (Archery)"] } as never);
  assert.equal(u.options.length, 0);
});

test("умение, которое уже есть на листе, не добавляется снова", () => {
  const u = proposeLevelUp({ ...hero, level: 1, class_key: "monk", features: ["Ки (Ki)"] } as never);
  assert.ok(!u.features.some((f) => f.name === "Ки (Ki)"));
  assert.ok(u.features.length > 0);
});

test("известная инфузия не предлагается, число выбора уменьшается", () => {
  const u = proposeLevelUp({ ...artificer, features: ["Инфузия: Улучшенная защита (Enhanced Defense)"] } as never);
  assert.ok(u.infusions);
  assert.ok(!u.infusions!.names.includes("Улучшенная защита (Enhanced Defense)"));
  assert.equal(u.infusions!.count, 4);
});

test("полная проверка выбора: подкласс, варианты, заклинания, инфузии", () => {
  const ranger = proposeLevelUp({ ...hero, level: 1, class_key: "ranger" } as never);
  assert.equal(pickErrors(ranger, { learn: ["Тревога", "Опутывание"], options: { "0": "0" } }, null), null);
  assert.equal(pickErrors(ranger, { learn: ["Тревога", "Опутывание"] }, null), "Выберите вариант в каждом умении");
  assert.equal(pickErrors(ranger, { learn: ["Тревога"], options: { "0": "0" } }, null), "Выберите заклинаний: 2");
  const art = proposeLevelUp({ ...artificer } as never);
  assert.equal(pickErrors(art, { infusions: ["Слуга-гомункул (Homunculus Servant)"] }, null), "Выберите инфузий: 4");
});
