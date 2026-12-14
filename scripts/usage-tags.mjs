const MODULE_ID = "technique-points";

export function targetsOnlySelf({ range, target } = {}) {
  return (range?.units === "self") && (target?.affects?.type === "self") && !target?.template?.type;
}

export function dropRepeatedSelf(properties, usage) {
  if ( !Array.isArray(properties) || !targetsOnlySelf(usage ?? {}) ) return properties;
  return properties.filter(property => property?.type !== "target");
}

export function wrapUsageProperties(field) {
  const original = field?.getUsageProperties;
  if ( typeof original !== "function" ) return false;
  field.getUsageProperties = function(usage, ...args) {
    return dropRepeatedSelf(original.call(this, usage, ...args), usage);
  };
  return true;
}

Hooks.once("init", () => {
  if ( wrapUsageProperties(globalThis.dnd5e?.dataModels?.shared?.PropertyField) ) return;
  console.warn(`${MODULE_ID} | Could not find dnd5e's usage tags, so a Self target may show twice`);
});
