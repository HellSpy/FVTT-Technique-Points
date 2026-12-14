import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = {
  on: (name, fn) => { hooks[name] = fn; },
  once: (name, fn) => { hooks[name] = fn; }
};
globalThis.game = { userId: "me", user: { isActiveGM: true } };

const { EXPIRY_EVENT, TURN_END_EXPIRIES, registerExpiry, endEffects, endOnDamage, endForCombat } = await import("../scripts/damage-expiry.mjs");

class Collection extends Map {
  [Symbol.iterator]() {
    return this.values();
  }
}

function makeEffect(id, { expiry = EXPIRY_EVENT, active = true } = {}) {
  return { id, active, duration: { expiry } };
}

function makeActor(effects, name = "Hero") {
  const actor = {
    name,
    effects,
    deleted: [],
    deleteEmbeddedDocuments(type, ids) {
      actor.deleted.push([type, ids]);
      return Promise.resolve([]);
    }
  };
  return actor;
}

function makeCombat(actors) {
  return { combatants: new Collection(actors.map((actor, index) => [`c${index}`, { actor }])) };
}

test("the expiry event is added to foundry's list", () => {
  const config = {
    expiryEvents: { shortRest: "DND5E.EFFECT.Expiry.Type.ShortRest" },
    documentClass: { DURATIONLESS_EXPIRIES: new Set(["shortRest"]) }
  };
  registerExpiry(config);
  assert.deepEqual(config.expiryEvents, {
    shortRest: "DND5E.EFFECT.Expiry.Type.ShortRest",
    damageOrTurnEnd: "TECHNIQUEPOINTS.Expiry.DamageOrTurnEnd"
  });
  assert.deepEqual([...config.documentClass.DURATIONLESS_EXPIRIES], ["shortRest", "damageOrTurnEnd"]);
});

test("the event is added even when the system has no duration-less list", () => {
  for ( const documentClass of [{}, undefined] ) {
    const config = { expiryEvents: {}, documentClass };
    registerExpiry(config);
    assert.equal(config.expiryEvents[EXPIRY_EVENT], "TECHNIQUEPOINTS.Expiry.DamageOrTurnEnd");
  }
});

test("the event's label is in the language file", () => {
  const config = { expiryEvents: {} };
  registerExpiry(config);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  const label = config.expiryEvents[EXPIRY_EVENT].split(".").reduce((value, key) => value?.[key], lang);
  assert.equal(label, "Damage Taken or Turn End");
});

test("ends the effects that use the event", async () => {
  const actor = makeActor([
    makeEffect("a"),
    makeEffect("b", { expiry: "turnStart" }),
    makeEffect("c", { expiry: null }),
    { id: "d", active: true },
    makeEffect("e")
  ]);
  await endEffects(actor);
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["a", "e"]]]);
});

test("inactive effects are left alone", async () => {
  const actor = makeActor([makeEffect("a", { active: false }), makeEffect("b")]);
  await endEffects(actor);
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["b"]]]);
});

test("nothing is deleted when no effect uses the event", () => {
  const actor = makeActor([makeEffect("a", { expiry: "turnEnd" }), makeEffect("b", { active: false })]);
  assert.equal(endEffects(actor), null);
  assert.equal(endEffects(makeActor([])), null);
  assert.equal(endEffects(makeActor(undefined)), null);
  assert.equal(endEffects(undefined), null);
  assert.equal(endEffects(null), null);
  assert.deepEqual(actor.deleted, []);
});

test("damage ends the effects for the user who applied it", async () => {
  const actor = makeActor([makeEffect("a")]);
  assert.equal(endOnDamage(actor, "someone-else"), null);
  assert.equal(endOnDamage(actor, undefined), null);
  assert.deepEqual(actor.deleted, []);
  await endOnDamage(actor, "me");
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["a"]]]);
});

