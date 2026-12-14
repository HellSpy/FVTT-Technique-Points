import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = {
  on: (name, fn) => { (hooks[name] ??= []).push(fn); },
  once: (name, fn) => { (hooks[name] ??= []).push(fn); }
};
globalThis.game = { i18n: { localize: key => key } };

const { meleeProficient, wrapProficiency } = await import("../scripts/melee-proficiency.mjs");

const versatile = JSON.parse(readFileSync(new URL("../packs/_source/techniques/north-god/ng-versatile-armaments.json", import.meta.url), "utf8"));
const FLAG = versatile.effects[0].system.changes[0];
const NO_FLAG = Symbol("no flag");

function makeWeaponData() {
  return class WeaponData {
    constructor({ type = "martialM", proficient = null, flag = FLAG.value, base = 0 } = {}) {
      const flags = flag === NO_FLAG ? {} : { "technique-points": { meleeProficiency: flag } };
      Object.assign(this, { type: { value: type }, proficient, base, parent: { actor: { flags } } });
    }

    get proficiencyMultiplier() {
      if ( Number.isFinite(this.proficient) ) return this.proficient;
      return this.base;
    }
  };
}

test("the versatile armaments change sets the flag this module reads", () => {
  assert.equal(FLAG.key, "flags.technique-points.meleeProficiency");
  assert.equal(FLAG.type, "override");
  assert.equal(FLAG.value, "true");
});

test("melee and improvised weapons count when the flag is on", () => {
  const WeaponData = makeWeaponData();
  for ( const type of ["simpleM", "martialM", "improv"] ) assert.equal(meleeProficient(new WeaponData({ type })), true, type);
  for ( const type of ["simpleR", "martialR", "natural", "siege", ""] ) {
    assert.equal(meleeProficient(new WeaponData({ type })), false, String(type));
  }
  for ( const flag of [NO_FLAG, "false", "0", "", false, null] ) {
    assert.equal(meleeProficient(new WeaponData({ flag })), false, String(flag));
  }
  assert.equal(meleeProficient(new WeaponData({ flag: true })), true);
  assert.equal(meleeProficient(new WeaponData({ proficient: 0 })), false);
  assert.equal(meleeProficient(undefined), false);
  assert.equal(meleeProficient({ type: { value: "martialM" } }), false);
});

test("wrapped weapons become proficient only where the flag reaches", () => {
  const WeaponData = makeWeaponData();
  assert.equal(wrapProficiency(WeaponData), true);
  assert.equal(new WeaponData().proficiencyMultiplier, 1);
  assert.equal(new WeaponData({ type: "improv" }).proficiencyMultiplier, 1);
  assert.equal(new WeaponData({ type: "martialR" }).proficiencyMultiplier, 0);
  assert.equal(new WeaponData({ flag: NO_FLAG }).proficiencyMultiplier, 0);
  assert.equal(new WeaponData({ proficient: 0 }).proficiencyMultiplier, 0);
  assert.equal(new WeaponData({ proficient: 1, flag: NO_FLAG }).proficiencyMultiplier, 1);
  assert.equal(new WeaponData({ base: 1, type: "martialR" }).proficiencyMultiplier, 1);
});

test("a subclass of the weapon data is wrapped through its parent's getter", () => {
  const Parent = makeWeaponData();
  class Child extends Parent {}
  assert.equal(wrapProficiency(Child), true);
  assert.equal(new Child().proficiencyMultiplier, 1);
  assert.equal(new Parent().proficiencyMultiplier, 0);
});

test("without a weapon proficiency getter nothing is wrapped", () => {
  assert.equal(wrapProficiency(undefined), false);
  assert.equal(wrapProficiency(class {}), false);
  class Plain {}
  Plain.prototype.proficiencyMultiplier = 1;
  assert.equal(wrapProficiency(Plain), false);
});

test("the module wraps dnd5e's weapon data when the game starts, or warns", t => {
  const init = hooks.init.at(-1);
  const WeaponData = makeWeaponData();
  globalThis.CONFIG = { Item: { dataModels: { weapon: WeaponData } } };
  init();
  assert.equal(new WeaponData().proficiencyMultiplier, 1);

  const warn = t.mock.method(console, "warn", () => {});
  globalThis.CONFIG = { Item: {} };
  init();
  assert.equal(warn.mock.callCount(), 1);
  delete globalThis.CONFIG;
});
