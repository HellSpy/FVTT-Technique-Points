import "./roll-data.mjs";
import "./damage-expiry.mjs";
import "./roll-expiry.mjs";
import "./incapacitated-expiry.mjs";
import "./crit-range.mjs";
import "./crit-choice.mjs";
import "./usage-tags.mjs";
import "./finesse-or-light.mjs";
import "./melee-proficiency.mjs";
import "./enchantment-timer.mjs";
import "./apply-condition.mjs";
import "./injuries/sheet.mjs";
import "./injuries/prompts.mjs";
import "./injuries/ignore-speed.mjs";

const MODULE_ID = "technique-points";
const ITEM_IDENTIFIER = "technique-points";

const lastPercent = new WeakMap();

Hooks.on("renderCharacterActorSheet", (app, element) => renderBar(app, element));

export function findTechniquePointsItem(actor) {
  return actor?.items.find(item => item.identifier === ITEM_IDENTIFIER) ?? null;
}

export function parsePoints(text, current, max) {
  const match = String(text ?? "").trim().match(/^([+\-=]?)\s*(\d+)$/);
  if ( !match ) return current;
  const amount = Number(match[2]);
  let next = amount;
  if ( match[1] === "+" ) next = current + amount;
  else if ( match[1] === "-" ) next = current - amount;
  return Math.min(Math.max(next, 0), max);
}

function renderBar(app, element) {
  element.querySelector(".technique-points-bar")?.remove();

  const stats = element.querySelector(".sidebar .stats");
  const item = findTechniquePointsItem(app.actor);
  if ( !stats || !item ) return;

  const max = Math.max(Number(item.system.uses?.max) || 0, 0);
  const value = Math.min(Math.max(Number(item.system.uses?.value) || 0, 0), max);
  const percent = max ? (value / max) * 100 : 0;

  const bar = document.createElement("div");
  bar.className = "technique-points-bar";
  bar.innerHTML = `
    <div class="meter-group">
      <div class="label roboto-condensed-upper"><span></span></div>
      <div class="meter tp-meter" role="meter" aria-valuemin="0">
        <div class="tp-fill"><span class="tp-sweep"></span></div>
        <div class="label">
          <span class="value"></span>
          <span class="separator">&sol;</span>
          <span class="max"></span>
        </div>
      </div>
    </div>`;

  const title = bar.querySelector(".meter-group > .label");
  const meter = bar.querySelector(".tp-meter");
  const label = meter.querySelector(".label");

  title.querySelector("span").textContent = item.name;
  label.querySelector(".value").textContent = value;
  label.querySelector(".max").textContent = max;
  meter.setAttribute("aria-label", item.name);
  meter.setAttribute("aria-valuenow", value);
  meter.setAttribute("aria-valuemax", max);

  if ( app.isEditable && app.isEditMode ) {
    const text = game.i18n.format("TECHNIQUEPOINTS.Configure", { name: item.name });
    const button = document.createElement("button");
    button.type = "button";
    button.className = "config-button unbutton";
    button.dataset.tooltip = text;
    button.setAttribute("aria-label", text);
    button.innerHTML = '<i class="fas fa-cog" inert></i>';
    button.addEventListener("click", () => item.sheet.render({ force: true }));
    title.append(button);
  }

  if ( app.isEditable && max ) addEditing(meter, label, item, value, max);

  const previous = lastPercent.get(app) ?? percent;
  lastPercent.set(app, percent);
  meter.style.setProperty("--bar-percentage", `${previous}%`);
  stats.append(bar);
  if ( previous !== percent ) {
    void meter.offsetWidth;
    meter.style.setProperty("--bar-percentage", `${percent}%`);
  }
}

function addEditing(meter, label, item, value, max) {
  const input = document.createElement("input");
  input.type = "text";
  input.inputMode = "numeric";
  input.autocomplete = "off";
  input.hidden = true;
  input.setAttribute("aria-label", game.i18n.format("TECHNIQUEPOINTS.Edit", { name: item.name }));
  meter.append(input);
  meter.classList.add("editable");
  meter.tabIndex = 0;

  let cancelled = false;

  const open = () => {
    if ( !input.hidden ) return;
    cancelled = false;
    label.hidden = true;
    input.hidden = false;
    input.value = String(value);
    input.focus();
    input.select();
  };

  meter.addEventListener("click", open);
  meter.addEventListener("keydown", event => {
    if ( (event.target !== meter) || !["Enter", " "].includes(event.key) ) return;
    event.preventDefault();
    open();
  });

  input.addEventListener("keydown", event => {
    if ( event.key === "Enter" ) {
      event.preventDefault();
      input.blur();
    } else if ( event.key === "Escape" ) {
      event.preventDefault();
      event.stopPropagation();
      cancelled = true;
      input.blur();
    }
  });

  input.addEventListener("change", event => event.stopPropagation());

  input.addEventListener("blur", () => {
    const next = cancelled ? value : parsePoints(input.value, value, max);
    input.hidden = true;
    label.hidden = false;
    if ( next === value ) return;
    item.update({ "system.uses.spent": max - next }).catch(err => {
      console.error(`${MODULE_ID} | Could not update ${item.name}`, err);
    });
  });
}
