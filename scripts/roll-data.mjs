import { countByPrefix } from "./known-techniques.mjs";
import { hitCounters } from "./hit-counters.mjs";

const MODULE_ID = "technique-points";

export function addToRollData(documentClass) {
  const original = documentClass.prototype.getRollData;
  documentClass.prototype.getRollData = function(...args) {
    const actor = this;
    const rollData = original.apply(this, args);
    rollData.flags = {
      ...rollData.flags,
      [MODULE_ID]: {
        ...rollData.flags?.[MODULE_ID],
        ...hitCounters(actor.effects),
        get known() {
          return countByPrefix(actor.items);
        }
      }
    };
    return rollData;
  };
}

Hooks.once("init", () => addToRollData(CONFIG.Actor.documentClass));
