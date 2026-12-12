import { BODY_PARTS, SEVERITIES, isPermanent } from "./rules.mjs";
import { DEFAULT_ICON, findPreset } from "./presets.mjs";

const MODULE_ID = "technique-points";

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

function isValid(injury) {
  return SEVERITIES.includes(injury?.severity) && BODY_PARTS.includes(injury?.part);
}

export function injuriesOf(actor) {
  const injuries = [];
  for ( const effect of actor?.effects ?? [] ) {
    const data = effect.flags?.[MODULE_ID]?.injury;
    if ( !isValid(data) ) continue;
    injuries.push({
      effect,
      severity: data.severity,
      part: data.part,
      permanent: isPermanent(data),
      active: !effect.disabled
    });
  }
  return injuries;
}

function injuryName(injury, preset) {
  const given = String(injury.name ?? "").trim();
  if ( given ) return given;
  if ( preset ) return text(`Preset.${preset.id}`);
  return game.i18n.format("TECHNIQUEPOINTS.Injuries.DefaultName", {
    severity: text(`Severity.${injury.severity}`),
    part: text(`Part.${injury.part}`)
  });
}

export function injuryEffectData(injury) {
  if ( !isValid(injury) ) return null;
  const { severity, part } = injury;
  const preset = findPreset(severity, part, injury.preset);
  const data = {
    name: injuryName(injury, preset),
    img: preset?.img ?? DEFAULT_ICON,
    flags: { [MODULE_ID]: { injury: { severity, part, permanent: isPermanent(injury) } } }
  };
  if ( preset?.described ) data.description = `<p>${text(`PresetDescription.${preset.id}`)}</p>`;
  if ( preset?.changes ) data.system = { changes: preset.changes.map(change => ({ ...change })) };
  return data;
}

export function addInjury(actor, injury) {
  const data = injuryEffectData(injury);
  if ( !data ) return null;
  return actor.createEmbeddedDocuments("ActiveEffect", [data]);
}
