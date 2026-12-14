import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { i18n } from "./injuries/helpers.mjs";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
globalThis.game = { i18n };

const { grantsFinesseOrLight, refuseBarred, finesseOrLight } = await import("../scripts/finesse-or-light.mjs");

const weightless = JSON.parse(readFileSync(new URL("../packs/_source/techniques/north-god/ng-weightless-attacks.json", import.meta.url), "utf8"));
const clone = value => JSON.parse(JSON.stringify(value));

function makeActivity(effects = weightless.effects) {
  return {
    effects: effects.map(effect => ({ _id: effect._id })),
    item: { effects: new Map(effects.map(effect => [effect._id, effect])) }
  };
}

const plain = { ...clone(weightless.effects[0]), flags: {} };
const weapon = (name, properties) => ({ name, system: { properties: new Set(properties) } });
const enchantment = () => clone(weightless.effects[0]);
const values = data => data.system.changes.map(change => change.value);

test("weightless attacks is recognised by its enchantment's flag", () => {
  assert.equal(grantsFinesseOrLight(makeActivity()), true);
  assert.equal(grantsFinesseOrLight(makeActivity([plain])), false);
  assert.equal(grantsFinesseOrLight(makeActivity([])), false);
  assert.equal(grantsFinesseOrLight({ effects: [{ _id: "missing" }], item: { effects: new Map() } }), false);
  assert.equal(grantsFinesseOrLight({ effects: [{ _id: "a" }] }), false);
  assert.equal(grantsFinesseOrLight(undefined), false);
});

test("a heavy or special weapon is refused with a message", () => {
  for ( const [name, properties] of [["Greataxe", ["hvy", "two"]], ["Lance", ["rch", "spc"]]] ) {
    const errors = [];
    refuseBarred(makeActivity(), weapon(name, properties), errors);
    assert.equal(errors.length, 1, name);
    assert.equal(errors[0].message, `${name} is a heavy or special weapon, so it cannot gain finesse or light.`);
  }
});

test("other weapons, and other enchantments, are not refused", () => {
  for ( const properties of [[], ["fin", "lgt"], ["ver"]] ) {
    const errors = [];
    refuseBarred(makeActivity(), weapon("Blade", properties), errors);
    assert.deepEqual(errors, [], properties.join());
  }
  const errors = [];
  refuseBarred(makeActivity([plain]), weapon("Greataxe", ["hvy"]), errors);
  refuseBarred(makeActivity(), undefined, errors);
  refuseBarred(makeActivity(), { system: {} }, errors);
  assert.deepEqual(errors, []);
  assert.doesNotThrow(() => refuseBarred(makeActivity(), weapon("Greataxe", ["hvy"]), undefined));
});

test("a weapon without finesse gains finesse", () => {
  const data = enchantment();
  finesseOrLight(weapon("Longsword", ["ver"]), data);
  assert.deepEqual(values(data), ["fin"]);
});

test("a weapon that already has finesse gains light instead", () => {
  const data = enchantment();
  finesseOrLight(weapon("Rapier", ["fin"]), data);
  assert.deepEqual(values(data), ["lgt"]);
  assert.equal(data.system.changes[0].key, "system.properties");
});

test("only the finesse change of a flagged enchantment is switched", () => {
  const data = enchantment();
  data.system.changes.push({ key: "name", type: "override", value: "fin" }, { key: "system.properties", type: "add", value: "mgc" });
  finesseOrLight(weapon("Rapier", ["fin"]), data);
  assert.deepEqual(values(data), ["lgt", "fin", "mgc"]);

  const other = { ...enchantment(), flags: {} };
  finesseOrLight(weapon("Rapier", ["fin"]), other);
  assert.deepEqual(values(other), ["fin"]);
  assert.doesNotThrow(() => finesseOrLight(undefined, enchantment()));
  assert.doesNotThrow(() => finesseOrLight(weapon("Rapier", ["fin"]), undefined));
});

test("the hooks refuse and switch without blocking the enchantment", () => {
  const errors = [];
  assert.equal(hooks["dnd5e.canEnchant"](makeActivity(), weapon("Maul", ["hvy"]), errors, {}), undefined);
  assert.equal(errors.length, 1);
  const data = enchantment();
  assert.equal(hooks["dnd5e.preApplyEnchantment"](weapon("Dagger", ["fin", "lgt", "thr"]), data, {}), undefined);
  assert.deepEqual(values(data), ["lgt"]);
});
