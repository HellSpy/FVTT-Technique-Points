import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = new URL("../", import.meta.url);
const SOURCE = new URL("packs/_source/techniques/", root);
const FOUNDRY = process.env.FOUNDRY_PUBLIC ?? "C:/Program Files/Foundry Virtual Tabletop/resources/app/public";
const moduleId = JSON.parse(fs.readFileSync(new URL("module.json", root), "utf8")).id;
const OWN = `modules/${moduleId}/icons/techniques/`;

const files = fs.readdirSync(SOURCE, { recursive: true })
  .map(name => name.replaceAll("\\", "/"))
  .filter(name => name.endsWith(".json"))
  .map(name => ({ name, doc: JSON.parse(fs.readFileSync(new URL(name, SOURCE), "utf8")) }));
const folders = files.filter(file => file.doc._key.startsWith("!folders!"));
const items = files.filter(file => file.doc._key.startsWith("!items!"));
const pool = items.find(file => file.doc.system.identifier === "technique-points");
const techniques = items.filter(file => file !== pool);

const docs = fs.readFileSync(new URL("docs/technique-prefixes.md", root), "utf8");
const schools = Object.fromEntries([...docs.matchAll(/^\| ([^|]+?) \| `([a-z0-9]+)` \|/gm)].map(([, name, prefix]) => [prefix, name]));
const listed = Object.fromEntries([...docs.matchAll(/^\| [^|]+ \| [^|]+ \| `([a-z0-9-]+)` \| (\d+) Tp \|/gm)]
  .map(([, identifier, cost]) => [identifier, cost]));

const cost = doc => doc.system.description.value.match(/Cost: (\d+) Tp/)?.[1];
const effectsOf = doc => doc.effects ?? [];
const ridersOf = doc => Object.values(doc.system.activities ?? {}).flatMap(activity => activity.effects)
  .flatMap(effect => effect.riders?.effect ?? []);
const images = items.flatMap(({ doc }) => [doc.img, ...effectsOf(doc).map(effect => effect.img),
  ...Object.values(doc.system.activities ?? {}).map(activity => activity.img)]).filter(Boolean);

test("every file is a folder or an item, keyed by its own id", () => {
  assert.equal(folders.length + items.length, files.length);
  const ids = files.map(file => file.doc._id);
  assert.equal(new Set(ids).size, ids.length);
  for ( const { name, doc } of files ) {
    assert.match(doc._id, /^[A-Za-z0-9]{16}$/, name);
    const collection = doc._key.startsWith("!folders!") ? "folders" : "items";
    assert.equal(doc._key, `!${collection}!${doc._id}`, name);
  }
});

test("the pool sits at the top with one point per level, refilled on a short rest", () => {
  assert.ok(pool);
  assert.equal(pool.name, "technique-points.json");
  assert.equal(pool.doc.folder, null);
  assert.equal(pool.doc.system.uses.max, "@details.level");
  assert.deepEqual(pool.doc.system.uses.recovery, [{ period: "sr", type: "recoverAll" }]);
});

test("each school has one folder, named as in the docs", () => {
  assert.deepEqual(folders.map(({ doc }) => doc.name).sort(), Object.values(schools).sort());
  for ( const { name, doc } of folders ) {
    assert.equal(doc.type, "Item", name);
    assert.equal(doc.folder, null, name);
    assert.equal(path.posix.basename(name), "_folder.json", name);
  }
});

test("each technique is in its school's folder, in a file named after its identifier", () => {
  assert.ok(techniques.length > 0);
  for ( const { name, doc } of techniques ) {
    const identifier = doc.system.identifier;
    const school = schools[identifier.split("-")[0]];
    assert.ok(school, identifier);
    const folder = folders.find(file => file.doc.name === school);
    assert.equal(doc.folder, folder.doc._id, identifier);
    assert.equal(name, `${path.posix.dirname(folder.name)}/${identifier}.json`);
  }
});

test("each technique spends the cost in its description and the docs from the pool", () => {
  for ( const { doc } of techniques ) {
    const identifier = doc.system.identifier;
    const activities = Object.values(doc.system.activities ?? {});
    assert.equal(activities.length, 1, identifier);
    assert.ok(cost(doc), identifier);
    assert.equal(listed[identifier], cost(doc), identifier);
    assert.deepEqual(activities[0].consumption.targets.map(({ type, target, value }) => ({ type, target, value })),
      [{ type: "itemUses", target: "technique-points", value: cost(doc) }], identifier);
  }
});

