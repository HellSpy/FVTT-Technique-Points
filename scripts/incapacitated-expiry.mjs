const MODULE_ID = "technique-points";

export const FLAG = "endsWhenIncapacitated";

function actorOf(effect) {
  const parent = effect?.parent;
  return parent?.documentName === "Actor" ? parent : (parent?.actor ?? null);
}

export function incapacitates(effect) {
  return (effect?.active !== false) && !!effect?.statuses?.has?.("incapacitated");
}

export function endWhenIncapacitated(effect, userId) {
  if ( (userId !== game.userId) || !incapacitates(effect) ) return null;
  const actor = actorOf(effect);
  const ids = [];
  for ( const other of actor?.effects ?? [] ) {
    if ( (other !== effect) && other.flags?.[MODULE_ID]?.[FLAG] ) ids.push(other.id);
  }
  if ( !ids.length ) return null;
  return Promise.resolve(actor.deleteEmbeddedDocuments("ActiveEffect", ids)).catch(err => {
    console.error(`${MODULE_ID} | Could not end effects on ${actor.name}`, err);
  });
}

Hooks.on("createActiveEffect", (effect, options, userId) => { endWhenIncapacitated(effect, userId); });
Hooks.on("updateActiveEffect", (effect, changes, options, userId) => { endWhenIncapacitated(effect, userId); });
