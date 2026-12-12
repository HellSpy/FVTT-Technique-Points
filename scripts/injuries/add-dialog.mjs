import { BODY_PARTS, SEVERITIES, bodyPartForRoll } from "./rules.mjs";
import { addInjury } from "./injuries.mjs";

const MODULE_ID = "technique-points";

export const ROLL_PART = "roll";

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

function options(keys, group) {
  return keys.map(key => `<option value="${key}">${text(`${group}.${key}`)}</option>`).join("");
}

export function dialogContent() {
  return `
    <div class="form-group">
      <label for="tp-injury-severity">${text("Field.Severity")}</label>
      <div class="form-fields">
        <select id="tp-injury-severity" name="severity">${options(SEVERITIES, "Severity")}</select>
      </div>
    </div>
    <div class="form-group">
      <label for="tp-injury-part">${text("Field.Part")}</label>
      <div class="form-fields">
        <select id="tp-injury-part" name="part">
          <option value="${ROLL_PART}">${text("Field.RollPart")}</option>
          ${options(BODY_PARTS, "Part")}
        </select>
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

export async function resolvePart(part, actor) {
  if ( part !== ROLL_PART ) return part;
  const roll = await new Roll("1d6").evaluate();
  const rolled = bodyPartForRoll(roll.total);
  await roll.toMessage({
    flavor: game.i18n.format("TECHNIQUEPOINTS.Injuries.RollFlavor", { part: text(`Part.${rolled}`) }),
    speaker: ChatMessage.getSpeaker({ actor })
  });
  return rolled;
}

export async function promptInjury(actor) {
  try {
    const data = await foundry.applications.api.DialogV2.input({
      window: { title: game.i18n.format("TECHNIQUEPOINTS.Injuries.AddFor", { name: actor.name }) },
      content: dialogContent(),
      ok: { label: "TECHNIQUEPOINTS.Injuries.Add", icon: "fa-solid fa-plus" },
      rejectClose: false
    });
    if ( !data ) return null;
    const part = await resolvePart(data.part, actor);
    return await addInjury(actor, { ...data, part });
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not add an injury to ${actor.name}`, err);
    return null;
  }
}
