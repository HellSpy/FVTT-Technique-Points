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
    img: "icons/skills/wounds/blood-drip-droplet-red.webp",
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

test("a picked injury gives the effect its name and icon", () => {
  assert.deepEqual(injuryEffectData({ severity: "minor", part: "head", preset: "concussion" }), {
    name: "Concussion",
    img: "modules/technique-points/icons/injuries/concussion.webp",
    flags: { "technique-points": { injury: { severity: "minor", part: "head", permanent: false } } }
  });
  const lost = injuryEffectData({ severity: "severe", part: "leftArm", preset: "lostArm" });
  assert.equal(lost.name, "Lost Arm");
  assert.equal(lost.img, "icons/commodities/biological/hand-yellow-red.webp");
});

test("a given name wins over the picked injury", () => {
  const data = injuryEffectData({ severity: "moderate", part: "torso", preset: "brokenRibs", name: "Cracked ribs" });
  assert.equal(data.name, "Cracked ribs");
  assert.equal(data.img, "modules/technique-points/icons/injuries/broken_ribs.webp");
});

test("the minor leg injury slows the character", () => {
  const data = injuryEffectData({ severity: "minor", part: "rightLeg", preset: "limp" });
  assert.equal(data.name, "Limp");
  assert.equal(data.description, "<p>-5 movement speed, and a chance of falling prone when dashing.</p>");
  assert.deepEqual(data.system, { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }] });

  data.system.changes[0].value = "-10";
  const again = injuryEffectData({ severity: "minor", part: "leftLeg", preset: "limp" });
  assert.equal(again.system.changes[0].value, "-5");
});

test("an injury described in the rules carries that description", () => {
  const data = injuryEffectData({ severity: "minor", part: "leftArm", preset: "unsteadyHand" });
  assert.equal(data.description, "<p>Disadvantage on checks that require precision with your hands.</p>");
  assert.equal("system" in data, false);
});

test("a pick that does not fit the severity or body part is ignored", () => {
  for ( const injury of [
    { severity: "minor", part: "torso", preset: "concussion" },
    { severity: "moderate", part: "leftLeg", preset: "limp" },
    { severity: "minor", part: "head", preset: "" },
    { severity: "minor", part: "head", preset: "nothing" }
  ] ) {
    const data = injuryEffectData(injury);
    assert.match(data.name, /^(Minor|Moderate) Injury: /, JSON.stringify(injury));
    assert.deepEqual(Object.keys(data), ["name", "img", "flags"]);
    assert.equal(data.img, "icons/skills/wounds/blood-drip-droplet-red.webp", JSON.stringify(injury));
  }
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
    img: "icons/skills/wounds/blood-drip-droplet-red.webp",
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
