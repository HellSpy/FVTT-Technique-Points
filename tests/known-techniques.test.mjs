import { test } from "node:test";
import assert from "node:assert/strict";
import { countByPrefix } from "../scripts/known-techniques.mjs";

const items = (...identifiers) => identifiers.map(identifier => ({ identifier }));

test("counts items by the part of the identifier before the first hyphen", () => {
  const counts = countByPrefix(items("sg-momentum", "sg-burst", "sg-refined-strike", "fg-palm", "technique-points"));
  assert.deepEqual(counts, { sg: 3, fg: 1, technique: 1 });
});

test("ignores identifiers without a prefix", () => {
  assert.deepEqual(countByPrefix(items("momentum", "-burst", "", undefined, null)), {});
  assert.deepEqual(countByPrefix([{}]), {});
  assert.deepEqual(countByPrefix([]), {});
  assert.deepEqual(countByPrefix(undefined), {});
});

test("works on any iterable of items", () => {
  assert.deepEqual(countByPrefix(new Set(items("sg-momentum", "sg-burst"))), { sg: 2 });
});
