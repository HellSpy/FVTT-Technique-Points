const MODULE_ID = "technique-points";

export function critRangeBonus(actor, actionType) {
  const formula = actor?.flags?.[MODULE_ID]?.critRange?.[actionType];
  if ( (formula === undefined) || (formula === null) || (String(formula).trim() === "") ) return 0;
  try {
    const total = Roll.create(String(formula), actor.getRollData?.() ?? {}).evaluateSync().total;
    return Number.isFinite(total) ? Math.max(Math.trunc(total), 0) : 0;
  } catch ( err ) {
    console.warn(`${MODULE_ID} | Could not work out the crit range of ${actor.name} from "${formula}"`, err);
    return 0;
  }
}

export function applyCritRange(process, config) {
  const activity = process?.subject;
  const actor = activity?.actor;
  if ( !config?.options || !actor?.flags?.[MODULE_ID]?.critRange ) return;
  const actionType = activity.getActionType?.(config.options.attackMode);
  const threshold = activity.criticalThreshold ?? 20;
  config.options.criticalSuccess = Math.max(threshold - critRangeBonus(actor, actionType), 1);
}

Hooks.on("dnd5e.postBuildAttackRollConfig", (process, config) => { applyCritRange(process, config); });
