import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";
import { i18n, makeActor, makeEffect } from "./helpers.mjs";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
const { document, KeyboardEvent } = dom.window;
const hooks = {};
const dialogs = [];

globalThis.document = document;
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; }, once: () => {} };
globalThis.game = { i18n, user: { isGM: true } };
globalThis.foundry = {
  applications: { api: { DialogV2: { input: async config => { dialogs.push(config); return null; } } } }
};

const { renderInjuries } = await import("../../scripts/injuries/sheet.mjs");

function makeSheet({ sidebar = true, favorites = true, npc = false } = {}) {
  const sheet = document.createElement("form");
  if ( npc ) sheet.innerHTML = '<div class="sidebar"><div class="pills-group"></div><div class="pills-group"></div></div>';
  else sheet.innerHTML = sidebar
    ? `<div class="sidebar"><div class="card"></div>${favorites ? '<div class="favorites"></div>' : ""}</div>`
    : "<div></div>";
  document.body.append(sheet);
  return sheet;
}

function setup(effects = [], { gm = true, editable = true, sheet = {} } = {}) {
  game.user = { isGM: gm };
  const actor = makeActor(effects, "Kael");
  const app = { actor, isEditable: editable };
  const element = makeSheet(sheet);
  renderInjuries(app, element);
  return { actor, app, element, section: element.querySelector(".tp-injuries") };
}

const rows = section => [...section.querySelectorAll("li.tp-injury")];
const moderate = count => Array.from({ length: count }, (unused, index) => makeEffect({ id: `m${index}` }));

test("lists the injuries between the character card and favorites", () => {
  const { element, section } = setup([
    makeEffect({ id: "a", name: "Broken leg" }),
    makeEffect({ id: "b", name: "Concussion", injury: { severity: "minor", part: "head" } })
  ]);
  assert.equal(section.querySelector("h3 span").textContent, "Injuries");
  assert.deepEqual([...element.querySelector(".sidebar").children].map(child => child.className),
    ["card", "tp-injuries", "favorites"]);
  assert.deepEqual(rows(section).map(row => row.querySelector(".title").textContent), ["Broken leg", "Concussion"]);
  assert.deepEqual(rows(section).map(row => row.querySelector(".subtitle").textContent),
    ["Left Leg · Moderate", "Head · Minor"]);
});

test("a row is marked with its severity", () => {
  const { section } = setup([
    makeEffect({ injury: { severity: "minor" } }),
    makeEffect({ injury: { severity: "moderate" } }),
    makeEffect({ injury: { severity: "severe" } })
  ]);
  assert.deepEqual(rows(section).map(row => row.className),
    ["tp-injury minor", "tp-injury moderate", "tp-injury severe permanent"]);
});

test("permanent and disabled injuries are shown as such", () => {
  const { section } = setup([
    makeEffect({ name: "Limp", injury: { severity: "minor", part: "rightLeg", permanent: true } }),
    makeEffect({ name: "Lost arm", injury: { severity: "severe", part: "leftArm" } }),
    makeEffect({ name: "Bruise", disabled: true, injury: { severity: "minor", part: "torso" } })
  ]);
  const [limp, lost, bruise] = rows(section);
  assert.equal(limp.querySelector(".subtitle").textContent, "Right Leg · Minor · Permanent");
  assert.equal(lost.querySelector(".subtitle").textContent, "Left Arm · Severe · Permanent");
  assert.equal(bruise.querySelector(".subtitle").textContent, "Torso · Minor");
  assert.deepEqual([limp, lost, bruise].map(row => row.classList.contains("inactive")), [false, false, true]);
});

test("a row shows the injury's icon", () => {
  const { section } = setup([
    makeEffect({ id: "a", img: "icons/commodities/bones/bone-broken-brown.webp" }),
    makeEffect({ id: "b" }),
    makeEffect({ id: "c", img: "" }),
    makeEffect({ id: "d", img: null })
  ]);
  const icons = rows(section).map(row => row.querySelector("img"));
  assert.equal(icons[0].getAttribute("src"), "icons/commodities/bones/bone-broken-brown.webp");
  assert.equal(icons[0].className, "gold-icon");
  assert.equal(icons[0].getAttribute("alt"), "");
  assert.equal(icons[0], rows(section)[0].firstElementChild);
  assert.equal(icons[0].nextElementSibling.className, "name-stacked");
  assert.deepEqual(icons.slice(1), [null, null, null]);
});

test("other effects are not listed", () => {
  const { section } = setup([makeEffect({ name: "Bless", injury: null }), makeEffect({ name: "Broken leg" })]);
  assert.deepEqual(rows(section).map(row => row.querySelector(".title").textContent), ["Broken leg"]);
});

test("the gm gets an add button, even without injuries", () => {
  const { section } = setup([]);
  const button = section.querySelector("h3 button.tp-injury-add");
  assert.equal(button.type, "button");
  assert.equal(button.getAttribute("aria-label"), "Add Injury");
  assert.equal(button.dataset.tooltip, "Add Injury");
  assert.equal(rows(section).length, 0);
});

test("the add button opens the dialog for the actor", async () => {
  dialogs.length = 0;
  const { section } = setup([]);
  section.querySelector(".tp-injury-add").click();
  await new Promise(resolve => setTimeout(resolve));
  assert.equal(dialogs.length, 1);
  assert.equal(dialogs[0].window.title, "Add Injury: Kael");
});

