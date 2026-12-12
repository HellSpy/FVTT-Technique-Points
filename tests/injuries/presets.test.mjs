import { test } from "node:test";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { i18n } from "./helpers.mjs";
import { BODY_PARTS, SEVERITIES } from "../../scripts/injuries/rules.mjs";
import { DEFAULT_ICON, PRESETS, findPreset, presetsFor } from "../../scripts/injuries/presets.mjs";

const FOUNDRY = process.env.FOUNDRY_PUBLIC ?? "C:/Program Files/Foundry Virtual Tabletop/resources/app/public";

const all = Object.values(PRESETS).flatMap(groups => Object.values(groups).flat());
const ids = (severity, part) => presetsFor(severity, part).map(preset => preset.id);

test("every severity and body part has at least one injury to pick", () => {
  for ( const severity of SEVERITIES ) {
    for ( const part of BODY_PARTS ) assert.ok(presetsFor(severity, part).length > 0, `${severity} ${part}`);
  }
});

test("left and right limbs share their injuries", () => {
  for ( const severity of SEVERITIES ) {
    assert.deepEqual(presetsFor(severity, "leftLeg"), presetsFor(severity, "rightLeg"));
    assert.deepEqual(presetsFor(severity, "leftArm"), presetsFor(severity, "rightArm"));
    assert.notDeepEqual(presetsFor(severity, "leftLeg"), presetsFor(severity, "leftArm"));
  }
});

test("the injuries follow the examples in the rules", () => {
  assert.deepEqual(ids("minor", "leftLeg"), ["limp"]);
  assert.deepEqual(ids("minor", "rightArm"), ["weakenedGrip", "strainedArm", "unsteadyHand"]);
  assert.deepEqual(ids("minor", "torso"), ["openWound", "severeBruising"]);
  assert.deepEqual(ids("minor", "head"), ["concussion", "damagedEye", "throatInjury"]);
  assert.deepEqual(ids("moderate", "rightLeg"), ["brokenLeg"]);
  assert.deepEqual(ids("moderate", "leftArm"), ["brokenArm"]);
  assert.deepEqual(ids("moderate", "torso"), ["deepWound", "brokenRibs", "festeringWound"]);
  assert.deepEqual(ids("moderate", "head"),
    ["majorConcussion", "severeHeadaches", "partialBlindness", "majorThroatInjury"]);
  assert.deepEqual(ids("severe", "leftLeg"), ["lostLeg"]);
  assert.deepEqual(ids("severe", "rightArm"), ["lostArm"]);
  assert.deepEqual(ids("severe", "torso"), ["heartProblems", "elementSensitivity"]);
  assert.deepEqual(ids("severe", "head"),
    ["lostEye", "destroyedVocalCords", "disfigured", "lostEar", "brainInjury", "insanity"]);
});

test("every injury has its own id and a name", () => {
  assert.equal(new Set(all.map(preset => preset.id)).size, all.length);
  for ( const preset of all ) assert.ok(i18n.localize(`TECHNIQUEPOINTS.Injuries.Preset.${preset.id}`), preset.id);
});

test("every injury has its own icon from foundry's icon library", () => {
  const icons = [DEFAULT_ICON, ...all.map(preset => preset.img)];
  for ( const icon of icons ) assert.match(String(icon), /^icons\/[a-z0-9/-]+\.(webp|svg)$/);
  assert.equal(new Set(icons).size, icons.length);
});

test("every icon is in the foundry install", { skip: !fs.existsSync(path.join(FOUNDRY, "icons")) }, () => {
  for ( const icon of [DEFAULT_ICON, ...all.map(preset => preset.img)] ) {
    assert.ok(fs.existsSync(path.join(FOUNDRY, icon)), icon);
  }
});

test("an injury marked as described has a description", () => {
  const described = all.filter(preset => preset.described);
  assert.deepEqual(described.map(preset => preset.id), ["limp", "weakenedGrip", "strainedArm", "unsteadyHand"]);
  for ( const preset of described ) {
    assert.ok(i18n.localize(`TECHNIQUEPOINTS.Injuries.PresetDescription.${preset.id}`), preset.id);
  }
});

test("only the minor leg injury changes the character", () => {
  const changing = all.filter(preset => preset.changes);
  assert.deepEqual(changing.map(preset => preset.id), ["limp"]);
  assert.deepEqual(changing[0].changes, [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }]);
});

test("unknown severities and body parts have nothing to pick", () => {
  assert.deepEqual(presetsFor("deadly", "head"), []);
  assert.deepEqual(presetsFor("minor", "tail"), []);
  assert.deepEqual(presetsFor(undefined, undefined), []);
});

test("an injury is found by its id within its severity and body part", () => {
  assert.equal(findPreset("minor", "head", "concussion").id, "concussion");
  assert.equal(findPreset("moderate", "leftLeg", "brokenLeg").id, "brokenLeg");
  assert.equal(findPreset("minor", "torso", "concussion"), null);
  assert.equal(findPreset("moderate", "head", "concussion"), null);
  assert.equal(findPreset("minor", "head", ""), null);
  assert.equal(findPreset("minor", "head", undefined), null);
});
