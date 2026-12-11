import { test } from "node:test";
import assert from "node:assert/strict";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };

const { counterKey, countsHits, hitCounters, recordHit, resetOnRestart } = await import("../scripts/hit-counters.mjs");

const REFERENCE = "@flags.technique-points.momentumHits";

function makeEffect({ name = "Momentum", value = REFERENCE, hits, active = true } = {}) {
  const effect = {
    name,
    active,
    system: { changes: [{ key: "system.rolls.damage.mwak.bonus", type: "add", value }] },
    flags: hits === undefined ? {} : { "technique-points": { hits } },
    updates: [],
    update(data) {
      effect.updates.push(data);
      return Promise.resolve(effect);
    }
  };
  return effect;
}

function makeActivity(effects, { actionType = "mwak", owner = true } = {}) {
  const activity = {
    modes: [],
    actor: { isOwner: owner, effects },
    getActionType(mode = "") {
      activity.modes.push(mode);
      if ( (actionType === "mwak") && (mode.startsWith("thrown") || (mode === "ranged")) ) return "rwak";
      return actionType;
    }
  };
  return activity;
}

const rolls = mode => [{ data: { roll: { attack: { mode } } } }, { data: {} }];

test("the counter is named after the effect", () => {
  const cases = [
    ["Momentum", "momentumHits"],
    ["MOMENTUM", "momentumHits"],
    ["Battle Rage", "battleRageHits"],
    ["  momentum (stance) ", "momentumStanceHits"],
    ["2nd Wind", "2ndWindHits"],
    ["", null], ["!!!", null], [null, null], [undefined, null]
  ];
  for ( const [name, expected] of cases ) assert.equal(counterKey(name), expected, `name ${JSON.stringify(name)}`);
});

test("an effect counts hits when a change uses its counter", () => {
  const yes = [
    REFERENCE,
    `${REFERENCE} + 1`,
    `2*${REFERENCE}`,
    `(@flags.technique-points.known.sg + ${REFERENCE})`,
    "@{flags.technique-points.momentumHits}"
  ];
  for ( const value of yes ) assert.equal(countsHits(makeEffect({ value })), true, value);

  const no = [
    "1",
    "@flags.technique-points.known.sg",
    "@flags.technique-points.momentumHitsExtra",
    "@flags.technique-points.burstHits",
    "@flags.other-module.momentumHits",
    3,
    null
  ];
  for ( const value of no ) assert.equal(countsHits(makeEffect({ value })), false, String(value));
});

test("the counter has to match the effect's own name", () => {
  assert.equal(countsHits(makeEffect({ name: "Burst" })), false);
  assert.equal(countsHits(makeEffect({ name: "Burst", value: "@flags.technique-points.burstHits" })), true);
  assert.equal(countsHits(makeEffect({ name: "" })), false);
});

test("reads changes from either place an effect keeps them", () => {
  const legacy = { name: "Momentum", changes: [{ value: REFERENCE }] };
  assert.equal(countsHits(legacy), true);
  assert.equal(countsHits({ name: "Momentum" }), false);
  assert.equal(countsHits({ name: "Momentum", system: { changes: [] } }), false);
});

test("lists the counters of an actor's effects", () => {
  const effects = [
    makeEffect({ hits: 2 }),
    makeEffect({ name: "Battle Rage" }),
    makeEffect({ name: "!!!", hits: 5 })
  ];
  assert.deepEqual(hitCounters(effects), { momentumHits: 2, battleRageHits: 0 });
  assert.deepEqual(hitCounters([makeEffect({ hits: 1 }), makeEffect({ hits: 3 }), makeEffect()]), { momentumHits: 3 });
  assert.deepEqual(hitCounters([makeEffect({ hits: "x" })]), { momentumHits: 0 });
  assert.deepEqual(hitCounters(undefined), {});
});

test("a melee weapon damage roll adds one to the counter", async () => {
  const fresh = makeEffect();
  const running = makeEffect({ hits: 2 });
  const activity = makeActivity([fresh, running]);
  await Promise.all(recordHit(rolls("oneHanded"), { subject: activity }));
  assert.deepEqual(fresh.updates, [{ "flags.technique-points.hits": 1 }]);
  assert.deepEqual(running.updates, [{ "flags.technique-points.hits": 3 }]);
  assert.deepEqual(activity.modes, ["oneHanded"]);
});

