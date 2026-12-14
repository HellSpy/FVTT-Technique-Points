import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
const dialogs = [];
let answer = "max";
globalThis.Hooks = {
  on: (name, fn) => { hooks[name] = fn; },
  once: (name, fn) => { hooks[name] = fn; }
};
globalThis.game = { i18n: { localize: key => `loc:${key}` } };
globalThis.foundry = {
  applications: { api: { DialogV2: { wait: async config => { dialogs.push(config); return answer; } } } }
};

const { isOn, offersChoice, maximizeDice, maximizeWeaponDice, withChoice, askChoice, wrapRollDamage } =
  await import("../scripts/crit-choice.mjs");

const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));

function makeActivity({ critChoice = { rwak: "true" }, actionType = "rwak", type = "weapon", proficiency = 1 } = {}) {
  return {
    actor: { flags: critChoice === null ? {} : { "technique-points": { critChoice } } },
    item: { type, system: { proficiencyMultiplier: proficiency } },
    getActionType(mode = "") {
      if ( (actionType === "mwak") && (mode.startsWith("thrown") || (mode === "ranged")) ) return "rwak";
      return actionType;
    }
  };
}

function makeClass(result = "rolled") {
  class Activity {
    rollDamage(config, dialog, message) {
      Activity.calls.push({ activity: this, config, dialog, message });
      return Promise.resolve(result);
    }
  }
  Activity.calls = [];
  return Activity;
}

function damageConfig() {
  return {
    rolls: [
      { parts: ["1d10", "@mod"] },
      { base: true, parts: ["1d8", "1d10", "@mod", "@magicalBonus"] },
      { parts: ["2d6"] }
    ]
  };
}

test("a flag is on unless it is empty, zero or false", () => {
  for ( const value of [true, 1, "1", "true", "yes"] ) assert.equal(isOn(value), true, JSON.stringify(value));
  for ( const value of [false, 0, "0", " 0 ", "false", "False", "", "  ", null, undefined] ) {
    assert.equal(isOn(value), false, JSON.stringify(value));
  }
});

test("a critical hit with a proficient ranged weapon offers the choice", () => {
  assert.equal(offersChoice(makeActivity(), { isCritical: true }), true);
  assert.equal(offersChoice(makeActivity({ proficiency: 0.5 }), { isCritical: true }), true);
});

test("a thrown melee weapon counts as a ranged weapon attack", () => {
  const dagger = makeActivity({ actionType: "mwak" });
  assert.equal(offersChoice(dagger, { isCritical: true, attackMode: "thrown" }), true);
  assert.equal(offersChoice(dagger, { isCritical: true, attackMode: "oneHanded" }), false);
});

test("no choice without a critical hit, the flag, a weapon or proficiency", () => {
  assert.equal(offersChoice(makeActivity(), { isCritical: false }), false);
  assert.equal(offersChoice(makeActivity(), {}), false);
  assert.equal(offersChoice(makeActivity(), undefined), false);
  assert.equal(offersChoice(makeActivity({ critChoice: null }), { isCritical: true }), false);
  assert.equal(offersChoice(makeActivity({ critChoice: { rwak: "false" } }), { isCritical: true }), false);
  assert.equal(offersChoice(makeActivity({ critChoice: { mwak: "true" } }), { isCritical: true }), false);
  assert.equal(offersChoice(makeActivity({ type: "feat" }), { isCritical: true }), false);
  assert.equal(offersChoice(makeActivity({ proficiency: 0 }), { isCritical: true }), false);
  assert.equal(offersChoice({ item: { type: "weapon", system: { proficiencyMultiplier: 1 } } }, { isCritical: true }), false);
  assert.equal(offersChoice(undefined, { isCritical: true }), false);
});

test("weapon dice are set to roll their highest", () => {
  const cases = {
    "1d8": "1d8min8",
    "2d6 + 1": "2d6min6 + 1",
    "d10": "d10min10",
    "10d4": "10d4min4",
    "1d8[piercing]": "1d8min8[piercing]",
    "1d12r1": "1d12min12r1",
    "(1d6 + 1d4)": "(1d6min6 + 1d4min4)",
    "@abilities.dex.mod": "@abilities.dex.mod",
    "@scale.ranger.d8": "@scale.ranger.d8",
    "5": "5"
  };
  for ( const [formula, expected] of Object.entries(cases) ) assert.equal(maximizeDice(formula), expected, formula);
});