test("a player sees the injuries without an add button", () => {
  const { section } = setup([makeEffect()], { gm: false });
  assert.equal(rows(section).length, 1);
  assert.equal(section.querySelector("button"), null);
});

test("a player without injuries sees no section", () => {
  assert.equal(setup([], { gm: false }).section, null);
  assert.equal(setup([makeEffect({ injury: null })], { gm: false }).section, null);
});

test("a read-only sheet has no add button", () => {
  assert.equal(setup([], { editable: false }).section, null);
  const { section } = setup([makeEffect()], { editable: false });
  assert.equal(rows(section).length, 1);
  assert.equal(section.querySelector("button"), null);
});

test("clicking an injury opens its effect", () => {
  const effect = makeEffect();
  const { section } = setup([effect]);
  rows(section)[0].click();
  assert.deepEqual(effect.sheetRenders, [{ force: true }]);
});

test("an injury can be opened with the keyboard", () => {
  const effect = makeEffect();
  const { section } = setup([effect]);
  const [row] = rows(section);
  assert.equal(row.tabIndex, 0);
  assert.equal(row.getAttribute("role"), "button");
  for ( const key of ["Enter", " "] ) {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    row.dispatchEvent(event);
    assert.equal(event.defaultPrevented, true, JSON.stringify(key));
  }
  const other = new KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true });
  row.dispatchEvent(other);
  assert.equal(other.defaultPrevented, false);
  assert.equal(effect.sheetRenders.length, 2);
});

test("warns when three moderate injuries are active", () => {
  assert.equal(setup(moderate(2)).section.querySelector(".tp-injury-warning"), null);
  const warning = setup(moderate(3)).section.querySelector(".tp-injury-warning");
  assert.equal(warning.textContent,
    "3 moderate injuries without recuperating. This can become a permanent injury.");
});

test("warns when five minor injuries are active", () => {
  const minor = count => Array.from({ length: count }, () => makeEffect({ injury: { severity: "minor" } }));
  assert.equal(setup(minor(4)).section.querySelector(".tp-injury-warning"), null);
  assert.equal(setup(minor(5)).section.querySelector(".tp-injury-warning").textContent,
    "5 minor injuries without recuperating. This can become a permanent injury.");
});

test("disabled injuries do not count toward the warning", () => {
  const effects = [...moderate(2), makeEffect({ disabled: true })];
  assert.equal(setup(effects).section.querySelector(".tp-injury-warning"), null);
});

test("rendering again replaces the section", () => {
  const { app, element } = setup([makeEffect()]);
  app.actor.effects.push(makeEffect({ id: "b", name: "Concussion" }));
  renderInjuries(app, element);
  assert.equal(element.querySelectorAll(".tp-injuries").length, 1);
  assert.equal(rows(element).length, 2);

  app.actor.effects.length = 0;
  game.user = { isGM: false };
  renderInjuries(app, element);
  assert.equal(element.querySelector(".tp-injuries"), null);
});

test("an injury's name is shown as text", () => {
  const { section } = setup([makeEffect({ name: '<img src="x" onerror="alert(1)">' })]);
  assert.equal(section.querySelector("img"), null);
  assert.equal(rows(section)[0].querySelector(".title").textContent, '<img src="x" onerror="alert(1)">');
});

test("the section goes at the end of a sidebar without favorites", () => {
  const { element } = setup([makeEffect()], { sheet: { favorites: false } });
  assert.deepEqual([...element.querySelector(".sidebar").children].map(child => child.className),
    ["card", "tp-injuries"]);
});

test("an npc's injuries go below its other sidebar sections", () => {
  const { element, section } = setup([makeEffect({ name: "Broken leg" })], { sheet: { npc: true } });
  assert.deepEqual([...element.querySelector(".sidebar").children].map(child => child.className),
    ["pills-group", "pills-group", "tp-injuries"]);
  assert.deepEqual(rows(section).map(row => row.querySelector(".title").textContent), ["Broken leg"]);
  assert.ok(section.querySelector(".tp-injury-add"));
});

test("a sheet without a sidebar is left alone", () => {
  const { element, section } = setup([makeEffect()], { sheet: { sidebar: false } });
  assert.equal(section, null);
  assert.equal(element.innerHTML, "<div></div>");
});

test("nothing breaks without a user", () => {
  const actor = makeActor([makeEffect()]);
  const element = makeSheet();
  game.user = undefined;
  renderInjuries({ actor, isEditable: true }, element);
  assert.equal(element.querySelector(".tp-injury-add"), null);
  assert.equal(rows(element).length, 1);
});

test("the list is drawn when a character sheet renders", () => {
  game.user = { isGM: true };
  const element = makeSheet();
  assert.equal(hooks.renderCharacterActorSheet({ actor: makeActor([makeEffect()]), isEditable: true }, element, {}, {}),
    undefined);
  assert.equal(rows(element).length, 1);
});

test("the list is drawn when an npc sheet renders", () => {
  game.user = { isGM: true };
  const element = makeSheet({ npc: true });
  assert.equal(hooks.renderNPCActorSheet({ actor: makeActor([makeEffect()]), isEditable: true }, element, {}, {}),
    undefined);
  assert.equal(rows(element).length, 1);
});

test("only character and npc sheets get the list", () => {
  assert.deepEqual(Object.keys(hooks), ["renderCharacterActorSheet", "renderNPCActorSheet"]);
});
