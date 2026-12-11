const MODULE_ID = "technique-points";

export function counterKey(name) {
  const words = String(name ?? "").match(/[A-Za-z0-9]+/g);
  if ( !words ) return null;
  const [first, ...rest] = words;
  return `${first.toLowerCase()}${rest.map(word => word[0].toUpperCase() + word.slice(1).toLowerCase()).join("")}Hits`;
}

export function countsHits(effect) {
  const key = counterKey(effect.name);
  if ( !key ) return false;
  const reference = `@flags.${MODULE_ID}.${key}`;
  const changes = effect.system?.changes ?? effect.changes ?? [];
  return changes.some(change => typeof change.value === "string"
    && change.value.replace(/[{}]/g, "").split(/[^@\w.-]+/).includes(reference));
}

export function hitCounters(effects) {
  const counters = {};
  for ( const effect of effects ?? [] ) {
    const key = counterKey(effect.name);
    if ( key ) counters[key] = Math.max(counters[key] ?? 0, Number(effect.flags?.[MODULE_ID]?.hits) || 0);
  }
  return counters;
}

export function recordHit(rolls, { subject } = {}) {
  const actor = subject?.actor;
  if ( !actor?.isOwner ) return [];
  const mode = rolls?.[0]?.data?.roll?.attack?.mode;
  if ( subject.getActionType?.(mode) !== "mwak" ) return [];

  const updates = [];
  for ( const effect of actor.effects ?? [] ) {
    if ( !effect.active || !countsHits(effect) ) continue;
    const hits = (Number(effect.flags?.[MODULE_ID]?.hits) || 0) + 1;
    updates.push(Promise.resolve(effect.update({ [`flags.${MODULE_ID}.hits`]: hits })).catch(err => {
      console.error(`${MODULE_ID} | Could not count a hit for ${effect.name}`, err);
    }));
  }
  return updates;
}

export function resetOnRestart(effect, changes) {
  if ( !changes?.start || !effect.flags?.[MODULE_ID]?.hits ) return;
  changes.flags ??= {};
  changes.flags[MODULE_ID] = { ...changes.flags[MODULE_ID], hits: 0 };
}

Hooks.on("dnd5e.rollDamageV2", (rolls, data) => { recordHit(rolls, data); });
Hooks.on("preUpdateActiveEffect", (effect, changes) => resetOnRestart(effect, changes));