test("a turn change ends the effects of every actor in the combat once", async () => {
  const hero = makeActor([makeEffect("a")]);
  const foe = makeActor([makeEffect("b"), makeEffect("c", { expiry: "turnStart" })], "Foe");
  const bystander = makeActor([makeEffect("d", { expiry: null })], "Bystander");
  const results = endForCombat(makeCombat([hero, foe, hero, null, bystander]));
  assert.equal(results.length, 2);
  await Promise.all(results);
  assert.deepEqual(hero.deleted, [["ActiveEffect", ["a"]]]);
  assert.deepEqual(foe.deleted, [["ActiveEffect", ["b"]]]);
  assert.deepEqual(bystander.deleted, []);
});

test("a turn change also ends the other events that end with the turn", async () => {
  assert.deepEqual([...TURN_END_EXPIRIES], [EXPIRY_EVENT]);
  TURN_END_EXPIRIES.add("nextRoll");
  try {
    const hero = makeActor([makeEffect("a"), makeEffect("b", { expiry: "nextRoll" }), makeEffect("c", { expiry: "turnStart" })]);
    await Promise.all(endForCombat(makeCombat([hero])));
    assert.deepEqual(hero.deleted, [["ActiveEffect", ["a", "b"]]]);

    const damaged = makeActor([makeEffect("a"), makeEffect("b", { expiry: "nextRoll" })]);
    await endOnDamage(damaged, "me");
    assert.deepEqual(damaged.deleted, [["ActiveEffect", ["a"]]]);
  } finally {
    TURN_END_EXPIRIES.delete("nextRoll");
  }
});

test("ends only the events it is given", async () => {
  const actor = makeActor([makeEffect("a"), makeEffect("b", { expiry: "nextRoll" }), makeEffect("c", { expiry: "turnEnd" })]);
  await endEffects(actor, ["nextRoll", "turnEnd"]);
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["b", "c"]]]);
});

test("only the active gm ends effects on a turn change", () => {
  const hero = makeActor([makeEffect("a")]);
  const original = game.user;
  try {
    for ( const user of [{ isActiveGM: false }, {}, undefined] ) {
      game.user = user;
      assert.deepEqual(endForCombat(makeCombat([hero])), []);
    }
  } finally {
    game.user = original;
  }
  assert.deepEqual(hero.deleted, []);
});

test("a combat without combatants ends nothing", () => {
  assert.deepEqual(endForCombat(makeCombat([])), []);
  assert.deepEqual(endForCombat({}), []);
  assert.deepEqual(endForCombat(undefined), []);
});

test("a failed delete is reported and does not throw", async () => {
  const actor = makeActor([makeEffect("a")]);
  actor.deleteEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await endEffects(actor);
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0][0], /technique-points \| Could not end effects on Hero/);
});

test("the hooks are wired to dnd5e and foundry events", async () => {
  globalThis.CONFIG = { ActiveEffect: { expiryEvents: {}, documentClass: { DURATIONLESS_EXPIRIES: new Set() } } };
  assert.equal(hooks.init(), undefined);
  assert.equal(CONFIG.ActiveEffect.expiryEvents[EXPIRY_EVENT], "TECHNIQUEPOINTS.Expiry.DamageOrTurnEnd");
  assert.equal(CONFIG.ActiveEffect.documentClass.DURATIONLESS_EXPIRIES.has(EXPIRY_EVENT), true);

  const damaged = makeActor([makeEffect("a")]);
  assert.equal(hooks["dnd5e.damageActor"](damaged, { total: -4 }, {}, "me"), undefined);
  assert.equal(hooks["dnd5e.damageActor"](damaged, { total: -4 }, {}, "someone-else"), undefined);

  const turn = makeActor([makeEffect("b")]);
  assert.equal(hooks.combatTurnChange(makeCombat([turn]), {}, {}), undefined);

  const ended = makeActor([makeEffect("c")]);
  assert.equal(hooks.deleteCombat(makeCombat([ended]), {}, "me"), undefined);

  await Promise.resolve();
  assert.deepEqual(damaged.deleted, [["ActiveEffect", ["a"]]]);
  assert.deepEqual(turn.deleted, [["ActiveEffect", ["b"]]]);
  assert.deepEqual(ended.deleted, [["ActiveEffect", ["c"]]]);
});
