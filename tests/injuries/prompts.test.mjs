import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { i18n } from "./helpers.mjs";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
const { document } = dom.window;
const hooks = {};
const state = { created: [], dialogs: [], warnings: [], gms: [{ id: "gm1" }, { id: "gm2" }], actors: {}, createError: null };

globalThis.document = document;
globalThis.Hooks = {
  on: (name, fn) => { hooks[name] = fn; },
  once: (name, fn) => { hooks[name] = fn; }
};
globalThis.game = { i18n, user: { isGM: true }, userId: "me" };
globalThis.ChatMessage = {
  getWhisperRecipients: name => (name === "GM" ? state.gms : []),
  getSpeaker: ({ actor }) => ({ alias: actor.name }),
  create: async data => {
    if ( state.createError ) throw state.createError;
    state.created.push(data);
    return data;
  }
};
globalThis.fromUuid = async uuid => {
  if ( uuid === "broken" ) throw new Error("bad uuid");
  return state.actors[uuid] ?? null;
};
globalThis.ui = { notifications: { warn: (...args) => state.warnings.push(args) } };
globalThis.foundry = {
  applications: { api: { DialogV2: { input: async config => { state.dialogs.push(config); return null; } } } }
};

const {
  PROPERTY, registerProperty, injuryForDamage, injuryForSave, promptContent, requestInjury, requestSaveInjury, openPrompt, activatePrompt
} =
  await import("../../scripts/injuries/prompts.mjs");

function reset() {
  Object.assign(state, {
    created: [], dialogs: [], warnings: [], gms: [{ id: "gm1" }, { id: "gm2" }], actors: {}, createError: null
  });
  game.user = { isGM: true };
}

function makeTarget({ type = "npc", value = 10, max = 20, effectiveMax, name = "Guard", uuid = "Actor.guard" } = {}) {
  const hp = { value, max };
  if ( effectiveMax !== undefined ) hp.effectiveMax = effectiveMax;
  return { type, name, uuid, system: { attributes: { hp } } };
}

function makeSave({ failed = true, properties = [PROPERTY], actor = makeTarget(), item = "Lasting Strike", ...rest } = {}) {
  return {
    type: "save",
    system: { type: "ability", resisted: false, ...rest.system },
    rolls: rest.rolls ?? [{ isFailure: failed }],
    speaker: { alias: actor?.name },
    getAssociatedItem: rest.getAssociatedItem ?? (() => (item === null ? undefined : { name: item, system: { properties: new Set(properties) } })),
    getAssociatedActor: () => actor,
    ...(rest.type === undefined ? {} : { type: rest.type })
  };
}

