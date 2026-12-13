import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { EXECUTION_CLOSURE_FILES } from "../lib/execution_closure.mjs";

for (const profile of ["gc-c3-concept-graph", "gc-c3-concept-graph-prompt-v2", "gc-c3-concept-graph-guided-v3", "gc-c3-concept-graph-scoped-v4"]) {
test(`sealed C3 DATA declarations cover the complete ${profile} package exactly`, () => {
  const repo = fileURLToPath(new URL("../../../", import.meta.url));
  const relative = `docs/active/project/contracts/${profile}/`;
  const declarations = EXECUTION_CLOSURE_FILES.filter((row) => row.relative.startsWith(relative));
  const names = declarations.map((row) => row.relative.slice(relative.length)).sort();
  assert.deepEqual(names, fs.readdirSync(path.join(repo, relative)).sort());
  assert.equal(new Set(declarations.map((row) => row.key)).size, names.length);
  assert.ok(declarations.every((row) => row.kind === "contract"));
  assert.ok(names.includes("freeze.json"));
  assert.ok(names.includes("PAYLOAD_MANIFEST.sha256"));
});
}
