// The SNAPSHOT-NATIVE CONTRACT PROBE CHILD.
//
// GC-B6O: the frozen V2.1 contract is a RUNTIME-LOADED data dependency of
// the acceptance validator. The closure declares it and the sealed snapshot
// carries its bytes, but only a REAL child process can prove that the
// validator, running INSIDE the snapshot, resolves and loads THOSE bytes.
//
// The child is deliberately small and deliberately quiet:
//
//   * it imports the validator that sits BESIDE it, so the executed module
//     is the snapshot's own copy;
//   * it resolves the frozen schema through the real production owner
//     (`frozenV21Schema`), which performs the real load and the real
//     keyword-support check;
//   * it proves the PATH PARITY: the module and the schema must resolve
//     under the snapshot root, never under the worktree and never under an
//     ambient working directory;
//   * it prints ONE JSON line of SAFE facts: a key, a repository-relative
//     path, a digest, a byte count and booleans.
//
// It never prints an absolute path, the schema bytes, the exception text, a
// Provider identity or a private root: the failure reason is a closed enum.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  V21_SCHEMA_KEY,
  V21_SCHEMA_PATH,
  V21_SCHEMA_RELATIVE,
  frozenV21Schema,
} from "./v21_artifact.mjs";

/** The closed enum of the probe reasons. */
export const PROBE_REASON = Object.freeze({
  OK: "ok",
  MODULE_NOT_SNAPSHOT: "module_not_snapshot",
  SCHEMA_NOT_SNAPSHOT: "schema_not_snapshot",
  SCHEMA_MISSING: "schema_missing",
  SCHEMA_PARSE_FAILED: "schema_parse_failed",
  SCHEMA_KEYWORD_UNSUPPORTED: "schema_keyword_unsupported",
  SCHEMA_LOAD_FAILED: "schema_load_failed",
});

const here = path.dirname(fileURLToPath(import.meta.url));
const snapshotRoot = path.resolve(process.argv[2] ?? "");

/** The SAFE report of the child. */
function report(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

if (!snapshotRoot) {
  report({ ok: false, reason: PROBE_REASON.MODULE_NOT_SNAPSHOT });
  process.exit(1);
}

const validatorPath = path.join(here, "v21_artifact.mjs");
if (validatorPath !== path.join(snapshotRoot, "scripts/stage_b_b5_3/lib/v21_artifact.mjs")) {
  // The executed validator is not the snapshot's copy.
  report({ ok: false, reason: PROBE_REASON.MODULE_NOT_SNAPSHOT });
  process.exit(1);
}

const resolvedSchemaPath = path.resolve(V21_SCHEMA_PATH);
if (resolvedSchemaPath !== path.join(snapshotRoot, V21_SCHEMA_RELATIVE)) {
  // The schema does not resolve under the snapshot execution root.
  report({ ok: false, reason: PROBE_REASON.SCHEMA_NOT_SNAPSHOT });
  process.exit(1);
}

if (!fs.existsSync(resolvedSchemaPath)) {
  report({ ok: false, reason: PROBE_REASON.SCHEMA_MISSING });
  process.exit(1);
}

try {
  // The REAL production load and keyword-support path.
  frozenV21Schema();
} catch (error) {
  const code = typeof error?.code === "string" ? error.code : null;
  const message = typeof error?.message === "string" ? error.message : "";
  const reason = code === "ENOENT"
    ? PROBE_REASON.SCHEMA_MISSING
    : (error instanceof SyntaxError
      ? PROBE_REASON.SCHEMA_PARSE_FAILED
      : (message.startsWith("the schema uses the unsupported keyword")
        ? PROBE_REASON.SCHEMA_KEYWORD_UNSUPPORTED
        : PROBE_REASON.SCHEMA_LOAD_FAILED));
  report({ ok: false, reason });
  process.exit(1);
}

const bytes = fs.readFileSync(resolvedSchemaPath);
report({
  ok: true,
  reason: PROBE_REASON.OK,
  schemaKey: V21_SCHEMA_KEY,
  schemaRelative: V21_SCHEMA_RELATIVE,
  schemaSha256: createHash("sha256").update(bytes).digest("hex"),
  schemaByteCount: bytes.length,
  underSnapshot: true,
  keywordSupport: true,
});
