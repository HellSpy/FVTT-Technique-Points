import fs from "node:fs";

const texts = JSON.parse(fs.readFileSync(new URL("../../lang/en.json", import.meta.url), "utf8"));

function localize(key) {
  const text = key.split(".").reduce((value, part) => value?.[part], texts);
  if ( typeof text !== "string" ) throw new Error(`missing text: ${key}`);
  return text;
}

export const i18n = {
  localize,
  format: (key, data = {}) => localize(key).replace(/\{(\w+)\}/g, (match, name) => data[name] ?? match)
};

export function makeEffect({ id = "e1", name = "Broken Leg", img, disabled = false, injury } = {}) {
  const effect = {
    id,
    name,
    img,
    disabled,
    flags: injury === null ? {} : { "technique-points": { injury: { severity: "moderate", part: "leftLeg", ...injury } } },
    sheetRenders: [],
    sheet: { render: options => effect.sheetRenders.push(options) },
    deleteDialogs: [],
    deleteDialog: options => {
      effect.deleteDialogs.push(options);
      return Promise.resolve(effect);
    }
  };
  return effect;
}

export function makeActor(effects = [], name = "Hero") {
  const actor = {
    name,
    effects,
    created: [],
    createEmbeddedDocuments(type, data) {
      actor.created.push([type, data]);
      return Promise.resolve(data);
    }
  };
  return actor;
}
