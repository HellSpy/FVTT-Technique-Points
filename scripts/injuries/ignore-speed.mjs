import { isOn } from "../crit-choice.mjs";

const MODULE_ID = "technique-points";
const FLAG_KEY = `flags.${MODULE_ID}.ignoreInjurySpeed`;
const MOVEMENT = "system.attributes.movement.";

export function ignoresInjurySpeed(actor) {
  for ( const effect of actor?.allApplicableEffects?.() ?? [] ) {
    if ( !effect.active ) continue;
    if ( (effect.system?.changes ?? []).some(change => (change.key === FLAG_KEY) && isOn(change.value)) ) return true;
  }
  return false;
}

export function skipsChange(effect, change) {
  if ( !effect?.flags?.[MODULE_ID]?.injury ) return false;
  if ( !String(change?.key ?? "").startsWith(MOVEMENT) ) return false;
  return ignoresInjurySpeed(effect.parent);
}

export function wrapShouldApplyChange(EffectClass) {
  const original = EffectClass?.prototype?.shouldApplyChange;
  if ( typeof original !== "function" ) return false;
  EffectClass.prototype.shouldApplyChange = function(change, options) {
    if ( skipsChange(this, change) ) return false;
    return original.call(this, change, options);
  };
  return true;
}

Hooks.once("init", () => {
  if ( wrapShouldApplyChange(CONFIG.ActiveEffect?.documentClass) ) return;
  console.warn(`${MODULE_ID} | Could not find how effects apply their changes, so ignoring injury speed is off`);
});
