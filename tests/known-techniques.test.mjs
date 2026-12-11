import { test } from "node:test";
import assert from "node:assert/strict";

const once = {};
globalThis.Hooks = { once: (name, fn) => { once[name] = fn; } };

const { countByPrefix, addKnownToRollData } = await import("../scripts/known-techniques.mjs");

const items = (...identifiers) => identifiers.map(identifier => ({ identifier }));

function makeActorClass() {
  return class {
    constructor(flags, actorItems) {
      this.flags = flags;
      this.items = actorItems;
      this.calls = [];
    }

    getRollData(...args) {
      this.calls.push(args);
      return { name: "Vanathar", flags: this.flags };
    }
  };
}

function resolve(data, reference) {
  return reference.replace(/^@/, "").split(".").reduce((value, part) => value?.[part], data);
}

test("counts items by the part of the identifier before the first hyphen", () => {
  const counts = countByPrefix(items("sg-momentum", "sg-burst", "sg-refined-strike", "fg-palm", "technique-points"));
  assert.deepEqual(counts, { sg: 3, fg: 1, technique: 1 });
});

test("ignores identifiers without a prefix", () => {
  assert.deepEqual(countByPrefix(items("momentum", "-burst", "", undefined, null)), {});
  assert.deepEqual(countByPrefix([{}]), {});
  assert.deepEqual(countByPrefix([]), {});
  assert.deepEqual(countByPrefix(undefined), {});
});

test("works on any iterable of items", () => {
  assert.deepEqual(countByPrefix(new Set(items("sg-momentum", "sg-burst"))), { sg: 2 });
});

test("the init hook wraps the actor class", () => {
  const Actor = makeActorClass();
  globalThis.CONFIG = { Actor: { documentClass: Actor } };
  once.init();
  const actor = new Actor({}, items("sg-momentum"));
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 1);
});

test("formulas can read the count from roll data", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const actor = new Actor({}, items("sg-momentum", "sg-burst", "sg-refined-strike"));
  const rollData = actor.getRollData();
  assert.equal(resolve(rollData, "@flags.technique-points.known.sg"), 3);
  assert.equal(resolve(rollData, "@flags.technique-points.known.fg"), undefined);
});

test("keeps the rest of the roll data", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const flags = { dnd5e: { a: 1 }, "technique-points": { other: 2 } };
  const actor = new Actor(flags, items("sg-momentum"));
  const options = { deterministic: true };
  const rollData = actor.getRollData(options);
  assert.equal(rollData.name, "Vanathar");
  assert.deepEqual(actor.calls, [[options]]);
  assert.equal(rollData.flags.dnd5e, flags.dnd5e);
  assert.equal(rollData.flags["technique-points"].other, 2);
});

test("does not change the flags stored on the actor", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const flags = { dnd5e: { a: 1 }, "technique-points": { other: 2 } };
  const actor = new Actor(flags, items("sg-momentum"));
  actor.getRollData();
  assert.deepEqual(flags, { dnd5e: { a: 1 }, "technique-points": { other: 2 } });
  assert.equal(actor.flags, flags);

  const bare = new Actor({}, items("sg-momentum"));
  bare.getRollData();
  assert.deepEqual(bare.flags, {});
});

test("the count follows the items", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const actor = new Actor({}, items("sg-momentum"));
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 1);
  actor.items = items("sg-momentum", "sg-burst");
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 2);
  actor.items = [];
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, undefined);
});

test("the count survives copying the roll data", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const actor = new Actor({}, items("sg-momentum", "sg-burst"));
  const copy = JSON.parse(JSON.stringify(actor.getRollData()));
  assert.equal(copy.flags["technique-points"].known.sg, 2);
  const spread = { ...actor.getRollData() };
  assert.equal(spread.flags["technique-points"].known.sg, 2);
});

test("an actor without flags or items still gets roll data", () => {
  const Actor = makeActorClass();
  addKnownToRollData(Actor);
  const actor = new Actor(undefined, undefined);
  assert.deepEqual(actor.getRollData().flags["technique-points"].known, {});
});