test("only the weapon's own dice in the base roll are maximised", () => {
  const config = damageConfig();
  assert.equal(maximizeWeaponDice(config), true);
  assert.deepEqual(config.rolls, [
    { parts: ["1d10", "@mod"] },
    { base: true, parts: ["1d8min8", "1d10", "@mod", "@magicalBonus"] },
    { parts: ["2d6"] }
  ]);
});

test("a damage roll without a base roll is left alone", () => {
  const config = { rolls: [{ parts: ["1d6"] }, { base: true, parts: [] }] };
  assert.equal(maximizeWeaponDice(config), false);
  assert.deepEqual(config.rolls, [{ parts: ["1d6"] }, { base: true, parts: [] }]);
  assert.equal(maximizeWeaponDice({}), false);
  assert.equal(maximizeWeaponDice(undefined), false);
});

test("choosing max weapon dice marks the roll without changing the original", () => {
  const config = { isCritical: true, "technique-points": { other: 1 } };
  const message = { data: { flavor: "Longbow" } };
  const [next, nextMessage] = withChoice("max", config, message);
  assert.deepEqual(next, { isCritical: true, "technique-points": { other: 1, maxWeaponDice: true } });
  assert.deepEqual(config, { isCritical: true, "technique-points": { other: 1 } });
  assert.equal(nextMessage, message);
});

test("choosing a moderate injury marks the damage message", () => {
  const config = { isCritical: true };
  const message = { create: true, data: { flavor: "Longbow", flags: { dnd5e: { a: 1 }, "technique-points": { b: 2 } } } };
  const [next, nextMessage] = withChoice("injury", config, message);
  assert.equal(next, config);
  assert.deepEqual(nextMessage, {
    create: true,
    data: { flavor: "Longbow", flags: { dnd5e: { a: 1 }, "technique-points": { b: 2, causesInjury: true } } }
  });
  assert.deepEqual(message.data.flags, { dnd5e: { a: 1 }, "technique-points": { b: 2 } });
  assert.deepEqual(withChoice("injury", config, undefined)[1], { data: { flags: { "technique-points": { causesInjury: true } } } });
});

test("taking neither changes nothing", () => {
  const config = { isCritical: true };
  const message = {};
  for ( const choice of [null, undefined, "other"] ) {
    const [next, nextMessage] = withChoice(choice, config, message);
    assert.equal(next, config);
    assert.equal(nextMessage, message);
  }
});

test("the question has both choices and closing it takes neither", async () => {
  dialogs.length = 0;
  for ( const [given, expected] of [["max", "max"], ["injury", "injury"], [null, null], ["other", null]] ) {
    answer = given;
    assert.equal(await askChoice(), expected);
  }
  const [dialog] = dialogs;
  assert.equal(dialog.rejectClose, false);
  assert.deepEqual(dialog.buttons.map(button => button.action), ["max", "injury"]);
  assert.equal(dialog.buttons[0].default, true);
  assert.equal(dialog.window.title, "loc:TECHNIQUEPOINTS.CritChoice.Title");
  assert.deepEqual(dialog.buttons.map(button => button.label), ["loc:TECHNIQUEPOINTS.CritChoice.Max", "loc:TECHNIQUEPOINTS.CritChoice.Injury"]);
  assert.equal(dialog.content, "<p>loc:TECHNIQUEPOINTS.CritChoice.Prompt</p>");
  for ( const key of ["Title", "Prompt", "Max", "Injury"] ) assert.equal(typeof lang.TECHNIQUEPOINTS.CritChoice[key], "string", key);
});

