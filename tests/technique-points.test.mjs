import { test } from "node:test";
import assert from "node:assert/strict";
import { JSDOM } from "jsdom";

const dom = new JSDOM("<!DOCTYPE html><body></body>");
const { document, Event, KeyboardEvent } = dom.window;
const hooks = {};

globalThis.document = document;
globalThis.Hooks = { on: (name, fn) => { hooks[name] = fn; }, once: () => {} };
globalThis.game = { i18n: { format: (key, data) => `${key}:${data.name}` } };

const { parsePoints, findTechniquePointsItem } = await import("../scripts/technique-points.mjs");

function makeItem({ name = "Technique Points", identifier = "technique-points", max = 5, value = 3 } = {}) {
  const item = {
    name,
    identifier,
    system: { uses: { max, value, spent: max - value } },
    updates: [],
    sheetRenders: [],
    sheet: { render: options => item.sheetRenders.push(options) },
    update(data) {
      item.updates.push(data);
      const uses = item.system.uses;
      uses.spent = data["system.uses.spent"];
      uses.value = Math.min(Math.max(uses.max - uses.spent, 0), uses.max);
      item.onUpdate?.();
      return Promise.resolve(item);
    }
  };
  return item;
}

function makeApp(items, { editable = true, editMode = false } = {}) {
  return { actor: { items }, isEditable: editable, isEditMode: editMode };
}

function makeSheet({ stats = true } = {}) {
  const sheet = document.createElement("form");
  sheet.innerHTML = `
    <div class="sidebar"><div class="card">${stats ? `
      <div class="stats">
        <div class="meter-group hp"></div>
        <div class="meter-group hd"></div>
      </div>` : ""}
    </div></div>`;
  document.body.append(sheet);
  return sheet;
}

function addSpellPoints(sheet) {
  const groups = sheet.querySelectorAll(".sidebar .stats > .meter-group");
  const container = document.createElement("div");
  container.className = "sp-bar-container";
  groups[groups.length - 1].after(container);
}

function render(app, sheet) {
  hooks.renderCharacterActorSheet(app, sheet, {}, {});
}

function setup(itemOptions, appOptions) {
  const item = makeItem(itemOptions);
  const app = makeApp([item], appOptions);
  const sheet = makeSheet();
  item.onUpdate = () => render(app, sheet);
  render(app, sheet);
  return { item, app, sheet };
}

const bars = sheet => sheet.querySelectorAll(".technique-points-bar");
const meter = sheet => sheet.querySelector(".tp-meter");
const input = sheet => sheet.querySelector(".tp-meter input");
const text = (sheet, selector) => sheet.querySelector(selector).textContent;
const key = name => new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true });

test("parsePoints", () => {
  const cases = [
    ["4", 4], ["=4", 4], [" 4 ", 4], ["0", 0], ["9", 5],
    ["+1", 4], ["+2", 5], ["+9", 5], ["+ 2", 5],
    ["-1", 2], ["-9", 0],
    ["", 3], ["abc", 3], ["2.5", 3], ["--1", 3], ["1e3", 3], [null, 3], [undefined, 3]
  ];
  for ( const [typed, expected] of cases ) {
    assert.equal(parsePoints(typed, 3, 5), expected, `typed ${JSON.stringify(typed)}`);
  }
});

test("finds the item by identifier", () => {
  const item = makeItem();
  assert.equal(findTechniquePointsItem({ items: [makeItem({ identifier: "ki" }), item] }), item);
  assert.equal(findTechniquePointsItem({ items: [makeItem({ identifier: "ki" })] }), null);
  assert.equal(findTechniquePointsItem(undefined), null);
});

