import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = {
  on: (name, fn) => { (hooks[name] ??= []).push(fn); },
  once: (name, fn) => { (hooks[name] ??= []).push(fn); }
};
globalThis.game = { i18n: { localize: key => key } };

const { ignoresInjurySpeed, skipsChange, wrapShouldApplyChange } = await import("../../scripts/injuries/ignore-speed.mjs");
const { PRESETS } = await import("../../scripts/injuries/presets.mjs");

const beastStep = JSON.parse(readFileSync(new URL("../../packs/_source/techniques/north-god/ng-beast-step.json", import.meta.url), "utf8"));
const clone = value => JSON.parse(JSON.stringify(value));
const LIMP = PRESETS.minor.leg.find(preset => preset.id === "limp").changes[0];
const FLAG = beastStep.effects[0].system.changes.find(change => change.key.startsWith("flags."));

function makeEffectClass() {
  return class Effect {
    constructor({ flags = {}, changes = [], active = true, parent = null } = {}) {
      Object.assign(this, { flags, active, parent, system: { changes } });
    }

    shouldApplyChange(change, options) {
      return (change.phase ?? "initial") === options?.phase;
    }
  };
}

function makeActor(...effects) {
  const actor = { effects, allApplicableEffects: function*() { yield* this.effects; } };
  for ( const effect of effects ) effect.parent = actor;
  return actor;
}

const injury = (Effect, changes = [LIMP]) => new Effect({ flags: { "technique-points": { injury: { severity: "minor", part: "leftLeg" } } }, changes });
const beast = (Effect, { value = FLAG.value, active = true } = {}) => new Effect({ changes: [...clone(beastStep.effects[0].system.changes)
  .map(change => change.key === FLAG.key ? { ...change, value } : change)], active });

test("beast step sets the flag this module reads", () => {
  assert.equal(FLAG.key, "flags.technique-points.ignoreInjurySpeed");
  assert.equal(FLAG.type, "override");
  assert.equal(FLAG.value, "true");
  assert.equal(LIMP.key, "system.attributes.movement.bonus");
});

test("while beast step is active, an injury's speed changes are skipped", () => {
  const Effect = makeEffectClass();
  const limp = injury(Effect, [LIMP, { key: "system.attributes.movement.speeds.walk", type: "override", value: "0" }]);
  makeActor(limp, beast(Effect));
  for ( const change of limp.system.changes ) assert.equal(skipsChange(limp, change), true, change.key);
});

test("without an active beast step, injuries slow as usual", () => {
  const Effect = makeEffectClass();
  for ( const [name, other] of [["none", null], ["inactive", beast(Effect, { active: false })], ["off", beast(Effect, { value: "false" })]] ) {
    const limp = injury(Effect);
    makeActor(...[limp, other].filter(Boolean));
    assert.equal(skipsChange(limp, LIMP), false, name);
  }
  assert.equal(ignoresInjurySpeed(undefined), false);
  assert.equal(skipsChange(injury(Effect), LIMP), false);
});

test("other injury changes, and speed changes that are not from injuries, still apply", () => {
  const Effect = makeEffectClass();
  const hurt = injury(Effect, [{ key: "system.attributes.hp.tempmax", type: "add", value: "-5" }]);
  const boots = new Effect({ changes: [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }] });
  const step = beast(Effect);
  makeActor(hurt, boots, step);
  assert.equal(skipsChange(hurt, hurt.system.changes[0]), false);
  assert.equal(skipsChange(boots, boots.system.changes[0]), false);
  for ( const change of step.system.changes ) assert.equal(skipsChange(step, change), false, change.key);
  assert.equal(skipsChange(undefined, LIMP), false);
  assert.equal(skipsChange(hurt, undefined), false);
});

test("the wrapped check skips injury speed and keeps everything else", () => {
  const Effect = makeEffectClass();
  assert.equal(wrapShouldApplyChange(Effect), true);
  const limp = injury(Effect);
  const actor = makeActor(limp);
  assert.equal(limp.shouldApplyChange(LIMP, { phase: "initial" }), true);
  assert.equal(limp.shouldApplyChange(LIMP, { phase: "final" }), false);
  actor.effects.push(beast(Effect));
  assert.equal(limp.shouldApplyChange(LIMP, { phase: "initial" }), false);
  assert.equal(wrapShouldApplyChange(undefined), false);
  assert.equal(wrapShouldApplyChange(class {}), false);
});

test("the module wraps dnd5e's effects when the game starts, or warns", t => {
  const init = hooks.init.at(-1);
  const Effect = makeEffectClass();
  globalThis.CONFIG = { ActiveEffect: { documentClass: Effect } };
  init();
  const limp = injury(Effect);
  makeActor(limp, beast(Effect));
  assert.equal(limp.shouldApplyChange(LIMP, { phase: "initial" }), false);

  const warn = t.mock.method(console, "warn", () => {});
  globalThis.CONFIG = { ActiveEffect: {} };
  init();
  assert.equal(warn.mock.callCount(), 1);
  delete globalThis.CONFIG;
});
