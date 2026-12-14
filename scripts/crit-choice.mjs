import { PROPERTY } from "./injuries/prompts.mjs";

const MODULE_ID = "technique-points";
const CHOICES = ["max", "injury"];

export function isOn(value) {
  if ( (value === undefined) || (value === null) || (value === false) ) return false;
  return !["", "0", "false"].includes(String(value).trim().toLowerCase());
}

export function offersChoice(activity, config) {
  if ( !config?.isCritical ) return false;
  const item = activity?.item;
  if ( (item?.type !== "weapon") || !(item.system?.proficiencyMultiplier > 0) ) return false;
  const actionType = activity.getActionType?.(config.attackMode);
  return isOn(activity.actor?.flags?.[MODULE_ID]?.critChoice?.[actionType]);
}

export function maximizeDice(formula) {
  return String(formula).replace(/(?<![\w.@])(\d*)d(\d+)(?!\d)/g, (match, number, faces) => `${number}d${faces}min${faces}`);
}

export function maximizeWeaponDice(config) {
  const roll = config?.rolls?.find(r => r.base);
  if ( !roll?.parts?.length ) return false;
  roll.parts[0] = maximizeDice(roll.parts[0]);
  return true;
}

export function withChoice(choice, config, message) {
  if ( choice === "max" ) return [{ ...config, [MODULE_ID]: { ...config[MODULE_ID], maxWeaponDice: true } }, message];
  if ( choice !== "injury" ) return [config, message];
  const data = message?.data ?? {};
  const flags = data.flags ?? {};
  return [config, { ...message, data: { ...data, flags: { ...flags, [MODULE_ID]: { ...flags[MODULE_ID], [PROPERTY]: true } } } }];
}

export async function askChoice() {
  const text = key => game.i18n.localize(`TECHNIQUEPOINTS.CritChoice.${key}`);
  const choice = await foundry.applications.api.DialogV2.wait({
    window: { title: text("Title") },
    content: `<p>${text("Prompt")}</p>`,
    buttons: [
      { action: "max", label: text("Max"), icon: "fa-solid fa-dice-d20", default: true },
      { action: "injury", label: text("Injury"), icon: "fa-solid fa-droplet" }
    ],
    rejectClose: false
  });
  return CHOICES.includes(choice) ? choice : null;
}

export function wrapRollDamage(activityClass, ask = askChoice) {
  const original = activityClass?.prototype?.rollDamage;
  if ( typeof original !== "function" ) return false;
  activityClass.prototype.rollDamage = async function(config = {}, dialog = {}, message = {}) {
    if ( offersChoice(this, config) ) {
      let choice = null;
      try {
        choice = await ask(this);
      } catch ( err ) {
        console.error(`${MODULE_ID} | Could not ask for a critical hit choice`, err);
      }
      [config, message] = withChoice(choice, config, message);
    }
    return original.call(this, config, dialog, message);
  };
  return true;
}

Hooks.once("setup", () => {
  if ( !wrapRollDamage(CONFIG.DND5E?.activityTypes?.attack?.documentClass) ) {
    console.warn(`${MODULE_ID} | Could not find dnd5e's attack activity, so critical hit choices are off`);
  }
});
Hooks.on("dnd5e.preRollDamageV2", config => {
  if ( config?.[MODULE_ID]?.maxWeaponDice ) maximizeWeaponDice(config);
});
