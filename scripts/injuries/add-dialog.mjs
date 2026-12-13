import { BODY_PARTS, SEVERITIES, bodyPartForRoll } from "./rules.mjs";
import { presetsFor } from "./presets.mjs";
import { addInjury } from "./injuries.mjs";

const MODULE_ID = "technique-points";

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

function options(keys, group, selected) {
  return keys.map(key => {
    return `<option value="${key}"${key === selected ? " selected" : ""}>${text(`${group}.${key}`)}</option>`;
  }).join("");
}

export function presetOptions(severity, part) {
  const ids = presetsFor(severity, part).map(preset => preset.id);
  return `<option value="">${text("Field.Custom")}</option>${options(ids, "Preset")}`;
}

export function dialogContent({ severity } = {}) {
  const roll = text("Field.RollPart");
  const chosen = SEVERITIES.includes(severity) ? severity : SEVERITIES[0];
  return `
    <div class="form-group">
      <label for="tp-injury-severity">${text("Field.Severity")}</label>
      <div class="form-fields">
        <select id="tp-injury-severity" name="severity">${options(SEVERITIES, "Severity", chosen)}</select>
      </div>
    </div>
    <div class="form-group">
      <label for="tp-injury-part">${text("Field.Part")}</label>
      <div class="form-fields">
        <select id="tp-injury-part" name="part">${options(BODY_PARTS, "Part")}</select>
        <button type="button" class="tp-injury-roll icon fa-solid fa-dice-d6" data-tooltip="${roll}"
                aria-label="${roll}"></button>
      </div>
    </div>
    <div class="form-group">
      <label for="tp-injury-preset">${text("Field.Preset")}</label>
      <div class="form-fields">
        <select id="tp-injury-preset" name="preset">${presetOptions(chosen, BODY_PARTS[0])}</select>
      </div>
    </div>
    <div class="form-group">
      <label for="tp-injury-name">${text("Field.Name")}</label>
      <div class="form-fields">
        <input id="tp-injury-name" type="text" name="name" placeholder="${text("Field.NamePlaceholder")}">
      </div>
    </div>
    <div class="form-group">
      <label for="tp-injury-permanent">${text("Field.Permanent")}</label>
      <div class="form-fields">
        <input id="tp-injury-permanent" type="checkbox" name="permanent">
      </div>
      <p class="hint">${text("Field.PermanentHint")}</p>
    </div>`;
}

export async function rollBodyPart(actor) {
  const roll = await new Roll("1d6").evaluate();
  const part = bodyPartForRoll(roll.total);
  await roll.toMessage({
    flavor: game.i18n.format("TECHNIQUEPOINTS.Injuries.RollFlavor", { part: text(`Part.${part}`) }),
    speaker: ChatMessage.getSpeaker({ actor })
  });
  return part;
}

export function activateDialog(form, actor) {
  const { severity, part, preset } = form.elements;
  const refresh = () => { preset.innerHTML = presetOptions(severity.value, part.value); };
  severity.addEventListener("change", refresh);
  part.addEventListener("change", refresh);

  const button = form.querySelector(".tp-injury-roll");
  button.addEventListener("click", async () => {
    button.disabled = true;
    try {
      part.value = await rollBodyPart(actor);
      refresh();
    } catch ( err ) {
      console.error(`${MODULE_ID} | Could not roll a body part for ${actor.name}`, err);
    } finally {
      button.disabled = false;
    }
  });
}

export async function promptInjury(actor, defaults) {
  try {
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: game.i18n.format("TECHNIQUEPOINTS.Injuries.AddFor", { name: actor.name }) },
      content: dialogContent(defaults),
      ok: { label: "TECHNIQUEPOINTS.Injuries.Add", icon: "fa-solid fa-plus" },
      render: (event, dialog) => activateDialog(dialog.element.querySelector("form"), actor),
      rejectClose: false
    });
    return await addInjury(actor, data);
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not add an injury to ${actor.name}`, err);
    return null;
  }
}