function makeMessage({ critical = false, properties = [], attackerFlags = {}, rolls } = {}) {
  return {
    rolls: rolls ?? [{ isCritical: critical }],
    getAssociatedItem: () => ({ system: { properties: new Set(properties) } }),
    getAssociatedActor: () => ({ flags: attackerFlags })
  };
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
const hit = (target, amount, message) => injuryForDamage(target, amount, { originatingMessage: message });

function render(content) {
  const html = document.createElement("li");
  html.innerHTML = `<div class="message-content">${content}</div>`;
  return html;
}

test("features and weapons get a causes injury property", () => {
  const config = {
    itemProperties: { mgc: { label: "Magical" } },
    validProperties: { feat: new Set(["mgc"]), weapon: new Set(["fin"]), spell: new Set(["vocal"]) }
  };
  registerProperty(config);
  assert.equal(PROPERTY, "causesInjury");
  assert.deepEqual(config.itemProperties.causesInjury, { label: "TECHNIQUEPOINTS.Injuries.Property" });
  assert.equal(i18n.localize(config.itemProperties.causesInjury.label), "Causes Injury");
  assert.deepEqual([...config.validProperties.feat], ["mgc", "causesInjury"]);
  assert.deepEqual([...config.validProperties.weapon], ["fin", "causesInjury"]);
  assert.deepEqual([...config.validProperties.spell], ["vocal"]);
  assert.deepEqual(config.itemProperties.mgc, { label: "Magical" });
});

test("a missing item type does not stop the property being added", () => {
  const config = { itemProperties: {}, validProperties: { feat: new Set() } };
  registerProperty(config);
  assert.deepEqual([...config.validProperties.feat], ["causesInjury"]);
});

test("a critical hit suggests a minor injury", () => {
  assert.deepEqual(hit(makeTarget(), 3, makeMessage({ critical: true })),
    { severity: "minor", reasons: ["critical"], amount: 3, max: 20 });
});

test("only a roll marked critical counts as a critical hit", () => {
  assert.equal(hit(makeTarget(), 3, makeMessage()), null);
  assert.equal(hit(makeTarget(), 3, makeMessage({ rolls: [{ isCritical: "yes" }] })), null);
  assert.equal(hit(makeTarget(), 3, makeMessage({ rolls: [] })), null);
  assert.equal(hit(makeTarget(), 3, { rolls: [{ isCritical: false }, { isCritical: true }] }).severity, "minor");
});

test("damage over half the hit point maximum suggests a minor injury", () => {
  assert.equal(hit(makeTarget(), 10, makeMessage()), null);
  assert.deepEqual(hit(makeTarget(), 11, makeMessage()),
    { severity: "minor", reasons: ["overHalf"], amount: 11, max: 20 });
});

test("damage over the hit point maximum suggests a moderate injury", () => {
  assert.deepEqual(hit(makeTarget({ type: "character", value: 0 }), 20, makeMessage()).reasons, ["overHalf"]);
  assert.deepEqual(hit(makeTarget({ type: "character", value: 0 }), 21, makeMessage()),
    { severity: "moderate", reasons: ["overMax"], amount: 21, max: 20 });
});

test("the maximum includes changes to it", () => {
  const target = makeTarget({ max: 20, effectiveMax: 30 });
  assert.equal(hit(target, 15, makeMessage()), null);
  assert.deepEqual(hit(target, 16, makeMessage()), { severity: "minor", reasons: ["overHalf"], amount: 16, max: 30 });
});

test("damage applied without a chat message still counts by its size", () => {
  assert.deepEqual(injuryForDamage(makeTarget(), 12, {}), { severity: "minor", reasons: ["overHalf"], amount: 12, max: 20 });
  assert.deepEqual(injuryForDamage(makeTarget(), 12).reasons, ["overHalf"]);
  assert.equal(injuryForDamage(makeTarget(), 2, {}), null);
});

test("an item marked as causing injuries suggests a minor injury", () => {
  assert.deepEqual(hit(makeTarget(), 1, makeMessage({ properties: ["mgc", "causesInjury"] })),
    { severity: "minor", reasons: ["feature"], amount: 1, max: 20 });
  assert.equal(hit(makeTarget(), 1, makeMessage({ properties: ["mgc"] })), null);
});

test("an attacker whose effect marks its hits as injuring suggests a minor injury", () => {
  const flagged = value => makeMessage({ attackerFlags: { "technique-points": { causesInjury: value } } });
  for ( const value of [1, "1", true, "true", "yes"] ) {
    assert.deepEqual(hit(makeTarget(), 1, flagged(value)).reasons, ["feature"], JSON.stringify(value));
  }
  for ( const value of [0, "0", " 0 ", false, "false", "False", "", null, undefined] ) {
    assert.equal(hit(makeTarget(), 1, flagged(value)), null, JSON.stringify(value));
  }
  assert.equal(hit(makeTarget(), 1, makeMessage({ attackerFlags: { other: { causesInjury: 1 } } })), null);
});

test("a damage roll marked as injuring makes a critical hit a moderate injury", () => {
  const marked = value => ({ ...makeMessage({ critical: true }), flags: { "technique-points": { causesInjury: value } } });
  assert.deepEqual(hit(makeTarget(), 1, marked(true)),
    { severity: "moderate", reasons: ["critical", "feature"], amount: 1, max: 20 });
  for ( const value of [false, "true", 1, undefined] ) {
    assert.deepEqual(hit(makeTarget(), 1, marked(value)).reasons, ["critical"], JSON.stringify(value));
  }
  assert.deepEqual(hit(makeTarget(), 1, { ...makeMessage(), flags: { other: { causesInjury: true } } }), null);
});

test("a message without an item or attacker is not a feature hit", () => {
  const bare = { rolls: [], getAssociatedItem: () => undefined, getAssociatedActor: () => undefined };
  assert.equal(hit(makeTarget(), 1, bare), null);
  assert.equal(hit(makeTarget(), 1, { rolls: [], getAssociatedItem: () => ({}), getAssociatedActor: () => ({}) }), null);
  assert.equal(hit(makeTarget(), 1, {}), null);
});

test("reasons add up to a worse injury", () => {
  const target = makeTarget();
  const marked = { critical: true, properties: ["causesInjury"] };
  assert.deepEqual(hit(target, 11, makeMessage({ critical: true })),
    { severity: "moderate", reasons: ["critical", "overHalf"], amount: 11, max: 20 });
  assert.deepEqual(hit(target, 11, makeMessage(marked)),
    { severity: "severe", reasons: ["critical", "overHalf", "feature"], amount: 11, max: 20 });
  assert.equal(hit(target, 5, makeMessage(marked)).severity, "moderate");
});

test("healing and blocked damage suggest nothing", () => {
  const marked = makeMessage({ critical: true, properties: ["causesInjury"] });
  for ( const amount of [0, -5, NaN, undefined, null] ) assert.equal(hit(makeTarget(), amount, marked), null, String(amount));
});

test("only characters and npcs are injured", () => {
  const marked = makeMessage({ critical: true });
  assert.equal(hit(makeTarget({ type: "vehicle" }), 15, marked), null);
  assert.equal(hit(makeTarget({ type: "group" }), 15, marked), null);
  assert.equal(hit({ type: "npc", system: {} }, 15, marked), null);
  assert.equal(hit(undefined, 15, marked), null);
  assert.equal(hit(null, 15, marked), null);
});

test("an npc dropped to 0 hit points is not prompted for", () => {
  const marked = makeMessage({ critical: true });
  assert.equal(hit(makeTarget({ value: 0 }), 25, marked), null);
  assert.equal(hit(makeTarget({ value: 1 }), 25, marked).severity, "severe");
  assert.equal(hit(makeTarget({ type: "character", value: 0 }), 25, marked).severity, "severe");
});

test("the prompt names the severity and lists the reasons", () => {
  const html = render(promptContent({ severity: "moderate", reasons: ["critical", "overHalf"], amount: 11, max: 20 }));
  assert.equal(html.querySelector(".tp-injury-prompt p").textContent, "Possible Injury: Moderate");
  assert.deepEqual([...html.querySelectorAll(".tp-injury-prompt li")].map(item => item.textContent),
    ["Critical hit", "11 damage, more than half of 20 hit points"]);
  assert.deepEqual([...html.querySelector("ul").childNodes].map(node => node.nodeName), ["LI", "LI"]);
  const button = html.querySelector("button.tp-injury-prompt-add");
  assert.equal(button.type, "button");
  assert.equal(button.textContent.trim(), "Add Injury");
});

test("every reason has its own line of text", () => {
  const html = render(promptContent({ severity: "severe", reasons: ["overMax", "feature"], amount: 25, max: 20 }));
  assert.equal(html.querySelector("p").textContent, "Possible Injury: Severe");
  assert.deepEqual([...html.querySelectorAll("li")].map(item => item.textContent),
    ["25 damage, more than all 20 hit points", "Hit by something that causes injuries"]);
});

test("a hit that should injure whispers a prompt to the gamemasters", async () => {
  reset();
  const target = makeTarget();
  const message = await requestInjury(target, 11, { originatingMessage: makeMessage({ critical: true }) });
  assert.equal(state.created.length, 1);
  assert.equal(message, state.created[0]);
  assert.deepEqual(message.whisper, ["gm1", "gm2"]);
  assert.deepEqual(message.speaker, { alias: "Guard" });
  assert.deepEqual(message.flags, { "technique-points": { injuryPrompt: { actor: "Actor.guard", severity: "moderate" } } });
  assert.equal(render(message.content).querySelector("p").textContent, "Possible Injury: Moderate");
});

test("a hit that should not injure posts nothing", async () => {
  reset();
  const logged = await captureErrors(async () => {
    assert.equal(await requestInjury(makeTarget(), 3, { originatingMessage: makeMessage() }), null);
    assert.equal(await requestInjury(makeTarget(), -8, {}), null);
  });
  assert.deepEqual(state.created, []);
  assert.deepEqual(logged, []);
});

test("without a gamemaster to whisper to, nothing is posted", async () => {
  reset();
  state.gms = [];
  assert.equal(await requestInjury(makeTarget(), 15, {}), null);
  assert.deepEqual(state.created, []);
});

test("a prompt that cannot be posted is logged and does not throw", async () => {
  reset();
  state.createError = new Error("no permission");
  let result;
  const logged = await captureErrors(async () => { result = await requestInjury(makeTarget(), 15, {}); });
  assert.equal(result, null);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], "technique-points | Could not prompt for an injury on Guard");
  assert.equal(logged[0][1], state.createError);
});

