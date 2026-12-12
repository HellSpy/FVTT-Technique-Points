import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { i18n, makeActor } from "./helpers.mjs";

const state = { total: 5, result: null, dialogs: [], rolls: [], messages: [] };

globalThis.game = { i18n };
globalThis.Roll = class {
  constructor(formula) {
    this.formula = formula;
    state.rolls.push(this);
  }

  async evaluate() {
    this.total = state.total;
    return this;
  }

  async toMessage(data) {
    state.messages.push(data);
  }
};
globalThis.ChatMessage = { getSpeaker: ({ actor }) => ({ alias: actor.name }) };
globalThis.foundry = {
  applications: {
    api: {
      DialogV2: {
        input: async config => {
          state.dialogs.push(config);
          if ( state.result instanceof Error ) throw state.result;
          return state.result;
        }
      }
    }
  }
};

const { ROLL_PART, dialogContent, resolvePart, promptInjury } = await import("../../scripts/injuries/add-dialog.mjs");

function reset(result = null, total = 5) {
  Object.assign(state, { total, result, dialogs: [], rolls: [], messages: [] });
}

function parse(html) {
  return new JSDOM(`<!DOCTYPE html><form>${html}</form>`).window.document.querySelector("form");
}

const values = select => [...select.options].map(option => option.value);
const labels = select => [...select.options].map(option => option.textContent);

test("the dialog asks for severity, body part, name and permanence", () => {
  const form = parse(dialogContent());
  assert.deepEqual(values(form.elements.severity), ["minor", "moderate", "severe"]);
  assert.deepEqual(labels(form.elements.severity), ["Minor", "Moderate", "Severe"]);
  assert.deepEqual(values(form.elements.part), ["roll", "leftLeg", "rightLeg", "leftArm", "rightArm", "torso", "head"]);
  assert.deepEqual(labels(form.elements.part),
    ["Roll a d6", "Left Leg", "Right Leg", "Left Arm", "Right Arm", "Torso", "Head"]);
  assert.equal(form.elements.name.type, "text");
  assert.equal(form.elements.permanent.type, "checkbox");
  assert.equal(form.elements.permanent.checked, false);
});

test("the dialog starts on a minor injury with a rolled body part", () => {
  const form = parse(dialogContent());
  assert.equal(form.elements.severity.value, "minor");
  assert.equal(form.elements.part.value, ROLL_PART);
});

test("every field has its own label", () => {
  const form = parse(dialogContent());
  const fields = [...form.querySelectorAll("select, input")];
  assert.equal(fields.length, 4);
  for ( const field of fields ) {
    const label = form.querySelector(`label[for="${field.id}"]`);
    assert.ok(label?.textContent.trim(), field.name);
  }
  assert.equal(new Set(fields.map(field => field.id)).size, 4);
});

test("a chosen body part is used without rolling", async () => {
  reset();
  assert.equal(await resolvePart("torso", makeActor()), "torso");
  assert.deepEqual([state.rolls.length, state.messages.length], [0, 0]);
});

test("rolling picks the body part from a d6 and posts the roll", async () => {
  const table = [[1, "leftLeg", "Left Leg"], [4, "rightArm", "Right Arm"], [6, "head", "Head"]];
  for ( const [total, part, label] of table ) {
    reset(null, total);
    assert.equal(await resolvePart(ROLL_PART, makeActor([], "Kael")), part);
    assert.deepEqual(state.rolls.map(roll => roll.formula), ["1d6"]);
    assert.deepEqual(state.messages, [{ flavor: `Injured body part: ${label}`, speaker: { alias: "Kael" } }]);
  }
});

test("confirming the dialog adds the injury", async () => {
  reset({ severity: "moderate", part: "leftLeg", name: "Broken leg", permanent: false });
  const actor = makeActor([], "Kael");
  await promptInjury(actor);
  assert.deepEqual(actor.created, [["ActiveEffect", [{
    name: "Broken leg",
    img: "icons/svg/blood.svg",
    flags: { "technique-points": { injury: { severity: "moderate", part: "leftLeg", permanent: false } } }
  }]]]);
  assert.equal(state.rolls.length, 0);
});

test("the dialog is titled with the actor and has an add button", async () => {
  reset();
  await promptInjury(makeActor([], "Kael"));
  const [dialog] = state.dialogs;
  assert.equal(dialog.window.title, "Add Injury: Kael");
  assert.equal(dialog.ok.label, "TECHNIQUEPOINTS.Injuries.Add");
  assert.equal(i18n.localize(dialog.ok.label), "Add Injury");
  assert.equal(dialog.rejectClose, false);
  assert.equal(dialog.content, dialogContent());
});

test("a rolled body part is stored on the injury", async () => {
  reset({ severity: "minor", part: ROLL_PART, name: "", permanent: true }, 5);
  const actor = makeActor();
  await promptInjury(actor);
  const [[, [effect]]] = actor.created;
  assert.equal(effect.name, "Minor Injury: Torso");
  assert.deepEqual(effect.flags["technique-points"].injury, { severity: "minor", part: "torso", permanent: true });
  assert.equal(state.messages.length, 1);
});

test("closing the dialog adds nothing", async () => {
  reset(null);
  const actor = makeActor();
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    assert.equal(await promptInjury(actor), null);
  } finally {
    console.error = original;
  }
  assert.deepEqual(actor.created, []);
  assert.equal(state.rolls.length, 0);
  assert.deepEqual(logged, []);
});

test("a failure is reported and does not throw", async () => {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    reset(new Error("dialog broke"));
    assert.equal(await promptInjury(makeActor([], "Kael")), null);

    reset({ severity: "minor", part: "head" });
    const actor = makeActor([], "Kael");
    actor.createEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
    assert.equal(await promptInjury(actor), null);
  } finally {
    console.error = original;
  }
  assert.equal(logged.length, 2);
  for ( const [message] of logged ) assert.match(message, /technique-points \| Could not add an injury to Kael/);
});
