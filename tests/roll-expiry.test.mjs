import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
globalThis.Hooks = {
  on: (name, fn) => { hooks[name] = fn; },
  once: (name, fn) => { hooks[name] = fn; }
};
globalThis.game = { userId: "me", user: { isActiveGM: true } };

const { NEXT_ROLL, registerNextRoll, rollsChanged, rollNamed, endsAfter, endAfterRoll } = await import("../scripts/roll-expiry.mjs");
const { TURN_END_EXPIRIES, endOnDamage, endForCombat } = await import("../scripts/damage-expiry.mjs");

const REFINED = "system.rolls.damage.mwak.bonus";
const MELEE_ATTACK = "system.rolls.attack.mwak.bonus";
const RANGED_ATTACK = "system.rolls.attack.rwak.bonus";
const BURST = { roll: "attack.mwak" };
const POINT_BLANK = { roll: "attack.rwak" };

function makeEffect(id, keys = [], { expiry = NEXT_ROLL, active = true, roll } = {}) {
  const flags = roll === undefined ? {} : { "technique-points": { endsAfterRoll: roll } };
  return { id, active, duration: { expiry }, flags, system: { changes: keys.map(key => ({ key, type: "add", value: "1" })) } };
}

function makeActor(effects, { owner = true, name = "Hero" } = {}) {
  const actor = {
    name,
    isOwner: owner,
    effects,
    deleted: [],
    deleteEmbeddedDocuments(type, ids) {
      actor.deleted.push([type, ids]);
      return Promise.resolve([]);
    }
  };
  return actor;
}

function makeActivity(actor, actionType = "mwak") {
  const activity = {
    actor,
    modes: [],
    getActionType(mode = "") {
      activity.modes.push(mode);
      if ( (actionType === "mwak") && (mode.startsWith("thrown") || (mode === "ranged")) ) return "rwak";
      return actionType;
    }
  };
  return activity;
}

const makeCombat = actors => ({ combatants: actors.map(actor => ({ actor })) });

const attackRolls = mode => [{ options: { attackMode: mode } }];
const damageRolls = mode => [{ data: { roll: { attack: { mode } } } }, { data: {} }];

test("the expiry event is added to foundry's list", () => {
  const config = {
    expiryEvents: { shortRest: "DND5E.EFFECT.Expiry.Type.ShortRest" },
    documentClass: { DURATIONLESS_EXPIRIES: new Set(["shortRest"]) }
  };
  registerNextRoll(config);
  assert.deepEqual(config.expiryEvents, {
    shortRest: "DND5E.EFFECT.Expiry.Type.ShortRest",
    nextRoll: "TECHNIQUEPOINTS.Expiry.NextRoll"
  });
  assert.deepEqual([...config.documentClass.DURATIONLESS_EXPIRIES], ["shortRest", "nextRoll"]);
});

test("the event is added even when the system has no duration-less list", () => {
  for ( const documentClass of [{}, undefined] ) {
    const config = { expiryEvents: {}, documentClass };
    registerNextRoll(config);
    assert.equal(config.expiryEvents[NEXT_ROLL], "TECHNIQUEPOINTS.Expiry.NextRoll");
  }
});

test("the event's label is in the language file", () => {
  const config = { expiryEvents: {} };
  registerNextRoll(config);
  const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
  const label = config.expiryEvents[NEXT_ROLL].split(".").reduce((value, key) => value?.[key], lang);
  assert.equal(label, "Next Roll or Turn End");
});

test("finds the attack and damage rolls an effect changes", () => {
  assert.deepEqual(rollsChanged(makeEffect("a", [REFINED, MELEE_ATTACK, "system.rolls.attack.bonus", "system.traits.dr.value"])), [
    { kind: "damage", actionType: "mwak" },
    { kind: "attack", actionType: "mwak" },
    { kind: "attack", actionType: null }
  ]);
  assert.deepEqual(rollsChanged({ changes: [{ key: RANGED_ATTACK }] }), [{ kind: "attack", actionType: "rwak" }]);
  for ( const key of ["system.rolls.ability.save.bonus", "system.rolls.damage.mwak", "system.rolls.attack.thrown.bonus", "", undefined] ) {
    assert.deepEqual(rollsChanged(makeEffect("a", [key])), [], String(key));
  }
  assert.deepEqual(rollsChanged({}), []);
});

