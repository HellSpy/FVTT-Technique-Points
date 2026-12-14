import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };

function evaluate(formula, data) {
  const replaced = formula.replace(/@([\w.-]+)/g, (match, path) => {
    const value = path.split(".").reduce((object, key) => object?.[key], data);
    if ( value === undefined ) throw new Error(`no data for ${match}`);
    return String(value);
  });
  if ( /\d*d\d/.test(replaced) || !/^[\d\s+\-*/().,a-z]*$/.test(replaced) ) throw new Error(`not a fixed number: ${replaced}`);
  return Function("floor", "max", "min", `return (${replaced});`)(Math.floor, Math.max, Math.min);
}
globalThis.Roll = { create: (formula, data) => ({ evaluateSync: () => ({ total: evaluate(formula, data) }) }) };

const { critRangeBonus, applyCritRange } = await import("../scripts/crit-range.mjs");

const focus = JSON.parse(readFileSync(new URL("../packs/_source/techniques/deadeye/de-focus.json", import.meta.url), "utf8"));
const FOCUS = focus.effects[0].system.changes.find(change => change.key === "flags.technique-points.critRange.rwak").value;

function makeActor(critRange, { known = {}, name = "Archer" } = {}) {
  const flags = critRange === undefined ? {} : { "technique-points": { critRange } };
  return { name, flags, getRollData: () => ({ flags: { "technique-points": { known } } }) };
}

function makeActivity(actor, { actionType = "rwak", threshold = 20 } = {}) {
  return {
    actor,
    criticalThreshold: threshold,
    getActionType(mode = "") {
      if ( (actionType === "mwak") && (mode.startsWith("thrown") || (mode === "ranged")) ) return "rwak";
      return actionType;
    }
  };
}

const attack = (mode, criticalSuccess) => ({ options: { attackMode: mode, criticalSuccess } });

async function captureWarnings(run) {
  const logged = [];
  const original = console.warn;
  console.warn = (...args) => logged.push(args);
  try {
    await run();
  } finally {
    console.warn = original;
  }
  return logged;
}

test("focus adds 1, and 1 more for every 2 other deadeye techniques known", () => {
  const expected = { 0: 1, 1: 1, 2: 1, 3: 2, 4: 2, 5: 3, 7: 4 };
  for ( const [known, bonus] of Object.entries(expected) ) {
    const actor = makeActor({ rwak: FOCUS }, { known: { de: Number(known) } });
    assert.equal(critRangeBonus(actor, "rwak"), bonus, `${known} deadeye techniques known`);
  }
});

test("the bonus is read for the kind of attack", () => {
  const actor = makeActor({ rwak: "2", mwak: 1 });
  assert.equal(critRangeBonus(actor, "rwak"), 2);
  assert.equal(critRangeBonus(actor, "mwak"), 1);
  assert.equal(critRangeBonus(actor, "msak"), 0);
  assert.equal(critRangeBonus(actor, undefined), 0);
});

test("no bonus without the flag, and never a negative or fractional one", () => {
  for ( const actor of [makeActor(), makeActor({}), makeActor({ rwak: "" }), makeActor({ rwak: "  " }), makeActor({ rwak: null }), {}, undefined] ) {
    assert.equal(critRangeBonus(actor, "rwak"), 0);
  }
  assert.equal(critRangeBonus(makeActor({ rwak: "-3" }), "rwak"), 0);
  assert.equal(critRangeBonus(makeActor({ rwak: "1.7" }), "rwak"), 1);
});

test("a formula that cannot be worked out gives no bonus and a warning", async () => {
  const logged = await captureWarnings(() => {
    assert.equal(critRangeBonus(makeActor({ rwak: "1d4" }), "rwak"), 0);
    assert.equal(critRangeBonus(makeActor({ rwak: "@flags.technique-points.known.zz" }), "rwak"), 0);
  });
  assert.equal(logged.length, 2);
  assert.match(logged[0][0], /technique-points \| Could not work out the crit range of Archer from "1d4"/);
});

test("a ranged weapon attack crits lower while the bonus applies", () => {
  const actor = makeActor({ rwak: FOCUS }, { known: { de: 3 } });
  const config = attack("", 20);
  applyCritRange({ subject: makeActivity(actor) }, config);
  assert.equal(config.options.criticalSuccess, 18);
});

test("the bonus stacks with the crit range the attack already has", () => {
  const actor = makeActor({ rwak: FOCUS }, { known: { de: 1 } });
  const config = attack("", 19);
  applyCritRange({ subject: makeActivity(actor, { threshold: 19 }) }, config);
  assert.equal(config.options.criticalSuccess, 18);
});

test("other attacks keep the crit range they already have", () => {
  const actor = makeActor({ rwak: FOCUS }, { known: { de: 5 } });
  const melee = attack("oneHanded", 17);
  applyCritRange({ subject: makeActivity(actor, { actionType: "mwak", threshold: 19 }) }, melee);
  assert.equal(melee.options.criticalSuccess, 19);

  const thrown = attack("thrown", 19);
  applyCritRange({ subject: makeActivity(actor, { actionType: "mwak", threshold: 19 }) }, thrown);
  assert.equal(thrown.options.criticalSuccess, 16);
});

test("building the roll again gives the same crit range", () => {
  const actor = makeActor({ rwak: "2" });
  const process = { subject: makeActivity(actor) };
  const config = attack("", 20);
  applyCritRange(process, config);
  applyCritRange(process, config);
  assert.equal(config.options.criticalSuccess, 18);
});

test("the crit range never goes below 1", () => {
  const config = attack("", 20);
  applyCritRange({ subject: makeActivity(makeActor({ rwak: "40" })) }, config);
  assert.equal(config.options.criticalSuccess, 1);
});

test("an attack without a threshold of its own starts from 20", () => {
  const config = attack("", undefined);
  const activity = makeActivity(makeActor({ rwak: "1" }));
  delete activity.criticalThreshold;
  applyCritRange({ subject: activity }, config);
  assert.equal(config.options.criticalSuccess, 19);
});

test("attacks of characters without the flag are left alone", () => {
  for ( const actor of [makeActor(), undefined] ) {
    const config = attack("", 19);
    applyCritRange({ subject: makeActivity(actor) }, config);
    assert.equal(config.options.criticalSuccess, 19);
  }
  for ( const process of [{}, undefined, { subject: null }] ) {
    const config = attack("", 19);
    applyCritRange(process, config);
    assert.equal(config.options.criticalSuccess, 19);
  }
  assert.equal(applyCritRange({ subject: makeActivity(makeActor({ rwak: "1" })) }, {}), undefined);
  assert.equal(applyCritRange({ subject: makeActivity(makeActor({ rwak: "1" })) }, undefined), undefined);
});

test("the hook is wired to dnd5e's attack roll", () => {
  assert.deepEqual(Object.keys(hooks), ["dnd5e.postBuildAttackRollConfig"]);
  const config = attack("", 20);
  const process = { subject: makeActivity(makeActor({ rwak: "1" })) };
  assert.equal(hooks["dnd5e.postBuildAttackRollConfig"](process, config, 0, {}), undefined);
  assert.equal(config.options.criticalSuccess, 19);
});