test("a damage roll without an attack mode still counts", async () => {
  const effect = makeEffect();
  await Promise.all(recordHit([{}], { subject: makeActivity([effect]) }));
  assert.deepEqual(effect.updates, [{ "flags.technique-points.hits": 1 }]);
});

test("other damage rolls are not counted", async () => {
  const cases = [
    [rolls("thrown"), {}],
    [rolls("ranged"), {}],
    [rolls("oneHanded"), { actionType: "rwak" }],
    [rolls("oneHanded"), { actionType: "msak" }],
    [rolls("oneHanded"), { actionType: null }]
  ];
  for ( const [damage, options] of cases ) {
    const effect = makeEffect();
    await Promise.all(recordHit(damage, { subject: makeActivity([effect], options) }));
    assert.deepEqual(effect.updates, [], JSON.stringify(options));
  }
});

test("only active effects that use their counter are counted", async () => {
  const disabled = makeEffect({ active: false });
  const plain = makeEffect({ value: "1" });
  const other = makeEffect({ name: "Bless", value: "1d4" });
  await Promise.all(recordHit(rolls("oneHanded"), { subject: makeActivity([disabled, plain, other]) }));
  assert.deepEqual([disabled.updates, plain.updates, other.updates], [[], [], []]);
});

test("nothing is counted without an owned actor", async () => {
  const effect = makeEffect();
  assert.deepEqual(recordHit(rolls("oneHanded"), { subject: makeActivity([effect], { owner: false }) }), []);
  assert.deepEqual(recordHit(rolls("oneHanded"), { subject: { getActionType: () => "mwak" } }), []);
  assert.deepEqual(recordHit(rolls("oneHanded"), {}), []);
  assert.deepEqual(recordHit(rolls("oneHanded")), []);
  assert.deepEqual(recordHit(undefined, { subject: makeActivity(undefined) }), []);
  assert.deepEqual(effect.updates, []);
});

test("a failed update is reported and does not throw", async () => {
  const effect = makeEffect();
  effect.update = () => Promise.reject(new Error("no permission"));
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await Promise.all(recordHit(rolls("oneHanded"), { subject: makeActivity([effect]) }));
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0][0], /technique-points \| Could not count a hit for Momentum/);
});

test("restarting an effect resets its counter", () => {
  const changes = { disabled: false, start: { time: 120 }, flags: { dnd5e: { scaling: 1 } } };
  resetOnRestart(makeEffect({ hits: 3 }), changes);
  assert.deepEqual(changes.flags, { dnd5e: { scaling: 1 }, "technique-points": { hits: 0 } });

  const bare = { start: { time: 120 } };
  resetOnRestart(makeEffect({ hits: 1 }), bare);
  assert.deepEqual(bare, { start: { time: 120 }, flags: { "technique-points": { hits: 0 } } });
});

test("other updates leave the counter alone", () => {
  const counting = { "flags.technique-points.hits": 4 };
  resetOnRestart(makeEffect({ hits: 3 }), counting);
  assert.deepEqual(counting, { "flags.technique-points.hits": 4 });

  const renamed = { name: "Momentum" };
  resetOnRestart(makeEffect({ hits: 3 }), renamed);
  assert.deepEqual(renamed, { name: "Momentum" });

  const unused = { start: { time: 120 } };
  resetOnRestart(makeEffect(), unused);
  assert.deepEqual(unused, { start: { time: 120 } });
  resetOnRestart(makeEffect({ hits: 0 }), unused);
  assert.deepEqual(unused, { start: { time: 120 } });
});

test("the hooks are wired to dnd5e and foundry events", async () => {
  const effect = makeEffect();
  assert.equal(hooks["dnd5e.rollDamageV2"](rolls("oneHanded"), { subject: makeActivity([effect]) }), undefined);
  assert.equal(hooks["dnd5e.rollDamageV2"](rolls("oneHanded")), undefined);
  await Promise.resolve();
  assert.deepEqual(effect.updates, [{ "flags.technique-points.hits": 1 }]);

  const changes = { start: { time: 1 } };
  assert.equal(hooks.preUpdateActiveEffect(makeEffect({ hits: 2 }), changes), undefined);
  assert.equal(changes.flags["technique-points"].hits, 0);
});
