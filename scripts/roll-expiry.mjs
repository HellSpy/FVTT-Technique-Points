import { TURN_END_EXPIRIES } from "./damage-expiry.mjs";

const MODULE_ID = "technique-points";

export const NEXT_ROLL = "nextRoll";

const ACTION_TYPES = new Set(["mwak", "rwak", "msak", "rsak"]);
const ROLL_KEY = /^system\.rolls\.(attack|damage)\.(?:(mwak|rwak|msak|rsak)\.)?(\w+)$/;
const NAMED_ROLL = /^(attack|damage)(?:\.(mwak|rwak|msak|rsak))?$/;

export function registerNextRoll(config) {
  config.expiryEvents[NEXT_ROLL] = "TECHNIQUEPOINTS.Expiry.NextRoll";
  config.documentClass?.DURATIONLESS_EXPIRIES?.add(NEXT_ROLL);
}

export function rollsChanged(effect) {
  const changes = effect.system?.changes ?? effect.changes ?? [];
  return changes.flatMap(change => {
    const [, kind, actionType = null, field] = String(change.key ?? "").match(ROLL_KEY) ?? [];
    return (kind && !ACTION_TYPES.has(field)) ? [{ kind, actionType }] : [];
  });
}

export function rollNamed(effect) {
  const named = effect.flags?.[MODULE_ID]?.endsAfterRoll;
  const [, kind, actionType = null] = (typeof named === "string" ? named.match(NAMED_ROLL) : null) ?? [];
  return kind ? [{ kind, actionType }] : [];
}

export function endsAfter(effect, kind, actionType) {
  const named = rollNamed(effect);
  const rolls = named.length ? named : rollsChanged(effect);
  if ( !rolls.length ) return true;
  return rolls.some(roll => (roll.kind === kind) && (!roll.actionType || (roll.actionType === actionType)));
}

export function endAfterRoll(kind, rolls, { subject } = {}) {
  const actor = subject?.actor;
  if ( !actor?.isOwner ) return null;
  const mode = kind === "attack" ? rolls?.[0]?.options?.attackMode : rolls?.[0]?.data?.roll?.attack?.mode;
  const actionType = subject.getActionType?.(mode) ?? null;
  const ids = [];
  for ( const effect of actor.effects ?? [] ) {
    if ( effect.active && (effect.duration?.expiry === NEXT_ROLL) && endsAfter(effect, kind, actionType) ) ids.push(effect.id);
  }
  if ( !ids.length ) return null;
  return actor.deleteEmbeddedDocuments("ActiveEffect", ids).catch(err => {
    console.error(`${MODULE_ID} | Could not end effects on ${actor.name}`, err);
  });
}

TURN_END_EXPIRIES.add(NEXT_ROLL);

Hooks.once("init", () => registerNextRoll(CONFIG.ActiveEffect));
Hooks.on("dnd5e.rollAttackV2", (rolls, data) => { endAfterRoll("attack", rolls, data); });
Hooks.on("dnd5e.rollDamageV2", (rolls, data) => { endAfterRoll("damage", rolls, data); });