test("each technique's effects are stored with it and applied by its activity", () => {
  for ( const { doc } of techniques ) {
    const identifier = doc.system.identifier;
    const [activity] = Object.values(doc.system.activities);
    assert.deepEqual([...activity.effects.map(effect => effect._id), ...ridersOf(doc)], effectsOf(doc).map(effect => effect._id), identifier);
    assert.deepEqual(doc.flags?.dnd5e?.riders?.effect ?? [], ridersOf(doc), identifier);
    for ( const effect of effectsOf(doc) ) {
      assert.equal(effect._key, `!items.effects!${doc._id}.${effect._id}`, identifier);
      assert.equal(effect.transfer, ridersOf(doc).includes(effect._id), identifier);
      assert.equal(effect.img, doc.img, identifier);
      assert.equal(effect.system.origin.item, `Compendium.${moduleId}.techniques.Item.${doc._id}`, identifier);
      for ( const change of effect.system.changes ) assert.equal(change.replacement, "", `${identifier} ${change.key}`);
    }
  }
});

test("a technique with an effect targets self, so its player can apply the effect", () => {
  for ( const { doc } of techniques ) {
    const [activity] = Object.values(doc.system.activities);
    const applied = effectsOf(doc).length && !["enchant", "save"].includes(activity.type);
    const expected = applied ? "self" : activity.target.affects.type;
    assert.equal(activity.target.affects.type, expected, doc.system.identifier);
    if ( applied ) assert.equal(activity.range.units, "self", doc.system.identifier);
  }
  assert.ok(techniques.some(({ doc }) => effectsOf(doc).length));
});

test("a save technique's effect lands on the creatures it targets, and only on a failed save", () => {
  const savers = techniques.filter(({ doc }) => effectsOf(doc).length && (Object.values(doc.system.activities)[0].type === "save"));
  assert.ok(savers.length > 0);
  for ( const { doc } of savers ) {
    const [activity] = Object.values(doc.system.activities);
    assert.equal(activity.target.affects.type, "creature", doc.name);
    for ( const profile of activity.effects ) assert.equal(profile.onSave, false, doc.name);
  }
});

test("nothing is left from the world the techniques came from", () => {
  for ( const { name, doc } of items ) {
    assert.deepEqual(doc.ownership, { default: 0 }, name);
    for ( const stats of [doc._stats, ...effectsOf(doc).map(effect => effect._stats)] ) {
      assert.deepEqual(Object.keys(stats).sort(), ["coreVersion", "systemId", "systemVersion"], name);
    }
    const { value, chat } = doc.system.description;
    assert.doesNotMatch(`${value}${chat}`, /style=|<span/, name);
  }
});

test("every image comes from foundry's library or this module", () => {
  for ( const img of images ) assert.match(img, /^(icons\/[a-z0-9/-]+\.(webp|svg)|modules\/[a-z-]+\/icons\/techniques\/[a-z_]+\.(png|webp))$/);
  for ( const img of images.filter(img => img.startsWith("modules/")) ) assert.ok(img.startsWith(OWN), img);
});

test("every foundry image is in the foundry install", { skip: !fs.existsSync(path.join(FOUNDRY, "icons")) }, () => {
  for ( const img of images.filter(img => img.startsWith("icons/")) ) assert.ok(fs.existsSync(path.join(FOUNDRY, img)), img);
});

test("the techniques icons folder holds exactly the module images in use", () => {
  const used = [...new Set(images.filter(img => img.startsWith(OWN)).map(img => img.slice(OWN.length)))].sort();
  assert.deepEqual(fs.readdirSync(new URL("icons/techniques/", root)).sort(), used);
  for ( const file of used ) {
    const bytes = fs.readFileSync(new URL(`icons/techniques/${file}`, root));
    if ( file.endsWith(".png") ) assert.equal(bytes.subarray(1, 4).toString("latin1"), "PNG", file);
    else assert.equal(bytes.subarray(8, 12).toString("latin1"), "WEBP", file);
  }
});

