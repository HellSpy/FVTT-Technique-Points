const MODULE_ID = "technique-points";

export const EXPIRY_EVENT = "damageOrTurnEnd";

export function registerExpiry(config) {
  config.expiryEvents[EXPIRY_EVENT] = "TECHNIQUEPOINTS.Expiry.DamageOrTurnEnd";
  config.documentClass?.DURATIONLESS_EXPIRIES?.add(EXPIRY_EVENT);
}

export function endEffects(actor) {
  const ids = [];
  for ( const effect of actor?.effects ?? [] ) {
    if ( effect.active && (effect.duration?.expiry === EXPIRY_EVENT) ) ids.push(effect.id);
  }
  if ( !ids.length ) return null;
  return Promise.resolve(actor.deleteEmbeddedDocuments("ActiveEffect", ids)).catch(err => {
    console.error(`${MODULE_ID} | Could not end effects on ${actor.name}`, err);
  });
}

export function endOnDamage(actor, userId) {
  return userId === game.userId ? endEffects(actor) : null;
}

export function endForCombat(combat) {
  if ( !game.user?.isActiveGM ) return [];
  const actors = new Set();
  for ( const combatant of combat?.combatants ?? [] ) actors.add(combatant.actor);
  return [...actors].map(endEffects).filter(Boolean);
}

Hooks.once("init", () => registerExpiry(CONFIG.ActiveEffect));
Hooks.on("dnd5e.damageActor", (actor, changes, update, userId) => { endOnDamage(actor, userId); });
Hooks.on("combatTurnChange", combat => { endForCombat(combat); });
Hooks.on("deleteCombat", combat => { endForCombat(combat); });
