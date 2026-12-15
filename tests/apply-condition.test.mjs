import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const hooks = {};
const created = [];
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; } };
globalThis.CONFIG = {
  DND5E: { conditionTypes: { blinded: { name: "Blinded" }, prone: { name: "Prone" } } },
  statusEffects: {
    blinded: { id: "blinded", _id: "dnd5eblinded0000", name: "Blinded", img: "blinded.svg" },
    prone: { id: "prone", _id: "dnd5eprone000000", name: "Prone", img: "prone.svg" },
    coverHalf: { id: "coverHalf", _id: "dnd5ecoverHalf00", name: "Half Cover", img: "cover.svg" }
  }
};
globalThis.ActiveEffect = {
  implementation: {
    fromStatusEffect: async id => ({
      toObject: () => ({ _id: null, name: CONFIG.statusEffects[id].name, img: CONFIG.statusEffects[id].img, type: "condition",
        system: { type: id }, statuses: [id], description: "@Embed[rules inline]", duration: { value: null },
        _stats: { coreVersion: "14.368" }, flags: {} })
    }),
    create: async (data, options) => { created.push({ data, options }); return data; }
  }
};

const { conditionOf, applyCondition, replaceWithCondition } = await import("../scripts/apply-condition.mjs");

const diversion = JSON.parse(readFileSync(new URL("../packs/_source/techniques/north-god/ng-unfair-diversion.json", import.meta.url), "utf8"));
const clone = value => JSON.parse(JSON.stringify(value));
const SOURCE = "Actor.a.Item.b.ActiveEffect.c";

function makeActor(effectIds = []) {
  return { documentName: "Actor", name: "Bandit", effects: new Map(effectIds.map(id => [id, {}])) };
}

function makeEffect({ data = diversion.effects[0], parent = makeActor() } = {}) {
  const source = { ...clone(data), duration: { value: 1, units: "rounds", expiry: "turnStart", expired: false },
    _stats: { duplicateSource: SOURCE, compendiumSource: null }, flags: { ...clone(data.flags), dnd5e: { scaling: 0 } } };
  return { ...source, _source: source, statuses: new Set(source.statuses), parent };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

test("unfair diversion's effect is applied as dnd5e's blinded condition", () => {
  assert.equal(conditionOf(makeEffect()), "blinded");
});

test("only a flagged effect with one condition, landing on an actor, is replaced", () => {
  const effect = diversion.effects[0];
  const cases = {
    unflagged: makeEffect({ data: { ...effect, flags: {} } }),
    flagOff: makeEffect({ data: { ...effect, flags: { "technique-points": { asCondition: false } } } }),
    onItem: makeEffect({ parent: { documentName: "Item", effects: new Map() } }),
    twoStatuses: makeEffect({ data: { ...effect, statuses: ["blinded", "prone"] } }),
    noStatus: makeEffect({ data: { ...effect, statuses: [] } }),
    notCondition: makeEffect({ data: { ...effect, statuses: ["coverHalf"] } }),
    unknown: makeEffect({ data: { ...effect, statuses: ["dazed"] } })
  };
  for ( const [name, value] of Object.entries(cases) ) assert.equal(conditionOf(value), null, name);
  assert.equal(conditionOf(undefined), null);
});

test("the condition keeps dnd5e's id, name and rules, and takes the technique's duration and source", async () => {
  created.length = 0;
  const actor = makeActor();
  const effect = makeEffect({ parent: actor });
  await applyCondition(actor, "blinded", effect._source);
  assert.equal(created.length, 1);
  const [{ data, options }] = created;
  assert.deepEqual(options, { parent: actor, keepId: true });
  assert.equal(data._id, "dnd5eblinded0000");
  assert.equal(data.name, "Blinded");
  assert.equal(data.img, "blinded.svg");
  assert.equal(data.type, "condition");
  assert.deepEqual(data.statuses, ["blinded"]);
  assert.equal(data.description, "@Embed[rules inline]");
  assert.deepEqual(data.duration, effect._source.duration);
  assert.notEqual(data.duration, effect._source.duration);
  assert.equal(data._stats.duplicateSource, SOURCE);
  assert.equal(data._stats.coreVersion, "14.368");
  assert.deepEqual(data.flags, { dnd5e: { scaling: 0 } });
});

test("a creature that already has the condition keeps it as it is", async () => {
  created.length = 0;
  assert.equal(await applyCondition(makeActor(["dnd5eblinded0000"]), "blinded", makeEffect()._source), null);
  assert.equal(created.length, 0);
});

test("the hook blocks the technique's effect and creates the condition instead", async () => {
  created.length = 0;
  const actor = makeActor();
  assert.equal(hooks.preCreateActiveEffect(makeEffect({ parent: actor }), {}, {}, "user"), false);
  await settle();
  assert.equal(created.length, 1);
  assert.equal(created[0].options.parent, actor);
  assert.equal(created[0].data._id, "dnd5eblinded0000");
});

test("the hook leaves every other effect alone", async () => {
  created.length = 0;
  const other = makeEffect({ data: { ...diversion.effects[0], flags: {} } });
  assert.equal(hooks.preCreateActiveEffect(other, {}, {}, "user"), undefined);
  assert.equal(replaceWithCondition(undefined), false);
  await settle();
  assert.equal(created.length, 0);
});

test("a failed create is logged, not thrown", async t => {
  const error = t.mock.method(console, "error", () => {});
  const create = ActiveEffect.implementation.create;
  ActiveEffect.implementation.create = async () => { throw new Error("no permission"); };
  try {
    assert.equal(replaceWithCondition(makeEffect()), true);
    await settle();
    assert.equal(error.mock.callCount(), 1);
    assert.match(error.mock.calls[0].arguments[0], /Could not give Bandit the blinded condition/);
  } finally {
    ActiveEffect.implementation.create = create;
  }
});
