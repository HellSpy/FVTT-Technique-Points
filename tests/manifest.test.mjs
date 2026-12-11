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
