import { injuriesOf } from "./injuries.mjs";
import { permanentThreshold } from "./rules.mjs";
import { promptInjury } from "./add-dialog.mjs";

const MODULE_ID = "technique-points";

Hooks.on("renderCharacterActorSheet", (app, element) => renderInjuries(app, element));
Hooks.on("renderNPCActorSheet", (app, element) => renderInjuries(app, element));

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

export function renderInjuries(app, element) {
  element.querySelector(".tp-injuries")?.remove();

  const sidebar = element.querySelector(".sidebar");
  const injuries = injuriesOf(app.actor);
  const canEdit = !!game.user?.isGM && !!app.isEditable;
  if ( !sidebar || (!injuries.length && !canEdit) ) return;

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

  if ( canEdit ) {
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

  for ( const injury of injuries ) list.append(injuryRow(injury, canEdit));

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

function injuryRow(injury, canEdit) {
  const { effect } = injury;
  const row = document.createElement("li");
  row.className = `tp-injury ${injury.severity}`;
  if ( injury.permanent ) row.classList.add("permanent");
  if ( !injury.active ) row.classList.add("inactive");
  row.innerHTML = `
    <div class="tp-injury-open" role="button" tabindex="0">
      <div class="name-stacked"><span class="title"></span><span class="subtitle"></span></div>
    </div>`;

  const details = [text(`Part.${injury.part}`), text(`Severity.${injury.severity}`)];
  if ( injury.permanent ) details.push(text("Permanent"));
  row.querySelector(".title").textContent = effect.name;
  row.querySelector(".subtitle").textContent = details.join(" · ");

  const opener = row.querySelector(".tp-injury-open");
  if ( effect.img ) {
    const icon = document.createElement("img");
    icon.className = "gold-icon";
    icon.alt = "";
    icon.src = effect.img;
    opener.prepend(icon);
  }

  const open = () => effect.sheet.render({ force: true });
  opener.addEventListener("click", open);
  opener.addEventListener("keydown", event => {
    if ( !["Enter", " "].includes(event.key) ) return;
    event.preventDefault();
    open();
  });

  if ( canEdit ) row.append(removeButton(effect));
  return row;
}

function removeButton(effect) {
  const label = game.i18n.format("TECHNIQUEPOINTS.Injuries.Remove", { name: effect.name });
  const button = document.createElement("button");
  button.type = "button";
  button.className = "tp-injury-remove unbutton";
  button.dataset.tooltipText = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = '<i class="fas fa-trash" inert></i>';
  button.addEventListener("click", () => confirmRemove(effect));
  return button;
}

export async function confirmRemove(effect) {
  try {
    return await effect.deleteDialog({
      window: { title: game.i18n.format("TECHNIQUEPOINTS.Injuries.RemoveTitle", { name: effect.name }) },
      content: `<p>${text("RemoveWarning")}</p>`
    });
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not remove the injury ${effect.name}`, err);
    return null;
  }
}
