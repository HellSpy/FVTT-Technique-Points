const MODULE_ID = "technique-points";
const FLAG = "enchantmentTimer";

export function enchantmentStart(effect) {
  if ( (effect?.flags?.[MODULE_ID]?.[FLAG] !== true) || effect.start ) return null;
  const enchantment = effect.parent?.effects?.get?.(effect.flags.dnd5e?.dependentOn);
  if ( (enchantment?.type !== "enchantment") || !enchantment.start ) return null;
  return { ...enchantment.start };
}

export function matchEnchantmentStart(effect) {
  const start = enchantmentStart(effect);
  if ( start ) effect.updateSource({ start });
}

Hooks.on("preCreateActiveEffect", effect => { matchEnchantmentStart(effect); });