test("loading the module sets up the effect endings, critical hits and injury prompts", () => {
  for ( const name of ["dnd5e.damageActor", "combatTurnChange", "deleteCombat", "dnd5e.rollAttackV2", "createActiveEffect",
    "updateActiveEffect", "dnd5e.postBuildAttackRollConfig", "dnd5e.preRollDamageV2", "dnd5e.applyDamage", "createChatMessage",
    "dnd5e.canEnchant", "dnd5e.preApplyEnchantment", "preCreateActiveEffect"] ) {
    assert.equal(typeof hooks[name], "function", name);
  }
});

test("adds the bar at the end of the stats", () => {
  const { sheet } = setup();
  const bar = sheet.querySelector(".technique-points-bar");
  assert.equal(sheet.querySelector(".stats").lastElementChild, bar);
  assert.equal(text(sheet, ".technique-points-bar .meter-group > .label > span"), "Technique Points");
  assert.equal(text(sheet, ".tp-meter .value"), "3");
  assert.equal(text(sheet, ".tp-meter .max"), "5");
  assert.equal(meter(sheet).getAttribute("role"), "meter");
  assert.equal(meter(sheet).getAttribute("aria-valuenow"), "3");
  assert.equal(meter(sheet).getAttribute("aria-valuemax"), "5");
  assert.equal(meter(sheet).getAttribute("aria-label"), "Technique Points");
  assert.equal(meter(sheet).style.getPropertyValue("--bar-percentage"), "60%");
});

test("keeps one bar across renders", () => {
  const { app, sheet } = setup();
  render(app, sheet);
  render(app, sheet);
  assert.equal(bars(sheet).length, 1);
});

test("no bar without the item", () => {
  const sheet = makeSheet();
  render(makeApp([]), sheet);
  render(makeApp([makeItem({ identifier: "ki" })]), sheet);
  assert.equal(bars(sheet).length, 0);
});

test("removes the bar when the item is gone", () => {
  const { app, sheet } = setup();
  app.actor.items = [];
  render(app, sheet);
  assert.equal(bars(sheet).length, 0);
});

test("leaves a sheet without stats alone", () => {
  const sheet = makeSheet({ stats: false });
  render(makeApp([makeItem()]), sheet);
  assert.equal(bars(sheet).length, 0);
});

test("stays below the spell points bar", () => {
  const order = sheet => [...sheet.querySelector(".stats").children].slice(-2).map(el => el.className);
  const expected = ["sp-bar-container", "technique-points-bar"];

  const first = makeSheet();
  addSpellPoints(first);
  render(makeApp([makeItem()]), first);
  assert.deepEqual(order(first), expected);

  const later = makeSheet();
  render(makeApp([makeItem()]), later);
  addSpellPoints(later);
  assert.deepEqual(order(later), expected);
});

test("clicking the bar opens the input", () => {
  const { sheet } = setup();
  meter(sheet).click();
  assert.equal(input(sheet).hidden, false);
  assert.equal(meter(sheet).querySelector(".label").hidden, true);
  assert.equal(input(sheet).value, "3");
  assert.equal(document.activeElement, input(sheet));
});

test("enter on the focused bar opens the input", () => {
  const { sheet } = setup();
  meter(sheet).focus();
  meter(sheet).dispatchEvent(key("Enter"));
  assert.equal(input(sheet).hidden, false);
});

test("leaving the input saves the change", () => {
  const { item, sheet } = setup();
  meter(sheet).click();
  input(sheet).value = "-1";
  input(sheet).blur();
  assert.deepEqual(item.updates, [{ "system.uses.spent": 3 }]);
  assert.equal(text(sheet, ".tp-meter .value"), "2");
  assert.equal(meter(sheet).getAttribute("aria-valuenow"), "2");
  assert.equal(meter(sheet).style.getPropertyValue("--bar-percentage"), "40%");
});

test("enter saves the change", () => {
  const { item, sheet } = setup();
  meter(sheet).click();
  input(sheet).value = "=5";
  input(sheet).dispatchEvent(key("Enter"));
  assert.deepEqual(item.updates, [{ "system.uses.spent": 0 }]);
  assert.equal(text(sheet, ".tp-meter .value"), "5");
});