test("an effect ends only after a roll it changes", () => {
  const refined = makeEffect("a", [REFINED]);
  assert.equal(endsAfter(refined, "damage", "mwak"), true);
  assert.equal(endsAfter(refined, "damage", "rwak"), false);
  assert.equal(endsAfter(refined, "attack", "mwak"), false);

  const melee = makeEffect("b", [MELEE_ATTACK]);
  assert.equal(endsAfter(melee, "attack", "mwak"), true);
  assert.equal(endsAfter(melee, "attack", "rwak"), false);
  assert.equal(endsAfter(melee, "damage", "mwak"), false);

  const anyAttack = makeEffect("c", ["system.rolls.attack.bonus"]);
  for ( const actionType of ["mwak", "rsak", null] ) assert.equal(endsAfter(anyAttack, "attack", actionType), true);
  assert.equal(endsAfter(anyAttack, "damage", "mwak"), false);
});

test("a flag names the roll that ends an effect", () => {
  assert.deepEqual(rollNamed(makeEffect("a", [], { roll: "attack.rwak" })), [{ kind: "attack", actionType: "rwak" }]);
  assert.deepEqual(rollNamed(makeEffect("a", [], { roll: "damage" })), [{ kind: "damage", actionType: null }]);
  for ( const roll of ["", "attack.thrown", "save", "attack.rwak.bonus", true, 1, null, ["attack"]] ) {
    assert.deepEqual(rollNamed(makeEffect("a", [], { roll })), [], String(roll));
  }
  assert.deepEqual(rollNamed({}), []);

  const ranged = makeEffect("b", [], { roll: "attack.rwak" });
  assert.equal(endsAfter(ranged, "attack", "rwak"), true);
  assert.equal(endsAfter(ranged, "attack", "mwak"), false);
  assert.equal(endsAfter(ranged, "damage", "rwak"), false);

  const anyDamage = makeEffect("c", [], { roll: "damage" });
  for ( const actionType of ["mwak", "rsak", null] ) assert.equal(endsAfter(anyDamage, "damage", actionType), true);
  assert.equal(endsAfter(anyDamage, "attack", "mwak"), false);
});

test("the flag wins over the rolls an effect changes", () => {
  const effect = makeEffect("a", [REFINED], { roll: "attack.mwak" });
  assert.equal(endsAfter(effect, "attack", "mwak"), true);
  assert.equal(endsAfter(effect, "damage", "mwak"), false);

  const unreadable = makeEffect("b", [REFINED], { roll: "nonsense" });
  assert.equal(endsAfter(unreadable, "damage", "mwak"), true);
  assert.equal(endsAfter(unreadable, "attack", "mwak"), false);
});

test("burst, point blank and marksman end after their own attack roll", async () => {
  const technique = (file, id) => {
    const [effect] = JSON.parse(readFileSync(new URL(`../packs/_source/techniques/${file}.json`, import.meta.url), "utf8")).effects;
    return { ...effect, id, active: true };
  };
  const effects = () => [
    technique("sword-god/sg-burst", "burst"),
    technique("outlaw/ol-point-blank", "point-blank"),
    technique("deadeye/de-marksman", "marksman")
  ];
  const sword = makeActor(effects());
  await endAfterRoll("damage", damageRolls("oneHanded"), { subject: makeActivity(sword) });
  await endAfterRoll("attack", attackRolls("oneHanded"), { subject: makeActivity(sword) });
  assert.deepEqual(sword.deleted, [["ActiveEffect", ["burst"]]]);

  const bow = makeActor(effects());
  await endAfterRoll("damage", damageRolls(undefined), { subject: makeActivity(bow, "rwak") });
  await endAfterRoll("attack", attackRolls(undefined), { subject: makeActivity(bow, "rwak") });
  assert.deepEqual(bow.deleted, [["ActiveEffect", ["point-blank", "marksman"]]]);
});