test("the gamemaster's button opens the add dialog for the injured creature", async () => {
  reset();
  state.actors["Actor.guard"] = { name: "Guard", createEmbeddedDocuments: async () => [] };
  const message = await requestInjury(makeTarget(), 11, { originatingMessage: makeMessage({ critical: true }) });
  const html = render(message.content);
  activatePrompt(message, html);
  html.querySelector(".tp-injury-prompt-add").click();
  await tick();
  assert.equal(state.dialogs.length, 1);
  assert.equal(state.dialogs[0].window.title, "Add Injury: Guard");
  const form = document.createElement("form");
  form.innerHTML = state.dialogs[0].content;
  assert.equal(form.elements.severity.value, "moderate");
  assert.deepEqual(state.warnings, []);
});

test("a player sees the prompt without the button", async () => {
  reset();
  const message = await requestInjury(makeTarget(), 15, {});
  const html = render(message.content);
  game.user = { isGM: false };
  activatePrompt(message, html);
  assert.equal(html.querySelector("button"), null);
  assert.equal(html.querySelector("p").textContent, "Possible Injury: Minor");
  game.user = undefined;
  const again = render(message.content);
  activatePrompt(message, again);
  assert.equal(again.querySelector("button"), null);
});

test("other chat messages are left alone", async () => {
  reset();
  const html = render('<button type="button" class="tp-injury-prompt-add">Add</button>');
  for ( const message of [{ flags: {} }, { flags: { "technique-points": {} } }, {}, undefined] ) {
    activatePrompt(message, html);
    html.querySelector("button").click();
  }
  await tick();
  assert.deepEqual(state.dialogs, []);
  assert.deepEqual(state.warnings, []);
  assert.ok(html.querySelector("button"));
  const plain = render("<p>Hello</p>");
  activatePrompt({ flags: { "technique-points": { injuryPrompt: { actor: "Actor.guard", severity: "minor" } } } }, plain);
  assert.equal(plain.innerHTML, '<div class="message-content"><p>Hello</p></div>');
});

