import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BODY_PARTS, PERMANENT_AFTER, SEVERITIES, bodyPartForRoll, isPermanent, permanentThreshold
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
