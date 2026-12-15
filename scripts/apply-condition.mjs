const MODULE_ID = "technique-points";
const FLAG = "asCondition";

export function conditionOf(effect) {
  if ( (effect?.flags?.[MODULE_ID]?.[FLAG] !== true) || (effect.parent?.documentName !== "Actor") ) return null;
  const statuses = [...(effect.statuses ?? [])];
  if ( statuses.length !== 1 ) return null;
  const [status] = statuses;
  return (CONFIG.DND5E?.conditionTypes?.[status] && CONFIG.statusEffects?.[status]?._id) ? status : null;
}

export async function applyCondition(actor, status, source) {
  const id = CONFIG.statusEffects[status]._id;
  if ( actor.effects.has(id) ) return null;
  const condition = (await ActiveEffect.implementation.fromStatusEffect(status)).toObject();
  const data = {
    ...condition,
    _id: id,
    duration: { ...source.duration },
    _stats: { ...condition._stats, compendiumSource: source._stats?.compendiumSource ?? null,
      duplicateSource: source._stats?.duplicateSource ?? null },
    flags: { ...condition.flags, dnd5e: { ...condition.flags?.dnd5e, ...source.flags?.dnd5e } }
  };
  return ActiveEffect.implementation.create(data, { parent: actor, keepId: true });
}

export function replaceWithCondition(effect) {
  const status = conditionOf(effect);
  if ( !status ) return false;
  applyCondition(effect.parent, status, effect._source ?? effect).catch(err => {
    console.error(`${MODULE_ID} | Could not give ${effect.parent.name} the ${status} condition`, err);
  });
  return true;
}

Hooks.on("preCreateActiveEffect", effect => (replaceWithCondition(effect) ? false : undefined));
