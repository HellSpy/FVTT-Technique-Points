import { test } from "node:test";
import assert from "node:assert/strict";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
globalThis.game = { userId: "me" };

const { FLAG, incapacitates, endWhenIncapacitated } = await import("../scripts/incapacitated-expiry.mjs");

function makeEffect(id, { statuses = [], active = true, ends = false } = {}) {
  return { id, active, statuses: new Set(statuses), flags: ends ? { "technique-points": { [FLAG]: true } } : {} };
}

function makeActor(effects, name = "Archer") {
  const actor = {
    documentName: "Actor",
    name,
    effects,
    deleted: [],
    deleteEmbeddedDocuments(type, ids) {
      actor.deleted.push([type, ids]);
      return Promise.resolve([]);
    }
  };
  for ( const effect of effects ) effect.parent = actor;
  return actor;
}

function condition(id, statuses, options) {
  return makeEffect(id, { statuses, ...options });
}

test("conditions that include incapacitated incapacitate", () => {
  for ( const statuses of [["incapacitated"], ["stunned", "incapacitated"], ["unconscious", "incapacitated", "prone"]] ) {
    assert.equal(incapacitates(condition("a", statuses)), true, statuses.join());
  }
  for ( const statuses of [[], ["prone"], ["stunned"]] ) assert.equal(incapacitates(condition("a", statuses)), false, statuses.join());
  assert.equal(incapacitates(condition("a", ["incapacitated"], { active: false })), false);
  assert.equal(incapacitates({ id: "a" }), false);
  assert.equal(incapacitates(undefined), false);
});

test("becoming incapacitated ends the effects that end with it", async () => {
  const stunned = condition("stunned", ["stunned", "incapacitated"]);
  const actor = makeActor([makeEffect("focus", { ends: true }), makeEffect("quick-draw"), makeEffect("off", { ends: true, active: false }), stunned]);
  await endWhenIncapacitated(stunned, "me");
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["focus", "off"]]]);
});

test("an incapacitating effect on an item ends the effects of its owner", async () => {
  const curse = condition("curse", ["incapacitated"]);
  const actor = makeActor([makeEffect("focus", { ends: true })]);
  curse.parent = { documentName: "Item", actor };
  await endWhenIncapacitated(curse, "me");
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["focus"]]]);
});

test("an effect that both incapacitates and ends with it is not deleted by itself", () => {
  const odd = condition("odd", ["incapacitated"], { ends: true });
  const actor = makeActor([odd]);
  assert.equal(endWhenIncapacitated(odd, "me"), null);
  assert.deepEqual(actor.deleted, []);
});

test("only the user who applied the condition ends the effects", () => {
  const stunned = condition("stunned", ["incapacitated"]);
  const actor = makeActor([makeEffect("focus", { ends: true }), stunned]);
  assert.equal(endWhenIncapacitated(stunned, "someone-else"), null);
  assert.equal(endWhenIncapacitated(stunned, undefined), null);
  assert.deepEqual(actor.deleted, []);
});

test("other effects and disabled conditions end nothing", () => {
  const prone = condition("prone", ["prone"]);
  const off = condition("stunned", ["incapacitated"], { active: false });
  const actor = makeActor([makeEffect("focus", { ends: true }), prone, off]);
  assert.equal(endWhenIncapacitated(prone, "me"), null);
  assert.equal(endWhenIncapacitated(off, "me"), null);
  assert.deepEqual(actor.deleted, []);
});

test("nothing is deleted when no effect ends with it", () => {
  const stunned = condition("stunned", ["incapacitated"]);
  makeActor([makeEffect("quick-draw"), stunned]);
  assert.equal(endWhenIncapacitated(stunned, "me"), null);
  const loose = condition("loose", ["incapacitated"]);
  assert.equal(endWhenIncapacitated(loose, "me"), null);
  loose.parent = { documentName: "Item", actor: null };
  assert.equal(endWhenIncapacitated(loose, "me"), null);
});

test("a failed delete is reported and does not throw", async () => {
  const stunned = condition("stunned", ["incapacitated"]);
  const actor = makeActor([makeEffect("focus", { ends: true }), stunned]);
  actor.deleteEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await endWhenIncapacitated(stunned, "me");
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0][0], /technique-points \| Could not end effects on Archer/);
});

test("the hooks watch effects being added and changed", async () => {
  assert.deepEqual(Object.keys(hooks).sort(), ["createActiveEffect", "updateActiveEffect"]);
  const stunned = condition("stunned", ["incapacitated"]);
  const added = makeActor([makeEffect("focus", { ends: true }), stunned]);
  assert.equal(hooks.createActiveEffect(stunned, {}, "me"), undefined);

  const enabled = condition("paralyzed", ["paralyzed", "incapacitated"]);
  const changed = makeActor([makeEffect("focus", { ends: true }), enabled]);
  assert.equal(hooks.updateActiveEffect(enabled, { disabled: false }, {}, "me"), undefined);

  await Promise.resolve();
  assert.deepEqual(added.deleted, [["ActiveEffect", ["focus"]]]);
  assert.deepEqual(changed.deleted, [["ActiveEffect", ["focus"]]]);
});
