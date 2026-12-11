import { test } from "node:test";
import assert from "node:assert/strict";

const once = {};
globalThis.Hooks = { once: (name, fn) => { once[name] = fn; }, on: () => {} };

const { addToRollData } = await import("../scripts/roll-data.mjs");

const items = (...identifiers) => identifiers.map(identifier => ({ identifier }));
const effect = (name, hits) => ({ name, flags: hits === undefined ? {} : { "technique-points": { hits } } });

function makeActorClass() {
  return class {
    constructor(flags, actorItems, effects) {
      this.flags = flags;
      this.items = actorItems;
      this.effects = effects;
      this.calls = [];
    }

    getRollData(...args) {
      this.calls.push(args);
      return { name: "Vanathar", flags: this.flags };
    }
  };
}

function wrappedActorClass() {
  const Actor = makeActorClass();
  addToRollData(Actor);
  return Actor;
}

function resolve(data, reference) {
  return reference.replace(/^@/, "").split(".").reduce((value, part) => value?.[part], data);
}

test("the init hook wraps the actor class", () => {
  const Actor = makeActorClass();
  globalThis.CONFIG = { Actor: { documentClass: Actor } };
  once.init();
  const actor = new Actor({}, items("sg-momentum"));
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 1);
});

test("formulas can read the technique count", () => {
  const Actor = wrappedActorClass();
  const actor = new Actor({}, items("sg-momentum", "sg-burst", "sg-refined-strike"));
  const rollData = actor.getRollData();
  assert.equal(resolve(rollData, "@flags.technique-points.known.sg"), 3);
  assert.equal(resolve(rollData, "@flags.technique-points.known.fg"), undefined);
});

test("formulas can read the hit counters", () => {
  const Actor = wrappedActorClass();
  const actor = new Actor({}, [], [effect("Momentum", 2), effect("Battle Rage")]);
  const rollData = actor.getRollData();
  assert.equal(resolve(rollData, "@flags.technique-points.momentumHits"), 2);
  assert.equal(resolve(rollData, "@flags.technique-points.battleRageHits"), 0);
  assert.equal(resolve(rollData, "@flags.technique-points.otherHits"), undefined);
});

test("keeps the rest of the roll data", () => {
  const Actor = wrappedActorClass();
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
  const Actor = wrappedActorClass();
  const flags = { dnd5e: { a: 1 }, "technique-points": { other: 2 } };
  const actor = new Actor(flags, items("sg-momentum"), [effect("Momentum", 2)]);
  actor.getRollData();
  assert.deepEqual(flags, { dnd5e: { a: 1 }, "technique-points": { other: 2 } });
  assert.equal(actor.flags, flags);

  const bare = new Actor({}, items("sg-momentum"));
  bare.getRollData();
  assert.deepEqual(bare.flags, {});
});

test("the counts follow the items and effects", () => {
  const Actor = wrappedActorClass();
  const actor = new Actor({}, items("sg-momentum"), [effect("Momentum", 1)]);
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 1);
  assert.equal(actor.getRollData().flags["technique-points"].momentumHits, 1);
  actor.items = items("sg-momentum", "sg-burst");
  actor.effects = [effect("Momentum", 4)];
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, 2);
  assert.equal(actor.getRollData().flags["technique-points"].momentumHits, 4);
  actor.items = [];
  actor.effects = [];
  assert.equal(actor.getRollData().flags["technique-points"].known.sg, undefined);
  assert.equal(actor.getRollData().flags["technique-points"].momentumHits, undefined);
});

test("the counts survive copying the roll data", () => {
  const Actor = wrappedActorClass();
  const actor = new Actor({}, items("sg-momentum", "sg-burst"), [effect("Momentum", 3)]);
  const copy = JSON.parse(JSON.stringify(actor.getRollData()));
  assert.equal(copy.flags["technique-points"].known.sg, 2);
  assert.equal(copy.flags["technique-points"].momentumHits, 3);
  const spread = { ...actor.getRollData() };
  assert.equal(spread.flags["technique-points"].known.sg, 2);
});

test("an actor without flags, items or effects still gets roll data", () => {
  const Actor = wrappedActorClass();
  const actor = new Actor(undefined, undefined, undefined);
  const added = actor.getRollData().flags["technique-points"];
  assert.deepEqual(added.known, {});
  assert.deepEqual(Object.keys(added), ["known"]);
});
