import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const root = new URL("../", import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL("module.json", root), "utf8"));

test("the version is three numbers", () => {
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
});

test("the download link points at this version's release", () => {
  assert.equal(manifest.download, `${manifest.url}/releases/download/v${manifest.version}/${manifest.id}.zip`);
});

test("the manifest link points at the latest release", () => {
  assert.equal(manifest.manifest, `${manifest.url}/releases/latest/download/module.json`);
});

test("every listed file exists", () => {
  const files = [...manifest.esmodules, ...manifest.styles, ...manifest.languages.map(language => language.path)];
  for ( const file of files ) assert.ok(fs.existsSync(new URL(file, root)), file);
});

const scripts = fs.readdirSync(new URL("scripts/", root), { recursive: true })
  .map(name => name.replaceAll("\\", "/"))
  .filter(name => name.endsWith(".mjs"));

function collectImports(file, loaded) {
  if ( loaded.has(file.href) ) return;
  loaded.add(file.href);
  const source = fs.readFileSync(file, "utf8");
  for ( const [, path] of source.matchAll(/^import\s+(?:[^"']+\s+from\s+)?["'](\.[^"']+)["']/gm) ) {
    collectImports(new URL(path, file), loaded);
  }
}

test("every script is loaded from a listed entry file", () => {
  const loaded = new Set();
  for ( const entry of manifest.esmodules ) collectImports(new URL(entry, root), loaded);
  assert.ok(scripts.length > 1);
  for ( const name of scripts ) assert.ok(loaded.has(new URL(`scripts/${name}`, root).href), name);
});

test("every text key used in the scripts is in each language file", () => {
  const keys = new Map();
  for ( const name of scripts ) {
    const source = fs.readFileSync(new URL(`scripts/${name}`, root), "utf8");
    for ( const [, key, open] of source.matchAll(/\b(TECHNIQUEPOINTS(?:\.\w+)+)(\.\$\{)?/g) ) {
      keys.set(key, open ? "object" : "string");
    }
  }
  assert.ok(keys.size >= 3);
  for ( const language of manifest.languages ) {
    const texts = JSON.parse(fs.readFileSync(new URL(language.path, root), "utf8"));
    for ( const [key, type] of keys ) {
      const text = key.split(".").reduce((value, part) => value?.[part], texts);
      assert.equal(typeof text, type, `${language.lang}: ${key}`);
    }
  }
});
