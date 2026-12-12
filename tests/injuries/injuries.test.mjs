import { test } from "node:test";
import assert from "node:assert/strict";
import { i18n, makeActor, makeEffect } from "./helpers.mjs";
import { BODY_PARTS, SEVERITIES } from "../../scripts/injuries/rules.mjs";

globalThis.game = { i18n };

const { injuriesOf, injuryEffectData, addInjury } = await import("../../scripts/injuries/injuries.mjs");

test("reads the injuries from an actor's effects", () => {
  const leg = makeEffect({ id: "a" });
  const head = makeEffect({ id: "b", name: "Concussion", injury: { severity: "minor", part: "head" } });
  const bless = makeEffect({ id: "c", name: "Bless", injury: null });
  assert.deepEqual(injuriesOf(makeActor([leg, bless, head])), [
    { effect: leg, severity: "moderate", part: "leftLeg", permanent: false, active: true },
    { effect: head, severity: "minor", part: "head", permanent: false, active: true }
  ]);
});

test("marks permanent and disabled injuries", () => {
  const lost = makeEffect({ injury: { severity: "severe", part: "leftArm" } });
  const limp = makeEffect({ injury: { severity: "minor", part: "rightLeg", permanent: true } });
  const healed = makeEffect({ disabled: true });
  const [first, second, third] = injuriesOf(makeActor([lost, limp, healed]));
  assert.deepEqual([first.permanent, first.active], [true, true]);
  assert.deepEqual([second.permanent, second.active], [true, true]);
  assert.deepEqual([third.permanent, third.active], [false, false]);
});

test("skips effects whose injury data is not usable", () => {
  const effects = [
    makeEffect({ injury: { severity: "deadly" } }),
    makeEffect({ injury: { part: "tail" } }),
    makeEffect({ injury: { severity: undefined } }),
    { id: "x", name: "No flags" },
    { id: "y", name: "Other module", flags: { other: { injury: { severity: "minor", part: "head" } } } }
  ];
  assert.deepEqual(injuriesOf(makeActor(effects)), []);
});

test("an actor without effects has no injuries", () => {
  assert.deepEqual(injuriesOf(makeActor([])), []);
  assert.deepEqual(injuriesOf({}), []);
  assert.deepEqual(injuriesOf(undefined), []);
  assert.deepEqual(injuriesOf(null), []);
});

test("builds the effect for an injury", () => {
  assert.deepEqual(injuryEffectData({ severity: "minor", part: "leftLeg" }), {
    name: "Minor Injury: Left Leg",
    img: "icons/svg/blood.svg",
    flags: { "technique-points": { injury: { severity: "minor", part: "leftLeg", permanent: false } } }
  });
});

test("every severity and body part has a name", () => {
  for ( const severity of SEVERITIES ) {
    for ( const part of BODY_PARTS ) {
      const { name } = injuryEffectData({ severity, part });
      assert.match(name, /^(Minor|Moderate|Severe) Injury: (Left|Right)? ?(Leg|Arm|Torso|Head)$/, name);
    }
  }
});

test("a given name replaces the default one", () => {
  assert.equal(injuryEffectData({ severity: "moderate", part: "torso", name: "  Broken ribs " }).name, "Broken ribs");
  assert.equal(injuryEffectData({ severity: "moderate", part: "torso", name: "   " }).name, "Moderate Injury: Torso");
  assert.equal(injuryEffectData({ severity: "moderate", part: "torso", name: null }).name, "Moderate Injury: Torso");
});

test("records whether the injury is permanent", () => {
  const flag = injury => injuryEffectData(injury).flags["technique-points"].injury.permanent;
  assert.equal(flag({ severity: "minor", part: "head", permanent: true }), true);
  assert.equal(flag({ severity: "minor", part: "head", permanent: false }), false);
  assert.equal(flag({ severity: "severe", part: "head" }), true);
  assert.equal(flag({ severity: "severe", part: "head", permanent: false }), true);
});

test("an injury without a known severity or body part builds nothing", () => {
  for ( const injury of [{ severity: "minor" }, { part: "head" }, { severity: "bad", part: "head" },
    { severity: "minor", part: "roll" }, {}, undefined, null] ) {
    assert.equal(injuryEffectData(injury), null, JSON.stringify(injury));
  }
});

test("adding an injury creates one effect on the actor", async () => {
  const actor = makeActor();
  const created = await addInjury(actor, { severity: "severe", part: "rightArm", name: "Lost arm" });
  const expected = [{
    name: "Lost arm",
    img: "icons/svg/blood.svg",
    flags: { "technique-points": { injury: { severity: "severe", part: "rightArm", permanent: true } } }
  }];
  assert.deepEqual(actor.created, [["ActiveEffect", expected]]);
  assert.deepEqual(created, expected);
});

test("an unusable injury is not added", () => {
  const actor = makeActor();
  assert.equal(addInjury(actor, { severity: "minor", part: "tail" }), null);
  assert.deepEqual(actor.created, []);
});