test("the readme lists every technique under its folder", () => {
  const readme = fs.readFileSync(new URL("README.md", root), "utf8");
  const section = readme.split("\n## Techniques compendium\n")[1].split("\n## ")[0];
  const rows = Object.fromEntries([...section.matchAll(/^\| ([^|]+?) \| ([^|]+?) \|$/gm)]
    .filter(([, folder]) => folder !== "Folder")
    .map(([, folder, names]) => [folder, names.split(", ").sort()]));
  const expected = {};
  for ( const { doc } of techniques ) {
    const folder = folders.find(file => file.doc._id === doc.folder).doc.name;
    (expected[folder] ??= []).push(doc.name);
  }
  for ( const names of Object.values(expected) ) names.sort();
  assert.deepEqual(rows, expected);
});

test("every effect change is listed in the docs, and every listed change is in use", () => {
  const section = docs.split("\n## Effect changes in use\n")[1].split("\n## ")[0];
  const documented = [...section.matchAll(/^\| ([^|`]+?) \| `([^`]+)` \| (\w+) \| `([^`]+)` \|$/gm)]
    .map(([, technique, key, type, value]) => `${technique} | ${key} | ${type.toLowerCase()} | ${value}`).sort();
  const used = techniques.flatMap(({ doc }) => effectsOf(doc).flatMap(effect => effect.system.changes
    .map(change => `${doc.name} | ${change.key} | ${change.type} | ${change.value}`))).sort();
  assert.ok(documented.length > 0);
  assert.deepEqual(used, documented);
});

test("every effect with an expiry event is listed in the docs with that event", () => {
  const lang = JSON.parse(fs.readFileSync(new URL("lang/en.json", root), "utf8"));
  const core = { turnStart: "Turn Start", turnEnd: "Turn End", roundStart: "Round Start", roundEnd: "Round End" };
  const label = expiry => lang.TECHNIQUEPOINTS.Expiry[expiry[0].toUpperCase() + expiry.slice(1)] ?? core[expiry] ?? expiry;
  const section = docs.split("\n## Effect durations in use\n")[1].split("\n## ")[0];
  const documented = [...section.matchAll(/^\| ([^|]+?) \| ([^|]+?) \| [^|]+ \|$/gm)]
    .filter(([, technique]) => technique !== "Technique")
    .map(([, technique, event]) => `${technique} | ${event}`).sort();
  const used = techniques.flatMap(({ doc }) => effectsOf(doc).filter(effect => effect.duration.expiry)
    .map(effect => `${doc.name} | ${label(effect.duration.expiry)}`)).sort();
  assert.ok(documented.length > 0);
  assert.deepEqual(used, documented);
});

const ABILITIES = { str: "Strength", dex: "Dexterity", con: "Constitution", int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const section = heading => docs.split(`\n## ${heading}\n`)[1].split("\n## ")[0];
const rows = heading => section(heading).split("\n").filter(line => /^\| /.test(line))
  .map(line => line.trim().replace(/^\||\|$/g, "").split("|").map(cell => cell.trim()))
  .filter(([first]) => !/^-+$/.test(first));
const forms = Object.fromEntries(rows("Forms").filter(([form, , formula]) => formula?.startsWith("`"))
  .map(([form, , formula]) => [form, formula.replaceAll("`", "")]));
const formOf = Object.fromEntries(rows("Forms").filter(([, form]) => form in forms));
const schoolOf = doc => schools[doc.system.identifier.split("-")[0]];
const saves = techniques.flatMap(({ doc }) => Object.values(doc.system.activities)
  .filter(activity => activity.type === "save").map(activity => ({ doc, save: activity.save })));

test("every form has a DC formula, and every school in the compendium has a form", () => {
  assert.deepEqual(Object.keys(forms).sort(), ["Arcane Forms", "Martial Forms", "Sacred Arts"]);
  for ( const [form, formula] of Object.entries(forms) ) {
    assert.match(formula, /^8 \+ @prof \+ max\(@abilities\.(str|dex|con|int|wis|cha)\.mod(, @abilities\.(str|dex|con|int|wis|cha)\.mod)+\)$/, form);
  }
  for ( const school of Object.values(schools) ) assert.ok(formOf[school], school);
});

test("every technique DC comes from the form of its school", () => {
  assert.ok(saves.length > 0);
  for ( const { doc, save } of saves ) {
    assert.deepEqual(save.dc, { calculation: "", formula: forms[formOf[schoolOf(doc)]] }, doc.name);
  }
});

test("every saving throw a technique forces is listed in the docs with its form", () => {
  const documented = rows("Saving throws in use").filter(([technique]) => technique !== "Technique")
    .map(row => row.join(" | ")).sort();
  const used = saves.map(({ doc, save }) => {
    assert.ok(save.ability.length > 0, doc.name);
    assert.ok(save.ability.every(ability => ability in ABILITIES), doc.name);
    return `${doc.name} | ${save.ability.map(ability => ABILITIES[ability]).join(" or ")} | ${formOf[schoolOf(doc)]}`;
  }).sort();
  assert.deepEqual(used, documented);
});

test("every effect that ends when incapacitated is listed in the docs", () => {
  const documented = rows("Effects that end when incapacitated").map(([technique]) => technique)
    .filter(technique => technique !== "Technique").sort();
  const flagged = techniques.filter(({ doc }) => effectsOf(doc)
    .some(effect => effect.flags?.["technique-points"]?.endsWhenIncapacitated === true)).map(({ doc }) => doc.name).sort();
  assert.ok(documented.length > 0);
  assert.deepEqual(flagged, documented);
});

test("every effect that ends after its next roll changes the roll that ends it", () => {
  const rollKey = /^system\.rolls\.(attack|damage)\./;
  const nextRoll = techniques.flatMap(({ doc }) => effectsOf(doc).filter(effect => effect.duration.expiry === "nextRoll")
    .map(effect => ({ doc, effect })));
  assert.ok(nextRoll.length > 0);
  for ( const { doc, effect } of nextRoll ) {
    assert.ok(effect.system.changes.some(change => rollKey.test(change.key)), doc.name);
  }
});

test("every technique marked as causing injuries is named in the docs", () => {
  const named = [...section("Causing injuries").matchAll(/([A-Z][\w ]+?) ticks \*\*Causes Injury\*\*/g)].map(([, name]) => name).sort();
  const marked = techniques.filter(({ doc }) => doc.system.properties?.includes("causesInjury")).map(({ doc }) => doc.name).sort();
  assert.ok(marked.length > 0);
  assert.deepEqual(marked, named);
});

test("an enchant technique holds enchantments and their timers, and only takes melee weapons", () => {
  const enchanters = techniques.filter(({ doc }) => Object.values(doc.system.activities)[0].type === "enchant");
  assert.ok(enchanters.length > 0);
  for ( const { doc } of enchanters ) {
    const [activity] = Object.values(doc.system.activities);
    assert.ok(activity.effects.length > 0, doc.name);
    for ( const effect of effectsOf(doc) ) {
      assert.equal(effect.type, ridersOf(doc).includes(effect._id) ? "base" : "enchantment", doc.name);
    }
    assert.equal(activity.restrictions.type, "weapon", doc.name);
    assert.deepEqual([...activity.restrictions.categories].sort(), ["martialM", "simpleM"], doc.name);
    assert.equal(activity.target.affects.type, "", doc.name);
  }
  for ( const { doc } of techniques.filter(file => !enchanters.includes(file)) ) {
    for ( const effect of effectsOf(doc) ) assert.equal(effect.type, "base", doc.name);
  }
});

test("every enchantment that picks finesse or light is listed in the docs and adds finesse", () => {
  const documented = rows("Enchantments that pick Finesse or Light").map(([technique]) => technique)
    .filter(technique => technique !== "Technique").sort();
  const flagged = techniques.filter(({ doc }) => effectsOf(doc).some(effect => effect.flags?.["technique-points"]?.finesseOrLight === true));
  for ( const { doc } of flagged ) {
    for ( const effect of effectsOf(doc).filter(effect => effect.flags?.["technique-points"]?.finesseOrLight === true) ) {
      assert.deepEqual(effect.system.changes.map(({ key, type, value }) => [key, type, value]), [["system.properties", "add", "fin"]], doc.name);
    }
  }
  assert.ok(documented.length > 0);
  assert.deepEqual(flagged.map(({ doc }) => doc.name).sort(), documented);
});

test("every technique effect changes something or sets a status, so Foundry shows its name over the token", () => {
  for ( const { doc } of techniques ) {
    for ( const effect of effectsOf(doc) ) {
      assert.ok(effect.system.changes.length + (effect.statuses?.length ?? 0) > 0, `${doc.name} ${effect._id}`);
    }
  }
});

test("every status a technique effect sets is listed in the docs", () => {
  const STATUSES = { blinded: "Blinded", coverHalf: "Half Cover" };
  const documented = rows("Statuses in use").filter(([technique]) => technique !== "Technique").map(row => row.join(" | ")).sort();
  const used = techniques.flatMap(({ doc }) => effectsOf(doc).flatMap(effect => (effect.statuses ?? [])
    .map(status => `${doc.name} | ${STATUSES[status] ?? status} | \`${status}\``))).sort();
  assert.ok(documented.length > 0);
  assert.deepEqual(used, documented);
});

test("every prerequisite is set as a level, shown in the description, and listed in the docs", () => {
  const ordinal = level => `${level}${{ 1: "st", 2: "nd", 3: "rd" }[level] ?? "th"}`;
  const documented = rows("Prerequisites").filter(([technique]) => technique !== "Technique").map(row => row.join(" | ")).sort();
  const required = techniques.filter(({ doc }) => doc.system.requirements || doc.system.prerequisites.level);
  for ( const { doc } of required ) {
    const { level } = doc.system.prerequisites;
    assert.ok(Number.isInteger(level), doc.name);
    assert.ok(doc.system.requirements.startsWith(`${ordinal(level)} Level`), doc.name);
    assert.ok(doc.system.description.value.startsWith(`<p>Prerequisite: ${doc.system.requirements}</p><p>Cost: `), doc.name);
  }
  for ( const { doc } of techniques.filter(file => !required.includes(file)) ) {
    assert.doesNotMatch(doc.system.description.value, /Prerequisite/, doc.name);
  }
  assert.ok(documented.length > 0);
  assert.deepEqual(required.map(({ doc }) => `${doc.name} | ${doc.system.requirements}`).sort(), documented);
});

test("every enchantment has a timer that rides on it and lasts as long, listed in the docs", () => {
  const documented = rows("Enchantment timers").map(([technique]) => technique).filter(technique => technique !== "Technique").sort();
  const enchanters = techniques.filter(({ doc }) => effectsOf(doc).some(effect => effect.type === "enchantment"));
  for ( const { doc } of enchanters ) {
    for ( const profile of Object.values(doc.system.activities)[0].effects ) {
      const enchantment = effectsOf(doc).find(effect => effect._id === profile._id);
      const timers = profile.riders.effect.map(id => effectsOf(doc).find(effect => effect._id === id));
      assert.equal(timers.length, 1, doc.name);
      assert.equal(timers[0].flags?.["technique-points"]?.enchantmentTimer, true, doc.name);
      assert.equal(timers[0].name, enchantment.name, doc.name);
      assert.deepEqual(timers[0].duration, enchantment.duration, doc.name);
    }
  }
  const timed = techniques.filter(({ doc }) => effectsOf(doc).some(effect => effect.flags?.["technique-points"]?.enchantmentTimer === true));
  assert.ok(documented.length > 0);
  assert.deepEqual(timed.map(({ doc }) => doc.name).sort(), documented);
  assert.deepEqual(enchanters.map(({ doc }) => doc.name).sort(), documented);
});

test("every effect applied as a dnd5e condition sets one condition and is listed in the docs", () => {
  const CONDITIONS = ["blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible", "paralyzed",
    "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious"];
  const documented = rows("Effects applied as dnd5e conditions").filter(([technique]) => technique !== "Technique")
    .map(row => row.join(" | ")).sort();
  const used = techniques.flatMap(({ doc }) => effectsOf(doc).filter(effect => effect.flags?.["technique-points"]?.asCondition === true)
    .map(effect => {
      assert.equal(effect.statuses.length, 1, doc.name);
      assert.ok(CONDITIONS.includes(effect.statuses[0]), doc.name);
      return `${doc.name} | ${effect.name} | \`${effect.statuses[0]}\``;
    })).sort();
  assert.ok(documented.length > 0);
  assert.deepEqual(used, documented);
});