test("an effect that changes no roll ends after any attack or damage roll", () => {
  for ( const effect of [makeEffect("a"), makeEffect("b", ["system.traits.dr.value"]), { id: "c" }] ) {
    assert.equal(endsAfter(effect, "attack", "mwak"), true);
    assert.equal(endsAfter(effect, "damage", null), true);
  }
});

test("a melee damage roll ends refined strike and leaves the rest", async () => {
  const actor = makeActor([
    makeEffect("refined", [REFINED]),
    makeEffect("burst", [], BURST),
    makeEffect("ranged", ["system.rolls.damage.rwak.bonus"]),
    makeEffect("momentum", [REFINED], { expiry: "damageOrTurnEnd" }),
    makeEffect("timed", [REFINED], { expiry: null }),
    makeEffect("marker")
  ]);
  const activity = makeActivity(actor);
  await endAfterRoll("damage", damageRolls("oneHanded"), { subject: activity });
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["refined", "marker"]]]);
  assert.deepEqual(activity.modes, ["oneHanded"]);
});

test("a melee attack roll ends burst, hit or miss, and leaves point blank", async () => {
  const actor = makeActor([makeEffect("burst", [], BURST), makeEffect("point-blank", [], POINT_BLANK), makeEffect("refined", [REFINED])]);
  const activity = makeActivity(actor);
  await endAfterRoll("attack", attackRolls("twoHanded"), { subject: activity });
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["burst"]]]);
  assert.deepEqual(activity.modes, ["twoHanded"]);
});

test("the attack mode decides the kind of attack", async () => {
  const thrown = makeActor([makeEffect("burst", [], BURST), makeEffect("point-blank", [], POINT_BLANK)]);
  await endAfterRoll("attack", attackRolls("thrown"), { subject: makeActivity(thrown) });
  assert.deepEqual(thrown.deleted, [["ActiveEffect", ["point-blank"]]]);

  const bow = makeActor([makeEffect("burst", [], BURST), makeEffect("point-blank", [], POINT_BLANK)]);
  await endAfterRoll("attack", attackRolls(undefined), { subject: makeActivity(bow, "rwak") });
  assert.deepEqual(bow.deleted, [["ActiveEffect", ["point-blank"]]]);

  const sword = makeActor([makeEffect("refined", [REFINED])]);
  await endAfterRoll("damage", [{}], { subject: makeActivity(sword) });
  assert.deepEqual(sword.deleted, [["ActiveEffect", ["refined"]]]);
});

test("a roll from an activity with no attack ends only general effects", async () => {
  const actor = makeActor([makeEffect("refined", [REFINED]), makeEffect("any", ["system.rolls.damage.bonus"]), makeEffect("marker")]);
  await endAfterRoll("damage", damageRolls(undefined), { subject: { actor } });
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["any", "marker"]]]);
});

test("inactive effects are left alone", async () => {
  const actor = makeActor([makeEffect("a", [REFINED], { active: false }), makeEffect("b", [REFINED])]);
  await endAfterRoll("damage", damageRolls(""), { subject: makeActivity(actor) });
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["b"]]]);
});

test("nothing is deleted when no effect ends", () => {
  const actor = makeActor([makeEffect("a", [], BURST), makeEffect("b", [REFINED], { expiry: "turnEnd" })]);
  assert.equal(endAfterRoll("damage", damageRolls(""), { subject: makeActivity(actor) }), null);
  assert.equal(endAfterRoll("damage", damageRolls(""), { subject: makeActivity(makeActor([])) }), null);
  assert.equal(endAfterRoll("damage", damageRolls(""), { subject: makeActivity(makeActor(undefined)) }), null);
  assert.deepEqual(actor.deleted, []);
});

