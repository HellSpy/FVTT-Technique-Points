import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const onceHooks = {};
globalThis.Hooks = { on: () => {}, once: (name, fn) => { onceHooks[name] = fn; } };

const { targetsOnlySelf, dropRepeatedSelf, wrapUsageProperties } = await import("../scripts/usage-tags.mjs");

class PropertyField {
  static getUsageProperties({ activation, duration, range, target } = {}) {
    const properties = [];
    if ( !activation?.type ) return properties;
    properties.push({ type: "activation" });
    if ( duration?.units ) properties.push({ type: "duration" });
    if ( range?.units ) properties.push({ type: "range" });
    if ( range?.reach ) properties.push({ type: "reach" });
    if ( target?.template.type || target?.affects.type ) properties.push({ type: "target" });
    return properties;
  }
}

const usage = ({ range = "self", affects = "self", template = "" } = {}) => ({
  activation: { type: "bonus" },
  duration: { units: "inst" },
  range: { units: range },
  target: { affects: { type: affects }, template: { type: template } }
});

const types = properties => properties.map(property => property.type);

function wrapped() {
  const field = class extends PropertyField {};
  assert.equal(wrapUsageProperties(field), true);
  return field;
}

test("a self range with a self target shows Self once", () => {
  assert.deepEqual(types(wrapped().getUsageProperties(usage())), ["activation", "duration", "range"]);
});

test("other targets keep their tag", () => {
  const field = wrapped();
  assert.deepEqual(types(field.getUsageProperties(usage({ affects: "creature" }))), ["activation", "duration", "range", "target"]);
  assert.deepEqual(types(field.getUsageProperties(usage({ range: "ft" }))), ["activation", "duration", "range", "target"]);
  assert.deepEqual(types(field.getUsageProperties(usage({ template: "cone" }))), ["activation", "duration", "range", "target"]);
});

test("usage with no activation or no data is left alone", () => {
  const field = wrapped();
  assert.deepEqual(field.getUsageProperties({}), []);
  assert.deepEqual(field.getUsageProperties(), []);
  assert.deepEqual(dropRepeatedSelf(undefined, usage()), undefined);
  assert.equal(targetsOnlySelf(), false);
});

test("wrapping does nothing without dnd5e's field", () => {
  assert.equal(wrapUsageProperties(undefined), false);
  assert.equal(wrapUsageProperties({}), false);
});

test("loading the module wraps dnd5e's usage tags", () => {
  const field = class extends PropertyField {};
  globalThis.dnd5e = { dataModels: { shared: { PropertyField: field } } };
  try {
    onceHooks.init();
    assert.deepEqual(types(field.getUsageProperties(usage())), ["activation", "duration", "range"]);
  } finally {
    delete globalThis.dnd5e;
  }
});

test("loading the module warns when dnd5e's usage tags are missing", t => {
  const warn = t.mock.method(console, "warn", () => {});
  onceHooks.init();
  assert.equal(warn.mock.callCount(), 1);
});

test("no technique shows the same Self tag twice", () => {
  const field = wrapped();
  const source = new URL("../packs/_source/techniques/", import.meta.url);
  const activities = fs.readdirSync(source, { recursive: true })
    .filter(name => name.endsWith(".json"))
    .map(name => JSON.parse(fs.readFileSync(new URL(name.replaceAll("\\", "/"), source), "utf8")))
    .flatMap(doc => Object.values(doc.system?.activities ?? {}));
  const label = (activity, type) => {
    if ( type === "range" ) return activity.range.units === "self" ? "Self" : activity.range.units;
    if ( type === "target" ) return (activity.target.affects.type === "self") && !activity.target.template.type ? "Self" : "other";
    return type;
  };
  let selfTargets = 0;
  for ( const activity of activities ) {
    if ( targetsOnlySelf(activity) ) selfTargets++;
    const labels = field.getUsageProperties(activity).map(property => label(activity, property.type));
    assert.equal(new Set(labels).size, labels.length, `${activity.name || activity._id} shows ${labels.join(", ")}`);
  }
  assert.ok(selfTargets > 0);
});