test("a prompt for a creature that is gone warns instead of opening the dialog", async () => {
  reset();
  assert.equal(await openPrompt({ actor: "Actor.gone", severity: "minor" }), null);
  assert.deepEqual(state.warnings, [["TECHNIQUEPOINTS.Injuries.Prompt.Missing", { localize: true }]]);
  assert.equal(i18n.localize(state.warnings[0][0]), "The injured creature is no longer in the world.");
  assert.deepEqual(state.dialogs, []);

  const logged = await captureErrors(async () => { assert.equal(await openPrompt({ actor: "broken" }), null); });
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], "technique-points | Could not find the injured creature broken");
  assert.equal(state.warnings.length, 2);
  assert.deepEqual(state.dialogs, []);
});

test("the property is registered when the game starts", () => {
  globalThis.CONFIG = { DND5E: { itemProperties: {}, validProperties: { feat: new Set(), weapon: new Set() } } };
  hooks.init();
  assert.ok(CONFIG.DND5E.itemProperties.causesInjury);
  assert.equal(CONFIG.DND5E.validProperties.feat.has("causesInjury"), true);
});

test("applied damage is checked for an injury", async () => {
  reset();
  const options = { originatingMessage: makeMessage({ critical: true }) };
  assert.equal(hooks["dnd5e.applyDamage"](makeTarget(), 11, options), undefined);
  await tick();
  assert.equal(state.created.length, 1);
  assert.deepEqual(state.created[0].flags["technique-points"].injuryPrompt, { actor: "Actor.guard", severity: "moderate" });
});

test("a rendered prompt gets its button wired up", async () => {
  reset();
  state.actors["Actor.guard"] = { name: "Guard" };
  const message = await requestInjury(makeTarget(), 15, {});
  const html = render(message.content);
  assert.equal(hooks.renderChatMessageHTML(message, html, {}), undefined);
  html.querySelector("button").click();
  await tick();
  assert.equal(state.dialogs.length, 1);
});

test("only these four hooks are used", () => {
  assert.deepEqual(Object.keys(hooks).sort(), ["createChatMessage", "dnd5e.applyDamage", "init", "renderChatMessageHTML"]);
});

test("a failed save against something that causes injuries suggests a minor injury", () => {
  const actor = makeTarget();
  assert.deepEqual(injuryForSave(makeSave({ actor })), { severity: "minor", reasons: ["failedSave"], actor, item: "Lasting Strike" });
  assert.equal(injuryForSave(makeSave({ rolls: [{ isFailure: false }, { isFailure: true }] })).severity, "minor");
});

test("a passed save, or one against something that does not cause injuries, suggests nothing", () => {
  assert.equal(injuryForSave(makeSave({ failed: false })), null);
  assert.equal(injuryForSave(makeSave({ rolls: [{ isFailure: undefined }] })), null);
  assert.equal(injuryForSave(makeSave({ rolls: [] })), null);
  assert.equal(injuryForSave(makeSave({ properties: [] })), null);
  assert.equal(injuryForSave(makeSave({ item: null })), null);
  assert.equal(injuryForSave({ ...makeSave(), getAssociatedItem: undefined }), null);
});

