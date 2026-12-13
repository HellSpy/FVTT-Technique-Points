import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { i18n, makeActor } from "./helpers.mjs";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
const { document, Event } = dom.window;
const state = { total: 5, result: null, dialogs: [], rolls: [], messages: [], rollError: null, hold: null };

globalThis.game = { i18n };
globalThis.Roll = class {
  constructor(formula) {
    this.formula = formula;
    state.rolls.push(this);
  }

  async evaluate() {
    if ( state.hold ) await state.hold;
    if ( state.rollError ) throw state.rollError;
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

const { dialogContent, presetOptions, rollBodyPart, activateDialog, promptInjury } =
  await import("../../scripts/injuries/add-dialog.mjs");

function reset(result = null, total = 5) {
  Object.assign(state, { total, result, dialogs: [], rolls: [], messages: [], rollError: null, hold: null });
}

function makeForm() {
  const form = document.createElement("form");
  form.innerHTML = dialogContent();
  document.body.append(form);
  return form;
}

function choose(select, value) {
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}

async function captureErrors(run) {
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  try {
    await run();
  } finally {
    console.error = original;
  }
  return logged;
}

const tick = () => new Promise(resolve => setTimeout(resolve));
const values = select => [...select.options].map(option => option.value);
const labels = select => [...select.options].map(option => option.textContent);

test("the dialog asks for severity, body part, injury, name and permanence", () => {
  const form = makeForm();
  assert.deepEqual(values(form.elements.severity), ["minor", "moderate", "severe"]);
  assert.deepEqual(labels(form.elements.severity), ["Minor", "Moderate", "Severe"]);
  assert.deepEqual(values(form.elements.part), ["leftLeg", "rightLeg", "leftArm", "rightArm", "torso", "head"]);
  assert.deepEqual(labels(form.elements.part), ["Left Leg", "Right Leg", "Left Arm", "Right Arm", "Torso", "Head"]);
  assert.equal(form.elements.name.type, "text");
  assert.equal(form.elements.permanent.type, "checkbox");
  assert.equal(form.elements.permanent.checked, false);
});

test("the dialog starts on a minor left leg injury with nothing picked", () => {
  const form = makeForm();
  assert.equal(form.elements.severity.value, "minor");
  assert.equal(form.elements.part.value, "leftLeg");
  assert.equal(form.elements.preset.value, "");
  assert.deepEqual(values(form.elements.preset), ["", "limp"]);
  assert.deepEqual(labels(form.elements.preset), ["Custom", "Limp"]);
});

test("every field has its own label", () => {
  const form = makeForm();
  const fields = [...form.querySelectorAll("select, input")];
  assert.equal(fields.length, 5);
  for ( const field of fields ) {
    const label = form.querySelector(`label[for="${field.id}"]`);
    assert.ok(label?.textContent.trim(), field.name);
  }
  assert.equal(new Set(fields.map(field => field.id)).size, 5);
});

test("the body part has a labelled roll button that does not submit", () => {
  const button = makeForm().querySelector("button.tp-injury-roll");
  assert.equal(button.type, "button");
  assert.equal(button.getAttribute("aria-label"), "Roll a d6");
  assert.equal(button.dataset.tooltip, "Roll a d6");
  assert.equal(button.previousElementSibling.name, "part");
});

test("the injuries to pick depend on severity and body part", () => {
  const picks = (severity, part) => {
    const select = document.createElement("select");
    select.innerHTML = presetOptions(severity, part);
    return labels(select);
  };
  assert.deepEqual(picks("minor", "head"), ["Custom", "Concussion", "Damaged Eye", "Throat Injury"]);
  assert.deepEqual(picks("moderate", "rightArm"), ["Custom", "Broken Arm"]);
  assert.deepEqual(picks("severe", "torso"), ["Custom", "Heart Problems", "Extreme Sensitivity to an Element"]);
  assert.deepEqual(picks("deadly", "tail"), ["Custom"]);
});

test("changing severity or body part updates the injuries to pick", () => {
  const form = makeForm();
  activateDialog(form, makeActor());
  choose(form.elements.part, "head");
  assert.deepEqual(values(form.elements.preset), ["", "concussion", "damagedEye", "throatInjury"]);
  choose(form.elements.preset, "concussion");
  choose(form.elements.severity, "moderate");
  assert.deepEqual(values(form.elements.preset),
    ["", "majorConcussion", "severeHeadaches", "partialBlindness", "majorThroatInjury"]);
  assert.equal(form.elements.preset.value, "");
});

test("rolling a body part rolls a d6 and posts it", async () => {
  const table = [[1, "leftLeg", "Left Leg"], [4, "rightArm", "Right Arm"], [6, "head", "Head"]];
  for ( const [total, part, label] of table ) {
    reset(null, total);
    assert.equal(await rollBodyPart(makeActor([], "Kael")), part);
    assert.deepEqual(state.rolls.map(roll => roll.formula), ["1d6"]);
    assert.deepEqual(state.messages, [{ flavor: `Injured body part: ${label}`, speaker: { alias: "Kael" } }]);
  }
});

test("the roll button sets the body part and its injuries", async () => {
  reset(null, 5);
  const form = makeForm();
  activateDialog(form, makeActor([], "Kael"));
  form.querySelector(".tp-injury-roll").click();
  await tick();
  assert.equal(form.elements.part.value, "torso");
  assert.deepEqual(values(form.elements.preset), ["", "openWound", "severeBruising"]);
  assert.equal(state.messages.length, 1);
});

test("the roll button is disabled while the roll is running", async () => {
  reset(null, 6);
  let release;
  state.hold = new Promise(resolve => { release = resolve; });
  const form = makeForm();
  const button = form.querySelector(".tp-injury-roll");
  activateDialog(form, makeActor());
  button.click();
  await tick();
  assert.equal(button.disabled, true);
  release();
  await tick();
  assert.equal(button.disabled, false);
  assert.equal(form.elements.part.value, "head");
});

test("a failed roll is reported and leaves the body part alone", async () => {
  reset();
  state.rollError = new Error("dice broke");
  const form = makeForm();
  const button = form.querySelector(".tp-injury-roll");
  activateDialog(form, makeActor([], "Kael"));
  choose(form.elements.part, "rightArm");
  const logged = await captureErrors(async () => {
    button.click();
    await tick();
  });
  assert.equal(logged.length, 1);
  assert.match(logged[0][0], /technique-points \| Could not roll a body part for Kael/);
  assert.equal(form.elements.part.value, "rightArm");
  assert.equal(button.disabled, false);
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

test("the dialog's fields are wired up when it renders", async () => {
  reset(null, 6);
  await promptInjury(makeActor([], "Kael"));
  const element = document.createElement("dialog");
  element.append(makeForm());
  state.dialogs[0].render(new Event("render"), { element });
  const form = element.querySelector("form");
  choose(form.elements.severity, "severe");
  assert.deepEqual(values(form.elements.preset), ["", "lostLeg"]);
  form.querySelector(".tp-injury-roll").click();
  await tick();
  assert.equal(form.elements.part.value, "head");
  assert.deepEqual(state.messages.map(message => message.speaker), [{ alias: "Kael" }]);
});

test("confirming the dialog adds the picked injury", async () => {
  reset({ severity: "minor", part: "rightLeg", preset: "limp", name: "", permanent: false });
  const actor = makeActor([], "Kael");
  await promptInjury(actor);
  assert.deepEqual(actor.created, [["ActiveEffect", [{
    name: "Limp",
    img: "icons/skills/wounds/bone-broken-knee-beam.webp",
    flags: { "technique-points": { injury: { severity: "minor", part: "rightLeg", permanent: false } } },
    description: "<p>-5 movement speed, and a chance of falling prone when dashing.</p>",
    system: { changes: [{ key: "system.attributes.movement.bonus", type: "add", value: "-5" }] }
  }]]]);
  assert.equal(state.rolls.length, 0);
});

test("confirming without a pick adds a custom injury", async () => {
  reset({ severity: "moderate", part: "leftLeg", preset: "", name: "Twisted knee", permanent: true });
  const actor = makeActor();
  await promptInjury(actor);
  assert.deepEqual(actor.created, [["ActiveEffect", [{
    name: "Twisted knee",
    img: "icons/skills/wounds/blood-drip-droplet-red.webp",
    flags: { "technique-points": { injury: { severity: "moderate", part: "leftLeg", permanent: true } } }
  }]]]);
});

test("closing the dialog adds nothing", async () => {
  reset(null);
  const actor = makeActor();
  const logged = await captureErrors(async () => {
    assert.equal(await promptInjury(actor), null);
  });
  assert.deepEqual(actor.created, []);
  assert.equal(state.rolls.length, 0);
  assert.deepEqual(logged, []);
});

test("a failure is reported and does not throw", async () => {
  const logged = await captureErrors(async () => {
    reset(new Error("dialog broke"));
    assert.equal(await promptInjury(makeActor([], "Kael")), null);

    reset({ severity: "minor", part: "head" });
    const actor = makeActor([], "Kael");
    actor.createEmbeddedDocuments = () => Promise.reject(new Error("no permission"));
    assert.equal(await promptInjury(actor), null);
  });
  assert.equal(logged.length, 2);
  for ( const [message] of logged ) assert.match(message, /technique-points \| Could not add an injury to Kael/);
});

test("the dialog can start on another severity", () => {
  const form = document.createElement("form");
  form.innerHTML = dialogContent({ severity: "severe" });
  assert.equal(form.elements.severity.value, "severe");
  assert.deepEqual(values(form.elements.preset), ["", "lostLeg"]);
  assert.equal(form.elements.preset.value, "");
  assert.equal(form.elements.part.value, "leftLeg");
  assert.equal(form.querySelectorAll("option[selected]").length, 1);
});

test("an unknown starting severity falls back to minor", () => {
  for ( const defaults of [{ severity: "deadly" }, { severity: "" }, {}, undefined] ) {
    const form = document.createElement("form");
    form.innerHTML = dialogContent(defaults);
    assert.equal(form.elements.severity.value, "minor", JSON.stringify(defaults));
    assert.deepEqual(values(form.elements.preset), ["", "limp"]);
  }
});

test("the dialog opens on the severity it is given", async () => {
  reset();
  await promptInjury(makeActor([], "Kael"), { severity: "moderate" });
  const form = document.createElement("form");
  form.innerHTML = state.dialogs[0].content;
  assert.equal(form.elements.severity.value, "moderate");
  assert.deepEqual(values(form.elements.preset), ["", "brokenLeg"]);
});
