const MODULE_ID = "technique-points";

export function countByPrefix(items) {
  const counts = {};
  for ( const item of items ?? [] ) {
    const identifier = item.identifier ?? "";
    const end = identifier.indexOf("-");
    if ( end < 1 ) continue;
    const prefix = identifier.slice(0, end);
    counts[prefix] = (counts[prefix] ?? 0) + 1;
  }
  return counts;
}

export function addKnownToRollData(documentClass) {
  const original = documentClass.prototype.getRollData;
  documentClass.prototype.getRollData = function(...args) {
    const actor = this;
    const rollData = original.apply(this, args);
    rollData.flags = {
      ...rollData.flags,
      [MODULE_ID]: {
        ...rollData.flags?.[MODULE_ID],
        get known() {
          return countByPrefix(actor.items);
        }
      }
    };
    return rollData;
  };
}

Hooks.once("init", () => addKnownToRollData(CONFIG.Actor.documentClass));