test("escape cancels the change", () => {
  const { item, sheet } = setup();
  let reachedSheet = false;
  sheet.addEventListener("keydown", () => { reachedSheet = true; });
  meter(sheet).click();
  input(sheet).value = "0";
  input(sheet).dispatchEvent(key("Escape"));
  assert.deepEqual(item.updates, []);
  assert.equal(input(sheet).hidden, true);
  assert.equal(meter(sheet).querySelector(".label").hidden, false);
  assert.equal(reachedSheet, false);
});

test("text that is not a number changes nothing", () => {
  const { item, sheet } = setup();
  meter(sheet).click();
  input(sheet).value = "abc";
  input(sheet).blur();
  assert.deepEqual(item.updates, []);
  assert.equal(input(sheet).hidden, true);
});

test("the same value is not saved again", () => {
  const { item, sheet } = setup();
  meter(sheet).click();
  input(sheet).value = "3";
  input(sheet).blur();
  assert.deepEqual(item.updates, []);
});

test("the input does not submit the actor sheet", () => {
  const { sheet } = setup();
  let changes = 0;
  sheet.addEventListener("change", () => changes++);
  meter(sheet).click();
  input(sheet).dispatchEvent(new Event("change", { bubbles: true }));
  assert.equal(changes, 0);
});

test("the cog shows only in edit mode and opens the item", () => {
  const play = setup();
  assert.equal(play.sheet.querySelector(".technique-points-bar .config-button"), null);

  const edit = setup({}, { editMode: true });
  const cog = edit.sheet.querySelector(".technique-points-bar .meter-group > .label > .config-button");
  assert.equal(cog.type, "button");
  cog.click();
  assert.deepEqual(edit.item.sheetRenders, [{ force: true }]);
  assert.equal(input(edit.sheet).hidden, true);
});

test("a read-only sheet shows the bar without controls", () => {
  const { item, sheet } = setup({}, { editable: false, editMode: true });
  meter(sheet).click();
  assert.equal(bars(sheet).length, 1);
  assert.equal(input(sheet), null);
  assert.equal(sheet.querySelector(".technique-points-bar .config-button"), null);
  assert.equal(meter(sheet).hasAttribute("tabindex"), false);
  assert.deepEqual(item.updates, []);
});

test("the item name is shown as text", () => {
  const name = "<img src=x> & <b>bold</b>";
  const { sheet } = setup({ name });
  assert.equal(text(sheet, ".technique-points-bar .meter-group > .label > span"), name);
  assert.equal(sheet.querySelector(".technique-points-bar img, .technique-points-bar b"), null);
});

test("no maximum shows an empty bar that cannot be edited", () => {
  for ( const max of [0, "", null, undefined] ) {
    const item = makeItem();
    item.system.uses = { max, value: 0, spent: 0 };
    const sheet = makeSheet();
    render(makeApp([item]), sheet);
    assert.equal(text(sheet, ".tp-meter .value"), "0", `max ${JSON.stringify(max)}`);
    assert.equal(text(sheet, ".tp-meter .max"), "0", `max ${JSON.stringify(max)}`);
    assert.equal(meter(sheet).style.getPropertyValue("--bar-percentage"), "0%");
    assert.equal(input(sheet), null);
  }
});

test("a value outside the range is shown within it", () => {
  const high = makeItem();
  high.system.uses.value = 9;
  const highSheet = makeSheet();
  render(makeApp([high]), highSheet);
  assert.equal(text(highSheet, ".tp-meter .value"), "5");
  assert.equal(meter(highSheet).style.getPropertyValue("--bar-percentage"), "100%");

  const low = makeItem();
  low.system.uses.value = -2;
  const lowSheet = makeSheet();
  render(makeApp([low]), lowSheet);
  assert.equal(text(lowSheet, ".tp-meter .value"), "0");
});
