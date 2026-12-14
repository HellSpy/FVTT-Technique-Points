const MODULE_ID = "technique-points";
const FLAG = "finesseOrLight";
const BARRED = ["hvy", "spc"];

export function grantsFinesseOrLight(activity) {
  return (activity?.effects ?? []).some(profile => {
    return activity.item?.effects?.get?.(profile._id)?.flags?.[MODULE_ID]?.[FLAG] === true;
  });
}

export function refuseBarred(activity, item, errors) {
  if ( !Array.isArray(errors) || !grantsFinesseOrLight(activity) ) return;
  if ( !BARRED.some(property => item?.system?.properties?.has?.(property)) ) return;
  errors.push(new Error(game.i18n.format("TECHNIQUEPOINTS.FinesseOrLight.Barred", { item: item.name })));
}

export function finesseOrLight(item, enchantment) {
  if ( enchantment?.flags?.[MODULE_ID]?.[FLAG] !== true ) return;
  if ( !item?.system?.properties?.has?.("fin") ) return;
  for ( const change of enchantment.system?.changes ?? [] ) {
    if ( (change.key === "system.properties") && (change.value === "fin") ) change.value = "lgt";
  }
}

Hooks.on("dnd5e.canEnchant", (activity, item, errors) => { refuseBarred(activity, item, errors); });
Hooks.on("dnd5e.preApplyEnchantment", (item, enchantment) => { finesseOrLight(item, enchantment); });
