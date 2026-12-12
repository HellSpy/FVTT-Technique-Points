import { BODY_PARTS, SEVERITIES, isPermanent } from "./rules.mjs";

const MODULE_ID = "technique-points";
const ICON = "icons/svg/blood.svg";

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

export function injuryEffectData(injury) {
  if ( !isValid(injury) ) return null;
  const { severity, part } = injury;
  const name = String(injury.name ?? "").trim() || game.i18n.format("TECHNIQUEPOINTS.Injuries.DefaultName", {
    severity: game.i18n.localize(`TECHNIQUEPOINTS.Injuries.Severity.${severity}`),
    part: game.i18n.localize(`TECHNIQUEPOINTS.Injuries.Part.${part}`)
  });
  return {
    name,
    img: ICON,
    flags: { [MODULE_ID]: { injury: { severity, part, permanent: isPermanent(injury) } } }
  };
}

export function addInjury(actor, injury) {
  const data = injuryEffectData(injury);
  if ( !data ) return null;
  return actor.createEmbeddedDocuments("ActiveEffect", [data]);
}
