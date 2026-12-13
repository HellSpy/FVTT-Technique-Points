import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { extractPack } from "@foundryvtt/foundryvtt-cli";
import { buildPacks, packsToBuild } from "../tools/build-packs.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "module.json"), "utf8"));
const { ClassicLevel } = createRequire(createRequire(import.meta.url).resolve("@foundryvtt/foundryvtt-cli"))("classic-level");

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tp-packs-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
}

function readSource(dir) {
  return fs.readdirSync(dir, { recursive: true })
    .filter(name => name.endsWith(".json"))
    .map(name => JSON.parse(fs.readFileSync(path.join(dir, name), "utf8")));
}

async function readBuilt(pack, dir) {
  await extractPack(pack, dir, { clean: true });
  return readSource(dir);
}

const byKey = docs => Object.fromEntries(docs.map(doc => [doc._key, doc]));

function fakeModule(dir, docs) {
  fs.writeFileSync(path.join(dir, "module.json"), JSON.stringify({
    packs: [{ name: "things", label: "Things", path: "packs/things", type: "Item", system: "dnd5e" }]
  }));
  const source = path.join(dir, "packs/_source/things");
  fs.rmSync(source, { recursive: true, force: true });
  fs.mkdirSync(source, { recursive: true });
  for ( const doc of docs ) fs.writeFileSync(path.join(source, `${doc._id}.json`), JSON.stringify(doc));
}

const item = id => ({ _id: id, _key: `!items!${id}`, name: id, type: "feat", system: {}, effects: [] });

test("every compendium in the manifest is built from its own source folder", () => {
  assert.ok(manifest.packs.length > 0);
  for ( const pack of packsToBuild(root) ) {
    assert.equal(pack.path, `packs/${pack.name}`, pack.name);
    assert.notEqual(pack.name, "_source");
    assert.ok(fs.readdirSync(pack.source, { recursive: true }).some(name => name.endsWith(".json")), pack.name);
  }
});

test("every compendium in a folder is in the manifest", () => {
  const names = manifest.packs.map(pack => pack.name);
  const foldered = manifest.packFolders.flatMap(folder => folder.packs);
  assert.deepEqual([...foldered].sort(), [...names].sort());
});

test("the techniques compendium holds dnd5e features", () => {
  const pack = manifest.packs.find(pack => pack.name === "techniques");
  assert.equal(pack.type, "Item");
  assert.equal(pack.system, "dnd5e");
  assert.deepEqual(pack.flags.dnd5e.types, ["feat"]);
  for ( const doc of readSource(path.join(root, "packs/_source/techniques")) ) {
    if ( doc._key.startsWith("!items!") ) assert.equal(doc.type, "feat", doc.name);
  }
});

test("a build holds exactly what the source files hold", async t => {
  const out = scratch(t);
  const built = await buildPacks({ out });
  assert.equal(built.length, manifest.packs.length);
  for ( const pack of packsToBuild(root) ) {
    const docs = await readBuilt(path.join(out, pack.path), path.join(out, "extracted", pack.name));
    assert.deepEqual(byKey(docs), byKey(readSource(pack.source)), pack.name);
  }
});

test("rebuilding drops what was removed from the source files", async t => {
  const dir = scratch(t);
  fakeModule(dir, [item("aaaaaaaaaaaaaaaa"), item("bbbbbbbbbbbbbbbb")]);
  await buildPacks({ root: dir });
  fakeModule(dir, [item("aaaaaaaaaaaaaaaa")]);
  await buildPacks({ root: dir });
  const docs = await readBuilt(path.join(dir, "packs/things"), path.join(dir, "extracted"));
  assert.deepEqual(docs.map(doc => doc._id), ["aaaaaaaaaaaaaaaa"]);
});

test("a compendium open in foundry stops the build with a clear message", async t => {
  const dir = scratch(t);
  fakeModule(dir, [item("aaaaaaaaaaaaaaaa")]);
  const held = new ClassicLevel(path.join(dir, "packs/things"), { valueEncoding: "json" });
  await held.open();
  try {
    await assert.rejects(buildPacks({ root: dir }),
      { message: "packs/things is open in Foundry. Return to Foundry's setup screen, then build again." });
  } finally {
    await held.close();
  }
});

test("other build errors are not reported as foundry holding the compendium", async t => {
  const dir = scratch(t);
  fakeModule(dir, []);
  fs.rmSync(path.join(dir, "packs/_source/things"), { recursive: true });
  await assert.rejects(buildPacks({ root: dir }), err => !/open in Foundry/.test(err.message));
});

test("built compendiums stay out of git and their source files do not", t => {
  const ignored = file => spawnSync("git", ["check-ignore", "-q", file], { cwd: root }).status;
  if ( ![0, 1].includes(ignored("module.json")) ) return t.skip("not a git checkout");
  for ( const pack of manifest.packs ) {
    assert.equal(ignored(`${pack.path}/CURRENT`), 0, pack.path);
    assert.equal(ignored(`packs/_source/${pack.name}/anything.json`), 1, pack.name);
  }
});