test("a damage roll that offers the choice asks first and passes the answer on", async () => {
  const Activity = makeClass();
  const asked = [];
  assert.equal(wrapRollDamage(Activity, async activity => { asked.push(activity); return "max"; }), true);
  const activity = Object.assign(new Activity(), makeActivity());
  const dialog = { options: {} };
  assert.equal(await activity.rollDamage({ isCritical: true }, dialog, { data: {} }), "rolled");
  assert.deepEqual(asked, [activity]);
  assert.deepEqual(Activity.calls[0].config, { isCritical: true, "technique-points": { maxWeaponDice: true } });
  assert.equal(Activity.calls[0].dialog, dialog);
  assert.equal(Activity.calls[0].activity, activity);
});

test("an injury answer reaches the damage message", async () => {
  const Activity = makeClass();
  wrapRollDamage(Activity, async () => "injury");
  const activity = Object.assign(new Activity(), makeActivity());
  await activity.rollDamage({ isCritical: true });
  assert.deepEqual(Activity.calls[0].config, { isCritical: true });
  assert.deepEqual(Activity.calls[0].message, { data: { flags: { "technique-points": { causesInjury: true } } } });
});

test("a damage roll without the choice rolls as before", async () => {
  const Activity = makeClass();
  let asked = 0;
  wrapRollDamage(Activity, async () => { asked++; return "max"; });
  const activity = Object.assign(new Activity(), makeActivity());
  const config = { isCritical: false };
  const dialog = {};
  const message = {};
  await activity.rollDamage(config, dialog, message);
  await activity.rollDamage();
  assert.equal(asked, 0);
  assert.equal(Activity.calls[0].config, config);
  assert.equal(Activity.calls[0].dialog, dialog);
  assert.equal(Activity.calls[0].message, message);
  assert.deepEqual([Activity.calls[1].config, Activity.calls[1].dialog, Activity.calls[1].message], [{}, {}, {}]);
});

test("a question that fails is logged and the damage still rolls", async () => {
  const Activity = makeClass();
  wrapRollDamage(Activity, async () => { throw new Error("closed"); });
  const activity = Object.assign(new Activity(), makeActivity());
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    assert.equal(await activity.rollDamage({ isCritical: true }), "rolled");
  } finally {
    console.error = original;
  }
  assert.deepEqual(Activity.calls[0].config, { isCritical: true });
  assert.match(logged[0][0], /technique-points \| Could not ask for a critical hit choice/);
});

test("nothing is wrapped without a damage roll to wrap", () => {
  assert.equal(wrapRollDamage(undefined), false);
  assert.equal(wrapRollDamage(class {}), false);
});

test("the hooks wrap dnd5e's attack activity and maximise marked rolls", async () => {
  assert.deepEqual(Object.keys(hooks).sort(), ["createChatMessage", "dnd5e.applyDamage", "dnd5e.preRollDamageV2", "init", "renderChatMessageHTML", "setup"]);

  const Activity = makeClass();
  globalThis.CONFIG = { DND5E: { activityTypes: { attack: { documentClass: Activity } } } };
  answer = "max";
  hooks.setup();
  const activity = Object.assign(new Activity(), makeActivity());
  await activity.rollDamage({ isCritical: true });
  const marked = { ...damageConfig(), ...Activity.calls[0].config };
  assert.equal(hooks["dnd5e.preRollDamageV2"](marked, {}, {}), undefined);
  assert.deepEqual(marked.rolls[1].parts, ["1d8min8", "1d10", "@mod", "@magicalBonus"]);

  const unmarked = damageConfig();
  hooks["dnd5e.preRollDamageV2"](unmarked, {}, {});
  assert.deepEqual(unmarked, damageConfig());
  assert.equal(hooks["dnd5e.preRollDamageV2"](undefined), undefined);
});

test("without dnd5e's attack activity the choice is off and a warning says so", () => {
  const logged = [];
  const original = console.warn;
  console.warn = (...args) => logged.push(args);
  try {
    globalThis.CONFIG = { DND5E: {} };
    hooks.setup();
    globalThis.CONFIG = {};
    hooks.setup();
  } finally {
    console.warn = original;
  }
  assert.equal(logged.length, 2);
  assert.match(logged[0][0], /technique-points \| Could not find dnd5e's attack activity/);
});
