import { isOn } from "./crit-choice.mjs";

const MODULE_ID = "technique-points";
const MELEE_TYPES = new Set(["simpleM", "martialM", "improv"]);

export function meleeProficient(weapon) {
  if ( Number.isFinite(weapon?.proficient) || !MELEE_TYPES.has(weapon?.type?.value) ) return false;
  return isOn(weapon.parent?.actor?.flags?.[MODULE_ID]?.meleeProficiency);
}

export function wrapProficiency(WeaponData) {
  let source = WeaponData?.prototype;
  while ( source && !Object.getOwnPropertyDescriptor(source, "proficiencyMultiplier") ) source = Object.getPrototypeOf(source);
  const descriptor = source && Object.getOwnPropertyDescriptor(source, "proficiencyMultiplier");
  if ( typeof descriptor?.get !== "function" ) return false;
  Object.defineProperty(WeaponData.prototype, "proficiencyMultiplier", {
    configurable: true,
    enumerable: descriptor.enumerable,
    get() {
      const multiplier = descriptor.get.call(this);
      return (!multiplier && meleeProficient(this)) ? 1 : multiplier;
    }
  });
  return true;
}

Hooks.once("init", () => {
  if ( wrapProficiency(CONFIG.Item?.dataModels?.weapon) ) return;
  console.warn(`${MODULE_ID} | Could not find dnd5e's weapon proficiency, so melee weapon proficiency from effects is off`);
});
