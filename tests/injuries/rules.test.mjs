import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BODY_PARTS, PERMANENT_AFTER, SEVERITIES, bodyPartForRoll, injuryFromHit, injuryFromSave, isPermanent, permanentThreshold
} from "../../scripts/injuries/rules.mjs";

const injuries = (severity, count, extra = {}) => Array.from({ length: count }, () => ({ severity, ...extra }));

test("there are three severities, mildest first", () => {
  assert.deepEqual(SEVERITIES, ["minor", "moderate", "severe"]);
});

test("a d6 picks the body part", () => {
  const table = [
    [1, "leftLeg"], [2, "rightLeg"], [3, "leftArm"], [4, "rightArm"], [5, "torso"], [6, "head"]
  ];
  for ( const [roll, part] of table ) assert.equal(bodyPartForRoll(roll), part, `roll ${roll}`);
  assert.equal(BODY_PARTS.length, 6);
});

test("a roll outside the table picks nothing", () => {
  for ( const roll of [0, 7, -1, 1.5, NaN, undefined, null, "x"] ) assert.equal(bodyPartForRoll(roll), null, String(roll));
});

test("a severe injury is always permanent", () => {
  assert.equal(isPermanent({ severity: "severe" }), true);
  assert.equal(isPermanent({ severity: "severe", permanent: false }), true);
  assert.equal(isPermanent({ severity: "minor", permanent: true }), true);
  assert.equal(isPermanent({ severity: "moderate", permanent: true }), true);
  assert.equal(isPermanent({ severity: "minor" }), false);
  assert.equal(isPermanent({ severity: "moderate", permanent: false }), false);
  assert.equal(isPermanent(undefined), false);
});

test("three moderate injuries reach the permanent threshold", () => {
  assert.equal(PERMANENT_AFTER.moderate, 3);
  assert.equal(permanentThreshold(injuries("moderate", 2)), null);
  assert.equal(permanentThreshold(injuries("moderate", 3)), "moderate");
  assert.equal(permanentThreshold(injuries("moderate", 4)), "moderate");
});

test("five minor injuries reach the permanent threshold", () => {
  assert.equal(PERMANENT_AFTER.minor, 5);
  assert.equal(permanentThreshold(injuries("minor", 4)), null);
  assert.equal(permanentThreshold(injuries("minor", 5)), "minor");
  assert.equal(permanentThreshold(injuries("minor", 6)), "minor");
});

test("severities are counted separately", () => {
  assert.equal(permanentThreshold([...injuries("minor", 4), ...injuries("moderate", 2)]), null);
  assert.equal(permanentThreshold([...injuries("minor", 5), ...injuries("moderate", 3)]), "moderate");
  assert.equal(permanentThreshold([...injuries("minor", 5), ...injuries("moderate", 2)]), "minor");
});

test("injuries that are already permanent are not counted", () => {
  assert.equal(permanentThreshold(injuries("severe", 6)), null);
  assert.equal(permanentThreshold([...injuries("moderate", 2), ...injuries("moderate", 2, { permanent: true })]), null);
  assert.equal(permanentThreshold([...injuries("minor", 4), ...injuries("minor", 3, { permanent: true })]), null);
});

test("no injuries reach no threshold", () => {
  assert.equal(permanentThreshold([]), null);
  assert.equal(permanentThreshold(undefined), null);
});

test("a critical hit causes a minor injury", () => {
  assert.deepEqual(injuryFromHit({ amount: 1, max: 40, critical: true }), { severity: "minor", reasons: ["critical"] });
});

test("a hit for more than half the maximum causes a minor injury", () => {
  assert.equal(injuryFromHit({ amount: 20, max: 40 }), null);
  assert.deepEqual(injuryFromHit({ amount: 21, max: 40 }), { severity: "minor", reasons: ["overHalf"] });
  assert.deepEqual(injuryFromHit({ amount: 6, max: 11 }), { severity: "minor", reasons: ["overHalf"] });
  assert.equal(injuryFromHit({ amount: 5, max: 11 }), null);
});

test("a hit for more than the maximum causes a moderate injury instead", () => {
  assert.deepEqual(injuryFromHit({ amount: 40, max: 40 }), { severity: "minor", reasons: ["overHalf"] });
  assert.deepEqual(injuryFromHit({ amount: 41, max: 40 }), { severity: "moderate", reasons: ["overMax"] });
});

test("a feature that causes injuries causes a minor injury", () => {
  assert.deepEqual(injuryFromHit({ amount: 1, max: 40, feature: true }), { severity: "minor", reasons: ["feature"] });
});

test("two minor injuries from one hit make a moderate, three a severe", () => {
  assert.deepEqual(injuryFromHit({ amount: 21, max: 40, critical: true }),
    { severity: "moderate", reasons: ["critical", "overHalf"] });
  assert.deepEqual(injuryFromHit({ amount: 1, max: 40, critical: true, feature: true }),
    { severity: "moderate", reasons: ["critical", "feature"] });
  assert.deepEqual(injuryFromHit({ amount: 21, max: 40, critical: true, feature: true }),
    { severity: "severe", reasons: ["critical", "overHalf", "feature"] });
});

test("a moderate injury counts as two minor ones", () => {
  assert.deepEqual(injuryFromHit({ amount: 41, max: 40, critical: true }),
    { severity: "severe", reasons: ["critical", "overMax"] });
  assert.deepEqual(injuryFromHit({ amount: 41, max: 40, critical: true, feature: true }),
    { severity: "severe", reasons: ["critical", "overMax", "feature"] });
});

test("a hit that does no damage causes no injury", () => {
  for ( const amount of [0, -3, NaN, undefined, null, "x"] ) {
    assert.equal(injuryFromHit({ amount, max: 40, critical: true, feature: true }), null, String(amount));
  }
  assert.equal(injuryFromHit(), null);
  assert.equal(injuryFromHit({ amount: 3, max: 40 }), null);
});

test("a creature without a hit point maximum is only injured by crits and features", () => {
  for ( const max of [0, -1, undefined, null, NaN] ) {
    assert.equal(injuryFromHit({ amount: 50, max }), null, String(max));
    assert.deepEqual(injuryFromHit({ amount: 50, max, critical: true }), { severity: "minor", reasons: ["critical"] });
  }
});

test("a failed save against something that causes injuries causes a minor injury", () => {
  assert.deepEqual(injuryFromSave({ failed: true, feature: true }), { severity: "minor", reasons: ["failedSave"] });
  assert.equal(injuryFromSave({ failed: false, feature: true }), null);
  assert.equal(injuryFromSave({ failed: true, feature: false }), null);
  assert.equal(injuryFromSave({}), null);
  assert.equal(injuryFromSave(), null);
});
