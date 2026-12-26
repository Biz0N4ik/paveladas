import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPicks, featureBody, proposeLevelUp } from "../lib/rules";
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
