import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };

const { enchantmentStart, matchEnchantmentStart } = await import("../scripts/enchantment-timer.mjs");

const weightless = JSON.parse(readFileSync(new URL("../packs/_source/techniques/north-god/ng-weightless-attacks.json", import.meta.url), "utf8"));
const clone = value => JSON.parse(JSON.stringify(value));
const source = weightless.effects.find(effect => effect.flags?.["technique-points"]?.enchantmentTimer);
const START = { time: 600, combat: "combat", combatant: "combatant", initiative: 14, round: 2, turn: 1 };

function makeRider({ timer = source, start = START, type = "enchantment", dependentOn = "enchantment" } = {}) {
  const enchantment = { id: "enchantment", type, start };
  const weapon = { effects: new Map([[enchantment.id, enchantment]]) };
  const rider = { ...clone(timer), parent: weapon, updates: [] };
  rider.flags.dnd5e = { dependentOn };
  rider.updateSource = function(changes) { this.updates.push(changes); Object.assign(this, changes); };
  return { rider, enchantment };
}

test("the timer on weightless attacks starts with the enchantment it rides on", () => {
  const { rider, enchantment } = makeRider();
  matchEnchantmentStart(rider);
  assert.deepEqual(rider.updates, [{ start: START }]);
  assert.notEqual(rider.start, enchantment.start);
});

test("a timer that already has a start keeps it", () => {
  const { rider } = makeRider();
  rider.start = { time: 50 };
  matchEnchantmentStart(rider);
  assert.deepEqual(rider.updates, []);
});

test("only a flagged effect riding on a started enchantment is changed", () => {
  const cases = {
    unflagged: makeRider({ timer: { ...source, flags: {} } }),
    flagOff: makeRider({ timer: { ...source, flags: { "technique-points": { enchantmentTimer: false } } } }),
    noStart: makeRider({ start: null }),
    notEnchantment: makeRider({ type: "base" }),
    otherOrigin: makeRider({ dependentOn: "missing" })
  };
  for ( const [name, { rider }] of Object.entries(cases) ) {
    matchEnchantmentStart(rider);
    assert.deepEqual(rider.updates, [], name);
  }
  assert.equal(enchantmentStart({ ...clone(source), parent: undefined }), null);
  assert.equal(enchantmentStart(undefined), null);
});

test("the hook changes the new effect without blocking it", () => {
  const { rider } = makeRider();
  assert.equal(hooks.preCreateActiveEffect(rider, {}, {}, "user"), undefined);
  assert.deepEqual(rider.updates, [{ start: START }]);
});