test("only an ability saving throw that was not resisted counts", () => {
  for ( const type of ["check", "attack", "damage", "usage", undefined] ) {
    assert.equal(injuryForSave(makeSave({ type: type ?? null })), null, String(type));
  }
  for ( const type of ["concentration", "death"] ) assert.equal(injuryForSave(makeSave({ system: { type } })), null, type);
  assert.equal(injuryForSave(makeSave({ system: { resisted: true } })), null);
  assert.equal(injuryForSave(makeSave({ system: { type: undefined } })).severity, "minor");
  assert.equal(injuryForSave(undefined), null);
  assert.equal(injuryForSave({}), null);
});

test("a save only prompts for characters and npcs still standing", () => {
  assert.equal(injuryForSave(makeSave({ actor: makeTarget({ type: "vehicle" }) })), null);
  assert.equal(injuryForSave(makeSave({ actor: makeTarget({ value: 0 }) })), null);
  assert.equal(injuryForSave(makeSave({ actor: makeTarget({ type: "character", value: 0 }) })).severity, "minor");
  assert.equal(injuryForSave(makeSave({ actor: null })), null);
  assert.equal(injuryForSave(makeSave({ actor: { type: "npc", system: {} } })), null);
});

test("the prompt names what the save was against", () => {
  const html = render(promptContent({ severity: "minor", reasons: ["failedSave"], item: "Lasting Strike" }));
  assert.equal(html.querySelector("p").textContent, "Possible Injury: Minor");
  assert.deepEqual([...html.querySelectorAll("li")].map(item => item.textContent), ["Failed a saving throw against Lasting Strike"]);

  const odd = render(promptContent({ severity: "minor", reasons: ["failedSave"], item: '<b>Cut</b> & "Run"' }));
  assert.equal(odd.querySelector("li").textContent, 'Failed a saving throw against <b>Cut</b> & "Run"');
  assert.equal(odd.querySelector("li b"), null);
});

test("a failed save whispers a prompt for the creature that rolled it", async () => {
  reset();
  const actor = makeTarget({ uuid: "Scene.s1.Token.t1.Actor.guard" });
  const message = await requestSaveInjury(makeSave({ actor }));
  assert.equal(state.created.length, 1);
  assert.equal(message, state.created[0]);
  assert.deepEqual(message.whisper, ["gm1", "gm2"]);
  assert.deepEqual(message.speaker, { alias: "Guard" });
  assert.deepEqual(message.flags, { "technique-points": { injuryPrompt: { actor: "Scene.s1.Token.t1.Actor.guard", severity: "minor" } } });
  assert.equal(render(message.content).querySelector("li").textContent, "Failed a saving throw against Lasting Strike");
});

test("a save that should not injure posts nothing", async () => {
  reset();
  const logged = await captureErrors(async () => {
    assert.equal(await requestSaveInjury(makeSave({ failed: false })), null);
    assert.equal(await requestSaveInjury(undefined), null);
  });
  assert.deepEqual(state.created, []);
  assert.deepEqual(logged, []);
});

test("a save prompt that cannot be posted is logged and does not throw", async () => {
  reset();
  state.createError = new Error("no permission");
  let result;
  const logged = await captureErrors(async () => { result = await requestSaveInjury(makeSave()); });
  assert.equal(result, null);
  assert.equal(logged.length, 1);
  assert.equal(logged[0][0], "technique-points | Could not prompt for an injury on Guard");
  assert.equal(logged[0][1], state.createError);

  state.createError = null;
  const broken = makeSave({ getAssociatedItem: () => { throw new Error("gone"); } });
  const again = await captureErrors(async () => { result = await requestSaveInjury(broken); });
  assert.equal(result, null);
  assert.equal(again.length, 1);
  assert.equal(again[0][0], "technique-points | Could not prompt for an injury on Guard");
});

test("a save rolled by this user is checked, and other users' saves are left to them", async () => {
  reset();
  assert.equal(hooks.createChatMessage(makeSave(), {}, "other"), undefined);
  await tick();
  assert.deepEqual(state.created, []);
  assert.equal(hooks.createChatMessage(makeSave(), {}, "me"), undefined);
  await tick();
  assert.equal(state.created.length, 1);
  assert.deepEqual(state.created[0].flags["technique-points"].injuryPrompt, { actor: "Actor.guard", severity: "minor" });
});