test("only an owner of the actor ends its effects", () => {
  const actor = makeActor([makeEffect("a", [REFINED])], { owner: false });
  assert.equal(endAfterRoll("damage", damageRolls(""), { subject: makeActivity(actor) }), null);
  assert.deepEqual(actor.deleted, []);
  for ( const data of [{ subject: null }, { subject: {} }, {}, undefined] ) {
    assert.equal(endAfterRoll("attack", attackRolls(""), data), null);
  }
});

test("the end of a turn or combat ends the effects too", async () => {
  assert.equal(TURN_END_EXPIRIES.has(NEXT_ROLL), true);
  const actor = makeActor([
    makeEffect("refined", [REFINED]),
    makeEffect("combat-roll", ["system.traits.dr.value"], { expiry: "damageOrTurnEnd" }),
    makeEffect("off", [], { ...BURST, active: false }),
    makeEffect("timed", [], { ...BURST, expiry: null })
  ]);
  await Promise.all(endForCombat(makeCombat([actor])));
  assert.deepEqual(actor.deleted, [["ActiveEffect", ["refined", "combat-roll"]]]);
});

test("taking damage does not end the effects", () => {
  const actor = makeActor([makeEffect("refined", [REFINED]), makeEffect("burst", [], BURST)]);
  assert.equal(endOnDamage(actor, "me"), null);
  assert.deepEqual(actor.deleted, []);
});

test("a failed delete is reported and does not throw", async () => {
  const actor = makeActor([makeEffect("a", [REFINED])]);
  actor.deleteEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await endAfterRoll("damage", damageRolls(""), { subject: makeActivity(actor) });
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 1);
  assert.match(logged[0][0], /technique-points \| Could not end effects on Hero/);
});

test("the hooks are wired to dnd5e's attack and damage rolls", async () => {
  globalThis.CONFIG = { ActiveEffect: { expiryEvents: {}, documentClass: { DURATIONLESS_EXPIRIES: new Set() } } };
  assert.equal(hooks.init(), undefined);
  assert.equal(CONFIG.ActiveEffect.expiryEvents[NEXT_ROLL], "TECHNIQUEPOINTS.Expiry.NextRoll");
  assert.equal(CONFIG.ActiveEffect.documentClass.DURATIONLESS_EXPIRIES.has(NEXT_ROLL), true);

  const attacker = makeActor([makeEffect("burst", [], BURST), makeEffect("refined", [REFINED])]);
  assert.equal(hooks["dnd5e.rollAttackV2"](attackRolls(""), { subject: makeActivity(attacker), ammoUpdate: null }), undefined);
  assert.equal(hooks["dnd5e.rollAttackV2"](attackRolls(""), { subject: null, ammoUpdate: null }), undefined);
  await Promise.resolve();
  assert.deepEqual(attacker.deleted, [["ActiveEffect", ["burst"]]]);

  const striker = makeActor([makeEffect("refined", [REFINED])]);
  assert.equal(hooks["dnd5e.rollDamageV2"](damageRolls(""), { subject: makeActivity(striker) }), undefined);
  assert.equal(hooks["dnd5e.rollDamageV2"](damageRolls("")), undefined);
  await Promise.resolve();
  assert.deepEqual(striker.deleted, [["ActiveEffect", ["refined"]]]);

  const turn = makeActor([makeEffect("burst", [], BURST)]);
  assert.equal(hooks.combatTurnChange(makeCombat([turn]), {}, {}), undefined);
  const ended = makeActor([makeEffect("point-blank", [], POINT_BLANK)]);
  assert.equal(hooks.deleteCombat(makeCombat([ended]), {}, "me"), undefined);
  await Promise.resolve();
  assert.deepEqual(turn.deleted, [["ActiveEffect", ["burst"]]]);
  assert.deepEqual(ended.deleted, [["ActiveEffect", ["point-blank"]]]);
});
