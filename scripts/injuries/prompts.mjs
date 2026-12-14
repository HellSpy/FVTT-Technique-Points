import { injuryFromHit, injuryFromSave } from "./rules.mjs";
import { promptInjury } from "./add-dialog.mjs";

const MODULE_ID = "technique-points";
const ACTOR_TYPES = ["character", "npc"];
const ITEM_TYPES = ["feat", "weapon"];

export const PROPERTY = "causesInjury";

function text(key) {
  return game.i18n.localize(`TECHNIQUEPOINTS.Injuries.${key}`);
}

function escape(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
}

export function registerProperty(config) {
  config.itemProperties[PROPERTY] = { label: "TECHNIQUEPOINTS.Injuries.Property" };
  for ( const type of ITEM_TYPES ) config.validProperties[type]?.add(PROPERTY);
}

function causesInjury(message) {
  if ( message?.flags?.[MODULE_ID]?.[PROPERTY] === true ) return true;
  if ( message?.getAssociatedItem?.()?.system?.properties?.has(PROPERTY) ) return true;
  const flag = message?.getAssociatedActor?.()?.flags?.[MODULE_ID]?.[PROPERTY];
  return !!flag && !["0", "false"].includes(String(flag).trim().toLowerCase());
}

export function injuryForDamage(actor, amount, { originatingMessage: message } = {}) {
  if ( !ACTOR_TYPES.includes(actor?.type) ) return null;
  const hp = actor.system?.attributes?.hp;
  if ( !hp || ((actor.type === "npc") && !(hp.value > 0)) ) return null;
  const max = hp.effectiveMax ?? hp.max;
  const critical = !!message?.rolls?.some(roll => roll.isCritical === true);
  const hit = injuryFromHit({ amount, max, critical, feature: causesInjury(message) });
  return hit ? { ...hit, amount, max } : null;
}

export function injuryForSave(message) {
  if ( (message?.type !== "save") || ((message.system?.type ?? "ability") !== "ability") || message.system?.resisted ) return null;
  const item = message.getAssociatedItem?.();
  const failed = !!message.rolls?.some(roll => roll.isFailure === true);
  const hit = injuryFromSave({ failed, feature: !!item?.system?.properties?.has(PROPERTY) });
  if ( !hit ) return null;
  const actor = message.getAssociatedActor?.();
  if ( !ACTOR_TYPES.includes(actor?.type) ) return null;
  const hp = actor.system?.attributes?.hp;
  if ( !hp || ((actor.type === "npc") && !(hp.value > 0)) ) return null;
  return { ...hit, actor, item: item.name };
}

export function promptContent({ severity, reasons, amount, max, item }) {
  const title = game.i18n.format("TECHNIQUEPOINTS.Injuries.Prompt.Title", { severity: text(`Severity.${severity}`) });
  const items = reasons.map(reason => {
    return `<li>${game.i18n.format(`TECHNIQUEPOINTS.Injuries.Prompt.Reason.${reason}`, { amount, max, item: escape(item) })}</li>`;
  });
  return `
    <div class="tp-injury-prompt">
      <p><strong>${title}</strong></p>
      <ul>${items.join("")}</ul>
      <button type="button" class="tp-injury-prompt-add">
        <i class="fa-solid fa-plus" inert></i> ${text("Add")}
      </button>
    </div>`;
}

async function whisperPrompt(actor, hit) {
  const whisper = ChatMessage.getWhisperRecipients("GM").map(user => user.id);
  if ( !whisper.length ) return null;
  return ChatMessage.create({
    content: promptContent(hit),
    speaker: ChatMessage.getSpeaker({ actor }),
    whisper,
    flags: { [MODULE_ID]: { injuryPrompt: { actor: actor.uuid, severity: hit.severity } } }
  });
}

export async function requestInjury(actor, amount, options) {
  try {
    const hit = injuryForDamage(actor, amount, options);
    return hit ? await whisperPrompt(actor, hit) : null;
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not prompt for an injury on ${actor?.name}`, err);
    return null;
  }
}

export async function requestSaveInjury(message) {
  let hit = null;
  try {
    hit = injuryForSave(message);
    return hit ? await whisperPrompt(hit.actor, hit) : null;
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not prompt for an injury on ${hit?.actor?.name ?? message?.speaker?.alias}`, err);
    return null;
  }
}

export async function openPrompt({ actor: uuid, severity }) {
  let actor = null;
  try {
    actor = await fromUuid(uuid);
  } catch ( err ) {
    console.error(`${MODULE_ID} | Could not find the injured creature ${uuid}`, err);
  }
  if ( !actor ) {
    ui.notifications.warn("TECHNIQUEPOINTS.Injuries.Prompt.Missing", { localize: true });
    return null;
  }
  return promptInjury(actor, { severity });
}

export function activatePrompt(message, html) {
  const data = message?.flags?.[MODULE_ID]?.injuryPrompt;
  const button = data ? html.querySelector(".tp-injury-prompt-add") : null;
  if ( !button ) return;
  if ( game.user?.isGM ) button.addEventListener("click", () => openPrompt(data));
  else button.remove();
}

Hooks.once("init", () => registerProperty(CONFIG.DND5E));
Hooks.on("dnd5e.applyDamage", (actor, amount, options) => { requestInjury(actor, amount, options); });
Hooks.on("createChatMessage", (message, options, userId) => {
  if ( userId === game.userId ) requestSaveInjury(message);
});
Hooks.on("renderChatMessageHTML", (message, html) => activatePrompt(message, html));
