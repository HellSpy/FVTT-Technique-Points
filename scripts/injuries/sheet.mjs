import { injuriesOf } from "./injuries.mjs";
import { permanentThreshold } from "./rules.mjs";
import { promptInjury } from "./add-dialog.mjs";

Hooks.on("renderCharacterActorSheet", (app, element) => renderInjuries(app, element));
Hooks.on("renderNPCActorSheet", (app, element) => renderInjuries(app, element));

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

export function renderInjuries(app, element) {
  element.querySelector(".tp-injuries")?.remove();

  const sidebar = element.querySelector(".sidebar");
  const injuries = injuriesOf(app.actor);
  const canAdd = !!game.user?.isGM && !!app.isEditable;
  if ( !sidebar || (!injuries.length && !canAdd) ) return;

  const section = document.createElement("div");
  section.className = "tp-injuries";
  section.innerHTML = `
    <h3 class="icon">
      <i class="fas fa-bandage" inert></i>
      <span class="roboto-upper"></span>
    </h3>
    <ul class="unlist"></ul>`;
  const heading = section.querySelector("h3");
  const list = section.querySelector("ul");
  heading.querySelector("span").textContent = text("Title");

  if ( canAdd ) {
    const label = text("Add");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "tp-injury-add unbutton";
    button.dataset.tooltip = label;
    button.setAttribute("aria-label", label);
    button.innerHTML = '<i class="fas fa-plus" inert></i>';
    button.addEventListener("click", () => promptInjury(app.actor));
    heading.append(button);
  }

  for ( const injury of injuries ) list.append(injuryRow(injury));

  const threshold = permanentThreshold(injuries.filter(injury => injury.active));
  if ( threshold ) {
    const warning = document.createElement("p");
    warning.className = "tp-injury-warning";
    warning.textContent = text(`Warning.${threshold}`);
    section.append(warning);
  }

  const favorites = sidebar.querySelector(".favorites");
  if ( favorites ) favorites.before(section);
  else sidebar.append(section);
}

function injuryRow(injury) {
  const row = document.createElement("li");
  row.className = `tp-injury ${injury.severity}`;
  if ( injury.permanent ) row.classList.add("permanent");
  if ( !injury.active ) row.classList.add("inactive");
  row.tabIndex = 0;
  row.setAttribute("role", "button");
  row.innerHTML = '<div class="name-stacked"><span class="title"></span><span class="subtitle"></span></div>';

  const details = [text(`Part.${injury.part}`), text(`Severity.${injury.severity}`)];
  if ( injury.permanent ) details.push(text("Permanent"));
  row.querySelector(".title").textContent = injury.effect.name;
  row.querySelector(".subtitle").textContent = details.join(" · ");

  if ( injury.effect.img ) {
    const icon = document.createElement("img");
    icon.className = "gold-icon";
    icon.alt = "";
    icon.src = injury.effect.img;
    row.prepend(icon);
  }

  const open = () => injury.effect.sheet.render({ force: true });
  row.addEventListener("click", open);
  row.addEventListener("keydown", event => {
    if ( !["Enter", " "].includes(event.key) ) return;
    event.preventDefault();
    open();
  });
  return row;
}
