// GC-B6O — the RUNTIME-LOADED CONTRACT CLOSURE corrective matrix.
//
// The frozen V2.1 grounded-comprehension contract is a RUNTIME-LOADED data
// dependency of the acceptance validator: the import graph cannot discover
// it, so the closure has to DECLARE it, the snapshot has to carry its exact
// bytes and a real child has to PROVE that the validator loads THOSE bytes
// from the snapshot execution root.
//
// Every case drives the REAL production owner and mutates a REAL input:
//
//   * the closure declaration owner, the manifest owner, the materializer,
//     the source verifier and the snapshot verifier;
//   * the snapshot-native probe owner and its REAL child process;
//   * the official candidate flow and the REAL candidate preparation.
//
// The repository mirror used by the fine-grained cases is an OWNED
// temporary copy of the declared roots and the declared contract files, with
// SYNTHETIC dependency trees: the tool identity is not what these cases are
// about, and the synthetic trees keep the matrix fast. The contract bytes
// are the REAL repository bytes.
//
// No Chrome, no Runtime media task, no Cookie, no Provider, no download, no
// real BVID, no blind review, no sentinel and no authorization is created or
// consumed.

import test, { before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  EXECUTION_CLOSURE_FAILURE,
  EXECUTION_CLOSURE_FILES,
  EXECUTION_CLOSURE_ROOTS,
  EXECUTION_CLOSURE_TOOL_BINDINGS,
  buildExecutionClosureManifest,
  contractInputIdentities,
  executionClosureDeclarationDefects,
  executionClosureManifestDefects,
  materializeExecutionSnapshot,
  resolveToolIdentities,
  verifyExecutionClosure,
  verifyExecutionSnapshot,
} from "../lib/execution_closure.mjs";
import {
  V21_SCHEMA_KEY,
  V21_SCHEMA_PATH,
  V21_SCHEMA_RELATIVE,
} from "../lib/v21_artifact.mjs";
import {
  CONTRACT_PROBE_CHILD_RELATIVE,
  CONTRACT_PROBE_FAILURE,
  CONTRACT_PROBE_FACT_KEYS,
  probeChildEnvironment,
  probeSnapshotContract,
} from "../lib/contract_probe.mjs";
import {
  buildCandidateLock,
  prepareCandidate,
} from "../lib/candidate_prepare.mjs";
import { runOfficialCandidateFlow } from "../lib/candidate_flow.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { mergeMachineReceipt } from "../lib/audit_finalizer.mjs";
import { evaluateAggregate } from "../lib/aggregate.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { createOwnedPrerequisiteState } from "./_fixtures/sealed_v2_handoff.mjs";
import {
  FIXTURE_CONTRACT_INPUTS,
  buildPackage,
  syntheticRows,
  validatePackage,
} from "./_fixtures/b6hr_public_evidence.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** The harness files the probe needs inside the mirror. */
const MIRROR_HARNESS_FILES = Object.freeze([
  "scripts/stage_b_b5_3/lib/v21_artifact.mjs",
  "scripts/stage_b_b5_3/lib/execution_closure.mjs",
  "scripts/stage_b_b5_3/lib/contract_probe.mjs",
  CONTRACT_PROBE_CHILD_RELATIVE,
]);

function copyFileInto(root, relative) {
  const source = path.join(repoRoot, relative);
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  return target;
}

/**
 * Build the OWNED repository mirror.
 *
 * The declared roots exist (they may be empty), the declared contract files
 * carry their REAL bytes and the dependency trees are synthetic, so the tool
 * identity is stable and the matrix stays fast.
 */
function buildMirror() {
  const root = makeTempRoot("navia-b6o-mirror-");
  for (const declaration of EXECUTION_CLOSURE_ROOTS) {
    fs.mkdirSync(path.join(root, declaration.relative), { recursive: true });
  }
  for (const declaration of EXECUTION_CLOSURE_FILES) {
    copyFileInto(root, declaration.relative);
  }
  for (const relative of MIRROR_HARNESS_FILES) {
    copyFileInto(root, relative);
  }
  // The synthetic PLAYWRIGHT tree: the identity only.
  const playwright = path.join(root, "apps/chrome-extension/node_modules/playwright");
  fs.mkdirSync(playwright, { recursive: true });
  fs.writeFileSync(
    path.join(playwright, "package.json"),
    `${JSON.stringify({ name: "playwright", version: "1.60.0" })}\n`,
  );
  const core = path.join(root, "apps/chrome-extension/node_modules/playwright-core");
  fs.mkdirSync(core, { recursive: true });
  fs.writeFileSync(path.join(core, "index.js"), "// synthetic core\n");
  // The synthetic RUNTIME environment: the identity only.
  const python = path.join(root, "services/local-runtime/.venv/bin/python");
  fs.mkdirSync(path.dirname(python), { recursive: true });
  fs.writeFileSync(python, "#!/bin/sh\necho \"Python 3.12.3\"\n", { mode: 0o755 });
  fs.mkdirSync(path.join(root, "services/local-runtime/.venv/lib/python3.12/site-packages"), { recursive: true });
  return root;
}

let mirror = null;
let mirrorManifest = null;

before(() => {
  mirror = buildMirror();
  mirrorManifest = buildExecutionClosureManifest({ repoRoot: mirror, runId: "gc-b6o-offline" });
  const verdict = executionClosureManifestDefects(mirrorManifest);
  assert.equal(verdict.ok, true, `the mirror manifest must be valid: ${verdict.codes.join(",")}`);
});

/** Materialize the mirror manifest into a fresh owned snapshot. */
function materializeMirrorSnapshot() {
  // The snapshot root must NOT exist: a candidate snapshot is never reused.
  const snapshotRoot = path.join(makeTempRoot("navia-b6o-snapshot-"), "snapshot");
  const materialized = materializeExecutionSnapshot({
    manifest: mirrorManifest,
    repoRoot: mirror,
    toolRoot: mirror,
    snapshotRoot,
  });
  assert.equal(materialized.ok, true, `the snapshot must materialize: ${materialized.codes.join(",")}`);
  return snapshotRoot;
}

/**
 * The trusted BOUNDARY of a probe call.
 *
 * The mirror snapshot lives inside its own owned private root, and the
 * private root is never inside the repository.
 */
function boundary(snapshotRoot) {
  return { repositoryRoot: repoRoot, privateRoot: path.dirname(snapshotRoot) };
}

/** A FRESH owned repository mirror: a source case mutates its own root. */
function buildSourceRoot() {
  return buildMirror();
}

/** O5 prepares with the real explicit tool root; only its owned source mirror differs. */
function buildPreparationSourceRoot() {
  const source = buildSourceRoot();
  for (const relative of ["services/local-runtime/.venv", "apps/chrome-extension/node_modules"]) {
    const target = path.join(source, relative);
    fs.rmSync(target, { recursive: true, force: true });
    fs.symlinkSync(path.join(repoRoot, relative), target, "dir");
  }
  assert.deepEqual(resolveToolIdentities({ repoRoot: source }), resolveToolIdentities({ repoRoot }),
    "the O5 manifest must observe the same actual tools consumed at preparation");
  return source;
}

/** A deep copy of the manifest, so a mutation never touches the shared one. */
function manifestCopy() {
  return JSON.parse(JSON.stringify(mirrorManifest));
}

// ---------------------------------------------------------------------------
// O1 — ONE canonical runtime-contract path owner
// ---------------------------------------------------------------------------

test("T26 v2 schema and protocol omissions/drift are refused at source and snapshot owners", () => {
  for (const relative of [
    "docs/active/project/contracts/gc-b6ae/acceptance/review-bundle.v2.schema.json",
    "docs/active/project/contracts/gc-b6ae/product/manifest.schema.json",
    "docs/active/project/contracts/gc-b6ae/acceptance/review-rubric.v2.md",
    "docs/active/project/contracts/gc-b6ae/acceptance/review-prompt.v2.md"
  ]) {
    for (const stage of ["source", "snapshot"]) for (const mutation of ["missing", "drift"]) {
      const source = buildSourceRoot();
      const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6ae-t26" });
      assert.ok(manifest.files.some((entry) => entry.relative === relative), relative);
      const snapshotRoot = path.join(makeTempRoot("navia-b6ae-t26-"), "snapshot");
      assert.equal(materializeExecutionSnapshot({ manifest, repoRoot: source, toolRoot: source, snapshotRoot }).ok, true);
      const verify = () => stage === "source"
        ? verifyExecutionClosure({ manifest, repoRoot: source })
        : verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: source });
      assert.equal(verify().ok, true, `${stage}: ${relative}`);
      const target = path.join(stage === "source" ? source : snapshotRoot, relative);
      if (mutation === "missing") fs.unlinkSync(target);
      else fs.appendFileSync(target, "\nowned drift\n");
      const verdict = verify();
      assert.equal(verdict.ok, false, `${stage}/${mutation}: ${relative}`);
      assert.ok(verdict.codes.includes(mutation === "missing"
        ? EXECUTION_CLOSURE_FAILURE.MISSING_FILE : EXECUTION_CLOSURE_FAILURE.DRIFT), JSON.stringify(verdict));
      assert.ok(verdict[mutation === "missing" ? "missing" : "drifted"].includes(relative));
    }
  }
});

test("T26 bound decoder distribution and runtime-library mutations invalidate both real identity verifiers", () => {
  // Authored installed-layout bytes, not an installed decoder or media capability claim.
  const prefix = "services/local-runtime/.venv/lib/python3.12/site-packages/";
  const members = ["av-16.0.1.dist-info/WHEEL", "av-16.0.1.dist-info/RECORD",
    "av/_core.fixture.so", "av.libs/libavcodec.fixture.so"];
  for (const member of members) for (const mutation of ["missing", "drift"]) {
    const source = buildSourceRoot();
    for (const name of members) {
      const target = path.join(source, prefix, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, `owned decoder identity artifact ${name}\n`);
    }
    const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6ae-t26" });
    const snapshotRoot = path.join(makeTempRoot("navia-b6ae-t26-dependency-"), "snapshot");
    assert.equal(materializeExecutionSnapshot({ manifest, repoRoot: source, toolRoot: source, snapshotRoot }).ok, true);
    const verifiers = [() => verifyExecutionClosure({ manifest, repoRoot: source }),
      () => verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: source })];
    for (const verify of verifiers) assert.equal(verify().ok, true);
    const target = path.join(source, prefix, member);
    if (mutation === "missing") fs.unlinkSync(target);
    else fs.appendFileSync(target, "different owned bytes without a version change\n");
    for (const verify of verifiers) {
      const verdict = verify();
      assert.equal(verdict.ok, false, `${mutation}: ${member}`);
      assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL), JSON.stringify(verdict));
    }
  }
});

test("T26 snapshot tool links require the explicit trusted root even for byte-identical foreign copies", () => {
  const source = buildSourceRoot();
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6ae-t26" });
  const snapshotRoot = path.join(makeTempRoot("navia-b6ae-t26-tool-binding-"), "snapshot");
  assert.equal(materializeExecutionSnapshot({ manifest, repoRoot: source, toolRoot: source, snapshotRoot }).ok, true);
  const verify = (toolRoot = source) => verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot });
  assert.equal(verify().ok, true);
  const omitted = verify(null);
  assert.equal(omitted.ok, false);
  assert.ok(omitted.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL_MISSING));
  assert.equal(verify(".").ok, false, "the verifier must not discover tools from cwd or link targets");
  for (const binding of EXECUTION_CLOSURE_TOOL_BINDINGS) {
    const expected = path.join(source, binding.relative), link = path.join(snapshotRoot, binding.relative);
    const foreignRoot = makeTempRoot("navia-b6ae-t26-foreign-tools-");
    const foreign = path.join(foreignRoot, binding.relative);
    fs.mkdirSync(path.dirname(foreign), { recursive: true });
    fs.cpSync(expected, foreign, { recursive: true });
    fs.unlinkSync(link);
    fs.symlinkSync(foreign, link, "dir");
    const redirected = verify();
    assert.equal(redirected.ok, false);
    assert.ok(redirected.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING));
    assert.equal(verifyExecutionClosure({ manifest, repoRoot: source }).ok, true,
      "only the snapshot link changed; the trusted source identities remain exact");
    fs.unlinkSync(link);
    fs.symlinkSync(expected, link, "dir");
    assert.equal(verify().ok, true);
    const parked = `${expected}.owned-parked`;
    fs.renameSync(expected, parked);
    try {
      const missing = verify();
      assert.equal(missing.ok, false);
      assert.ok(missing.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING));
      assert.ok(missing.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL));
      assert.ok(verifyExecutionClosure({ manifest, repoRoot: source }).codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL));
    } finally {
      fs.renameSync(parked, expected);
    }
    assert.equal(verify().ok, true);
  }
});

test("O1: the validator and the closure use ONE canonical relative path owner", () => {
  const declarations = EXECUTION_CLOSURE_FILES.filter((entry) => entry.relative === V21_SCHEMA_RELATIVE);
  assert.equal(declarations.length, 1, "the frozen schema is declared exactly once");
  assert.equal(declarations[0].key, V21_SCHEMA_KEY);
  assert.equal(declarations[0].kind, "contract");
  // The validator derives its ABSOLUTE path from the relative one.
  assert.equal(V21_SCHEMA_PATH, path.join(path.resolve(repoRoot), V21_SCHEMA_RELATIVE));
  assert.equal(path.basename(V21_SCHEMA_PATH), path.basename(V21_SCHEMA_RELATIVE));
});

test("O1: the contract path literal exists in exactly ONE harness module", () => {
  const harnessRoot = path.join(repoRoot, "scripts/stage_b_b5_3");
  const owners = [];
  const stack = [harnessRoot];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const child = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (["test", "tests", "node_modules"].includes(entry.name)) continue;
        stack.push(child);
        continue;
      }
      if (!entry.isFile() || !/\.(mjs|js)$/.test(entry.name)) continue;
      const text = fs.readFileSync(child, "utf8");
      if (text.includes("v3_media_grounded_comprehension_v2_1.schema.json")) {
        owners.push(path.relative(repoRoot, child).split(path.sep).join("/"));
      }
    }
  }
  assert.deepEqual(owners, ["scripts/stage_b_b5_3/lib/v21_artifact.mjs"]);
});

test("O1: the built manifest carries the frozen schema with its EXACT bytes", () => {
  const real = fs.readFileSync(path.join(repoRoot, V21_SCHEMA_RELATIVE));
  const entry = mirrorManifest.files.find((candidate) => candidate.relative === V21_SCHEMA_RELATIVE);
  assert.ok(entry, "the manifest must carry the frozen schema");
  assert.equal(entry.sha256, sha256(real));
  assert.equal(entry.byteCount, real.length);
  const identities = contractInputIdentities(mirrorManifest);
  const identity = identities.find((candidate) => candidate.key === V21_SCHEMA_KEY);
  assert.deepEqual(identity, { key: V21_SCHEMA_KEY, sha256: sha256(real), byteCount: real.length });
});

// ---------------------------------------------------------------------------
// O2 — EXACT runtime-loaded contract declarations
// ---------------------------------------------------------------------------

test("O2: the pristine declarations are valid", () => {
  const verdict = executionClosureDeclarationDefects(mirrorManifest);
  assert.equal(verdict.ok, true, verdict.codes.join(","));
});

test("O2: scoped-v8 requires explicit selection and all 19 closure files", () => {
  const root = buildMirror();
  const v8 = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v8";
  const isV8 = entry => entry.relative.startsWith(`${v8}/`);
  assert.equal(fs.existsSync(path.join(root, v8)), false);
  const legacy = buildExecutionClosureManifest({ repoRoot: root });
  assert.equal(legacy.contractFiles.some(isV8), false);
  assert.equal(verifyExecutionClosure({ manifest: legacy, repoRoot: root }).ok, true);

  const prerequisites = createOwnedPrerequisiteState({ repoRoot });
  const preparation = prepareCandidate({ repoRoot: root, includeNodeRows: true,
    privateRoot: makeTempRoot("navia-b6o-v8-prepare-"), environment: prerequisites.environment });
  assert.equal(preparation.ok, false);
  assert.equal(preparation.snapshotRoot, null);
  assert.ok(preparation.codes.includes(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED));
  assert.equal(preparation.manifest.unresolved.filter(entry => entry.includes(`${v8}/`)).length, 19);

  const packageNames = fs.readdirSync(path.join(repoRoot, v8)).sort();
  assert.equal(packageNames.length, 19);
  for (const name of packageNames) copyFileInto(root, `${v8}/${name}`);
  assert.equal(verifyExecutionClosure({ manifest: legacy, repoRoot: root }).ok, true);
  const selected = buildExecutionClosureManifest({ repoRoot: root, includeNodeRows: true });
  const additions = selected.contractFiles.filter(isV8);
  assert.deepEqual(additions.map(entry => path.posix.basename(entry.relative)).sort(), packageNames);
  assert.deepEqual(selected.contractFiles.filter(entry => !isV8(entry)), legacy.contractFiles);
  assert.deepEqual(contractInputIdentities(selected), contractInputIdentities(legacy));
  assert.equal(verifyExecutionClosure({ manifest: selected, repoRoot: root }).ok, true);

  for (const entry of additions) {
    const withoutDeclaration = selected.contractFiles.filter(candidate => candidate !== entry);
    assert.equal(executionClosureDeclarationDefects({ ...selected, contractFiles: withoutDeclaration }).ok, false);
    const withoutFile = selected.files.filter(candidate => candidate.relative !== entry.relative);
    assert.ok(executionClosureManifestDefects({ ...selected, files: withoutFile }).codes
      .includes(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED));
  }
  assert.equal(executionClosureManifestDefects({ ...selected, contractFiles: legacy.contractFiles }).ok, false);

  const snapshotRoot = path.join(makeTempRoot("navia-b6o-v8-snapshot-"), "snapshot");
  assert.equal(materializeExecutionSnapshot({ manifest: selected, repoRoot: root, snapshotRoot }).ok, true);
  assert.equal(verifyExecutionSnapshot({ manifest: selected, snapshotRoot, toolRoot: root }).ok, true);
  const removed = `${v8}/freeze.json`;
  fs.unlinkSync(path.join(snapshotRoot, removed));
  assert.deepEqual(verifyExecutionSnapshot({ manifest: selected, snapshotRoot, toolRoot: root }).contract.missing, [removed]);
  fs.unlinkSync(path.join(root, removed));
  assert.deepEqual(verifyExecutionClosure({ manifest: selected, repoRoot: root }).missing, [removed]);
});

test("O2: a missing, an extra, a duplicated, a reordered, a re-keyed, a re-kinded and an outside-root declaration are refused", () => {
  const mutations = {
    missing: (manifest) => { manifest.contractFiles.pop(); },
    extra: (manifest) => {
      manifest.contractFiles.push({ key: "extraContract", relative: "docs/extra.json", kind: "contract" });
    },
    duplicated: (manifest) => {
      manifest.contractFiles.push({ ...manifest.contractFiles[0] });
    },
    reordered: (manifest) => {
      const [first] = manifest.contractFiles;
      manifest.contractFiles = [manifest.contractFiles[1], first, ...manifest.contractFiles.slice(2)];
    },
    rekeyed: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], key: "renamed" };
    },
    rekinded: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], kind: "harness" };
    },
    wrongRelative: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], relative: "docs/other.json" };
    },
    outsideRoot: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], relative: "/etc/passwd" };
    },
    escapingRoot: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], relative: "../outside.json" };
    },
    extraKey: (manifest) => {
      manifest.contractFiles[0] = { ...manifest.contractFiles[0], digest: "0".repeat(64) };
    },
    missingKey: (manifest) => {
      const { kind: _kind, ...without } = manifest.contractFiles[0];
      manifest.contractFiles[0] = without;
    },
    rootMissing: (manifest) => { manifest.roots.pop(); },
    bindingMissing: (manifest) => { manifest.toolBindings.pop(); },
  };
  for (const [label, mutate] of Object.entries(mutations)) {
    const manifest = manifestCopy();
    mutate(manifest);
    const verdict = executionClosureDeclarationDefects(manifest);
    assert.equal(verdict.ok, false, `${label} must be refused`);
    assert.ok(
      verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.DECLARATION)
      || verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.OUTSIDE),
      `${label} must carry a stable closure code: ${verdict.codes.join(",")}`,
    );
  }
});

test("O2: a declared contract that is not represented EXACTLY once in the manifest files is refused", () => {
  const missing = manifestCopy();
  missing.files = missing.files.filter((entry) => entry.relative !== V21_SCHEMA_RELATIVE);
  const missingVerdict = executionClosureManifestDefects(missing);
  assert.equal(missingVerdict.ok, false);
  assert.ok(missingVerdict.codes.includes(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED));

  const duplicated = manifestCopy();
  const schema = duplicated.files.find((entry) => entry.relative === V21_SCHEMA_RELATIVE);
  duplicated.files.push({ ...schema });
  const duplicatedVerdict = executionClosureManifestDefects(duplicated);
  assert.equal(duplicatedVerdict.ok, false);
  assert.ok(duplicatedVerdict.codes.includes(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED));

  const unidentified = manifestCopy();
  const target = unidentified.files.find((entry) => entry.relative === V21_SCHEMA_RELATIVE);
  target.sha256 = null;
  const unidentifiedVerdict = executionClosureManifestDefects(unidentified);
  assert.equal(unidentifiedVerdict.ok, false);
  assert.ok(unidentifiedVerdict.codes.includes(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED));
});

// ---------------------------------------------------------------------------
// O3 — source, snapshot and path-parity verification
// ---------------------------------------------------------------------------

test("O3: a MISSING source schema is detected by the source verification", () => {
  const source = buildSourceRoot();
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6o-offline" });
  // The schema disappears from the SOURCE after the manifest was built.
  fs.rmSync(path.join(source, V21_SCHEMA_RELATIVE));
  const verdict = verifyExecutionClosure({ manifest, repoRoot: source });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.missing.includes(V21_SCHEMA_RELATIVE), `missing=${verdict.missing.join(",")}`);
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.MISSING_FILE));
});

test("O3: a DRIFTED source schema is detected by the source verification", () => {
  const source = buildSourceRoot();
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6o-offline" });
  // The source bytes change AFTER the manifest was built.
  fs.appendFileSync(path.join(source, V21_SCHEMA_RELATIVE), "\n");
  const verdict = verifyExecutionClosure({ manifest, repoRoot: source });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.drifted.includes(V21_SCHEMA_RELATIVE), `drifted=${verdict.drifted.join(",")}`);
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.DRIFT));
});

test("O3: a SYMLINKED source schema is refused by the manifest owner", () => {
  const source = buildSourceRoot();
  const declared = path.join(source, V21_SCHEMA_RELATIVE);
  const real = fs.readFileSync(declared);
  fs.rmSync(declared);
  fs.symlinkSync(path.join(repoRoot, V21_SCHEMA_RELATIVE), declared);
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6o-offline" });
  const verdict = executionClosureManifestDefects(manifest);
  assert.equal(verdict.ok, false, "a symlinked declared contract is refused");
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.SYMLINK));
  // The bytes are still the real ones: the refusal is about the MUTABLE path.
  assert.equal(real.length > 0, true);
});

test("O3: manifest descendants of a pinned tool binding are validated through the single binding link", () => {
  const source = buildSourceRoot();
  const relative = "apps/chrome-extension/node_modules/playwright/package.json";
  const sourceFile = path.join(source, relative);
  const original = fs.readFileSync(sourceFile);
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6o-tool-member" });
  manifest.files.push({ relative, sha256: sha256(original), byteCount: original.length, symlink: false });

  const snapshotRoot = path.join(makeTempRoot("navia-b6o-tool-member-"), "snapshot");
  const materialized = materializeExecutionSnapshot({
    manifest, repoRoot: source, toolRoot: source, snapshotRoot,
  });
  assert.equal(materialized.ok, true, `materialization failed: ${materialized.codes.join(",")}`);
  assert.equal(materialized.fileCount, manifest.files.length);
  assert.equal(fs.lstatSync(path.join(snapshotRoot, "apps/chrome-extension/node_modules")).isSymbolicLink(), true);
  assert.deepEqual(fs.readFileSync(path.join(snapshotRoot, relative)), original);
  assert.equal(verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: source }).ok, true);

  fs.appendFileSync(sourceFile, "drift\n");
  const drifted = verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: source });
  assert.equal(drifted.ok, false);
  assert.ok(drifted.codes.includes(EXECUTION_CLOSURE_FAILURE.DRIFT));
  assert.ok(drifted.drifted.includes(relative));
});

test("O3: a missing declared tool-binding descendant fails before the snapshot can claim success", () => {
  const source = buildSourceRoot();
  const relative = "apps/chrome-extension/node_modules/playwright/package.json";
  const sourceFile = path.join(source, relative);
  const bytes = fs.readFileSync(sourceFile);
  const manifest = buildExecutionClosureManifest({ repoRoot: source, runId: "gc-b6o-tool-member-missing" });
  manifest.files.push({ relative, sha256: sha256(bytes), byteCount: bytes.length, symlink: false });
  fs.rmSync(sourceFile);

  const snapshotRoot = path.join(makeTempRoot("navia-b6o-tool-member-missing-"), "snapshot");
  const result = materializeExecutionSnapshot({
    manifest, repoRoot: source, toolRoot: source, snapshotRoot,
  });
  assert.equal(result.ok, false);
  assert.ok(result.codes.includes(EXECUTION_CLOSURE_FAILURE.MISSING_FILE));
});

test("O3: a MISSING snapshot schema is detected by the snapshot verification", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  fs.rmSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE));
  const verdict = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.contract.missing.includes(V21_SCHEMA_RELATIVE));
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.MISSING_FILE));
});

test("O3: a DRIFTED snapshot schema is detected by the snapshot verification", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  fs.appendFileSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE), "\n");
  const verdict = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.contract.drifted.includes(V21_SCHEMA_RELATIVE));
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.DRIFT));
});

test("O3: a RELOCATED snapshot schema is detected by the snapshot verification", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const declared = path.join(snapshotRoot, V21_SCHEMA_RELATIVE);
  const relocated = path.join(snapshotRoot, "docs/active/project/contracts/relocated.schema.json");
  fs.renameSync(declared, relocated);
  const verdict = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.contract.missing.includes(V21_SCHEMA_RELATIVE));
  assert.ok(verdict.contract.extra.some((entry) => entry.includes("relocated.schema.json")));
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.MISSING_FILE));
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.SNAPSHOT_EXTRA));
});

test("O3: a SYMLINKED snapshot schema is detected by the snapshot verification", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const declared = path.join(snapshotRoot, V21_SCHEMA_RELATIVE);
  const target = path.join(repoRoot, V21_SCHEMA_RELATIVE);
  fs.rmSync(declared);
  fs.symlinkSync(target, declared);
  const verdict = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.SYMLINK));
});

test("O3: an EXTRA undeclared contract byte is detected by the snapshot verification", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const extra = path.join(snapshotRoot, "docs/active/project/contracts/undeclared.json");
  fs.writeFileSync(extra, "{}\n");
  const verdict = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.contract.extra.some((entry) => entry.includes("undeclared.json")));
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.SNAPSHOT_EXTRA));
});

// ---------------------------------------------------------------------------
// O4 — the snapshot-native contract probe
// ---------------------------------------------------------------------------

test("O4: a valid snapshot PASSES the probe and the facts are safe", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const probe = probeSnapshotContract({ snapshotRoot, manifest: mirrorManifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, true, `the probe must pass: ${probe.code}`);
  assert.equal(probe.code, null);
  assert.deepEqual(Object.keys(probe.facts).sort(), [...CONTRACT_PROBE_FACT_KEYS].sort());
  assert.equal(probe.facts.schemaKey, V21_SCHEMA_KEY);
  assert.equal(probe.facts.underSnapshot, true);
  assert.equal(probe.facts.keywordSupport, true);
  assert.equal(probe.facts.exitCode, 0);
  const serialized = JSON.stringify(probe.facts);
  assert.equal(serialized.includes("/"), false, "the probe facts may not carry a path");
  assert.equal(serialized.includes(repoRoot), false);
});

test("O4: the probe can NOT fall back to the worktree bytes when the snapshot schema is absent", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  fs.rmSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE));
  // The worktree copy is still there: a fallback would find it.
  assert.ok(fs.existsSync(path.join(repoRoot, V21_SCHEMA_RELATIVE)));
  const probe = probeSnapshotContract({ snapshotRoot, manifest: mirrorManifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.SCHEMA_MISSING);
});

test("O4: a MALFORMED schema is rejected by the real snapshot-native validator", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const bytes = Buffer.from("{ this is not json\n", "utf8");
  fs.writeFileSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE), bytes);
  const manifest = manifestCopy();
  const entry = manifest.files.find((candidate) => candidate.relative === V21_SCHEMA_RELATIVE);
  entry.sha256 = sha256(bytes);
  entry.byteCount = bytes.length;
  const probe = probeSnapshotContract({ snapshotRoot, manifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.INVALID);
  assert.equal(probe.facts, null);
});

test("O4: an UNSUPPORTED schema keyword is rejected by the real snapshot-native validator", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const schema = JSON.parse(fs.readFileSync(path.join(repoRoot, V21_SCHEMA_RELATIVE), "utf8"));
  schema.properties = { ...schema.properties, unsupportedKeyword: { type: "string" } };
  schema.unsupportedKeyword = { type: "string" };
  const bytes = Buffer.from(`${JSON.stringify(schema, null, 2)}\n`, "utf8");
  fs.writeFileSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE), bytes);
  const manifest = manifestCopy();
  const entry = manifest.files.find((candidate) => candidate.relative === V21_SCHEMA_RELATIVE);
  entry.sha256 = sha256(bytes);
  entry.byteCount = bytes.length;
  const probe = probeSnapshotContract({ snapshotRoot, manifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.INVALID);
});

test("O4: a drifted snapshot schema is refused BEFORE the child runs", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  fs.appendFileSync(path.join(snapshotRoot, V21_SCHEMA_RELATIVE), "\n");
  const probe = probeSnapshotContract({ snapshotRoot, manifest: mirrorManifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.SCHEMA_DRIFT);
});

test("O4: the probe child TIMEOUT, SPAWN ERROR, SIGNAL and NON-ZERO EXIT settle once with stable codes", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const cases = [
    { name: "timeout", result: { status: null, signal: "SIGTERM", error: Object.assign(new Error("x"), { code: "ETIMEDOUT" }) }, code: CONTRACT_PROBE_FAILURE.TIMEOUT },
    { name: "spawn", result: { status: null, signal: null, error: Object.assign(new Error("x"), { code: "ENOENT" }) }, code: CONTRACT_PROBE_FAILURE.SPAWN },
    { name: "signal", result: { status: null, signal: "SIGKILL", error: null }, code: CONTRACT_PROBE_FAILURE.EXIT },
    { name: "exit", result: { status: 1, signal: null, error: null, stdout: "" }, code: CONTRACT_PROBE_FAILURE.INVALID },
  ];
  for (const entry of cases) {
    const probe = probeSnapshotContract({
      snapshotRoot,
      manifest: mirrorManifest,
      ...boundary(snapshotRoot),
      spawnSyncImpl: () => entry.result,
    });
    assert.equal(probe.ok, false, `${entry.name} must fail`);
    assert.equal(probe.code, entry.code, `${entry.name} must carry ${entry.code}`);
    assert.equal(probe.facts, null);
    assert.equal(isPublicFailureCode(probe.code), true, `${entry.code} must be a public stable code`);
  }
});

test("O4: the probe refuses a manifest whose declarations are not the owner constants", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const manifest = manifestCopy();
  manifest.contractFiles = manifest.contractFiles.filter((entry) => entry.key !== V21_SCHEMA_KEY);
  const probe = probeSnapshotContract({ snapshotRoot, manifest, ...boundary(snapshotRoot) });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.DECLARATION);
  assert.equal(isPublicFailureCode(probe.code), true);
});

test("O4: the probe refuses an OMITTED, a RELATIVE and an UNBOUND root", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const privateRoot = path.dirname(snapshotRoot);
  // The OMITTED root may never become the working directory.
  const omitted = probeSnapshotContract({
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(omitted.ok, false);
  assert.equal(omitted.code, CONTRACT_PROBE_FAILURE.ROOT_INVALID);
  // The EMPTY root is refused as well.
  const empty = probeSnapshotContract({
    snapshotRoot: "",
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(empty.ok, false);
  assert.equal(empty.code, CONTRACT_PROBE_FAILURE.ROOT_INVALID);
  // A RELATIVE root is refused: the probe never resolves it against a cwd.
  const relative = probeSnapshotContract({
    snapshotRoot: "snapshot",
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(relative.ok, false);
  assert.equal(relative.code, CONTRACT_PROBE_FAILURE.ROOT_INVALID);
  // The TRUSTED roots are mandatory.
  const withoutRepository = probeSnapshotContract({
    snapshotRoot,
    manifest: mirrorManifest,
    privateRoot,
  });
  assert.equal(withoutRepository.ok, false);
  assert.equal(withoutRepository.code, CONTRACT_PROBE_FAILURE.ROOT_INVALID);
  const withoutPrivate = probeSnapshotContract({
    snapshotRoot,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
  });
  assert.equal(withoutPrivate.ok, false);
  assert.equal(withoutPrivate.code, CONTRACT_PROBE_FAILURE.ROOT_INVALID);
});

test("O4: the probe refuses the WORKING DIRECTORY, the WORKTREE and a REPOSITORY CHILD as the snapshot", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const privateRoot = path.dirname(snapshotRoot);
  // The WORKING DIRECTORY is not a prepared snapshot.
  const cwd = probeSnapshotContract({
    snapshotRoot: process.cwd(),
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(cwd.ok, false);
  assert.equal(cwd.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  // The WORKTREE may never pose as the snapshot.
  const worktree = probeSnapshotContract({
    snapshotRoot: repoRoot,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(worktree.ok, false);
  assert.equal(worktree.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  // A CHILD of the repository may never pose as the snapshot either.
  const child = probeSnapshotContract({
    snapshotRoot: path.join(repoRoot, "scripts/stage_b_b5_3"),
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(child.ok, false);
  assert.equal(child.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
});

test("O4: the probe refuses a snapshot OUTSIDE the prepared private root", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const privateRoot = path.dirname(snapshotRoot);
  // A snapshot in ANOTHER owned root is not the prepared one.
  const otherRoot = makeTempRoot("navia-b6o-other-");
  const other = path.join(otherRoot, "snapshot");
  fs.mkdirSync(other, { recursive: true });
  const outside = probeSnapshotContract({
    snapshotRoot: other,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
  });
  assert.equal(outside.ok, false);
  assert.equal(outside.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  // A PRIVATE root inside the repository is refused as well.
  const insideRepository = probeSnapshotContract({
    snapshotRoot,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot: path.join(repoRoot, ".navia"),
  });
  assert.equal(insideRepository.ok, false);
  assert.equal(insideRepository.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
});

test("O4: the probe refuses the PRIVATE ROOT ITSELF as the snapshot", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const privateRoot = path.dirname(snapshotRoot);
  let spawned = 0;
  const probe = probeSnapshotContract({
    snapshotRoot: privateRoot,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
    spawnSyncImpl: () => {
      spawned += 1;
      return { status: 0, signal: null, error: null, stdout: "" };
    },
  });
  assert.equal(probe.ok, false);
  assert.equal(probe.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  assert.equal(spawned, 0, "a refused boundary may not start a child");
});

test("O4: the probe refuses an ALIAS of the worktree and an ALIAS ESCAPE", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const privateRoot = path.dirname(snapshotRoot);
  let spawned = 0;
  const seam = () => {
    spawned += 1;
    return { status: 0, signal: null, error: null, stdout: "" };
  };
  // An ALIAS of the worktree inside the private root.
  const alias = path.join(privateRoot, "worktree-alias");
  fs.symlinkSync(repoRoot, alias);
  const aliasProbe = probeSnapshotContract({
    snapshotRoot: alias,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
    spawnSyncImpl: seam,
  });
  assert.equal(aliasProbe.ok, false);
  assert.equal(aliasProbe.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  // An ALIAS ESCAPE: the parent of the snapshot is an alias into the worktree.
  const escape = path.join(privateRoot, "escape-alias");
  fs.symlinkSync(repoRoot, escape);
  const escapeProbe = probeSnapshotContract({
    snapshotRoot: path.join(escape, "scripts/stage_b_b5_3"),
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot,
    spawnSyncImpl: seam,
  });
  assert.equal(escapeProbe.ok, false);
  assert.equal(escapeProbe.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  // An ALIAS of the private root itself is not a trusted root.
  const privateAlias = path.join(privateRoot, "private-alias");
  fs.symlinkSync(privateRoot, privateAlias);
  const privateAliasProbe = probeSnapshotContract({
    snapshotRoot,
    manifest: mirrorManifest,
    repositoryRoot: repoRoot,
    privateRoot: privateAlias,
    spawnSyncImpl: seam,
  });
  assert.equal(privateAliasProbe.ok, false);
  assert.equal(privateAliasProbe.code, CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID);
  assert.equal(spawned, 0, "a refused boundary may not start a child");
});

test("O4: the probe child environment inherits NOTHING", () => {
  const env = probeChildEnvironment();
  assert.deepEqual(Object.keys(env).sort(), ["LANG", "LC_ALL"]);
  for (const forbidden of ["PATH", "HOME", "TMPDIR", "NODE_OPTIONS", "NODE_PATH"]) {
    assert.equal(Object.prototype.hasOwnProperty.call(env, forbidden), false, `${forbidden} may not be inherited`);
  }
  for (const value of Object.values(env)) {
    assert.equal(typeof value, "string");
    assert.equal(value.length > 0, true);
  }
});

test("O4: every probe failure code is a STABLE public code and never a browser code", () => {
  for (const code of Object.values(CONTRACT_PROBE_FAILURE)) {
    assert.equal(isPublicFailureCode(code), true, `${code} must be publishable`);
    assert.equal(/^B6_EXECUTION_/.test(code), true, `${code} must be an execution-closure code`);
    assert.equal(/B6_BROWSER/.test(code), false, `${code} must not be a browser code`);
  }
});

// ---------------------------------------------------------------------------
// O5 — the OFFICIAL preparation stops before every external boundary
// ---------------------------------------------------------------------------

test("O5: the official preparation stops BEFORE the authorization, the Cookie, the browser, the Runtime, the metadata and the Provider when the probe fails", async () => {
  const source = buildPreparationSourceRoot();
  const privateRoot = makeTempRoot("navia-b6o-private-");
  const evidenceRoot = makeTempRoot("navia-b6o-evidence-");
  const stageRoot = makeTempRoot("navia-b6o-stage-");
  const flow = await runOfficialCandidateFlow({
    repoRoot: source,
    toolRoot: repoRoot,
    privateRoot,
    evidenceRoot,
    stageRoot,
    runId: "gc-b6o-offline",
    sources: [],
    registrySha256: null,
    prepare: (args) => prepareCandidate({
      ...args,
      // The PROCESS boundary is doubled: the child reports a spawn error.
      probeOptions: {
        spawnSyncImpl: () => ({
          status: null,
          signal: null,
          error: Object.assign(new Error("x"), { code: "ENOENT" }),
          stdout: "",
        }),
      },
    }),
  });
  assert.equal(flow.ok, false);
  assert.equal(flow.failureCode, CONTRACT_PROBE_FAILURE.SPAWN);
  // The flow stopped at the preparation: no preflight, no sequencer and no
  // browser scratch batch (the batch is created AFTER the probe).
  assert.deepEqual(flow.steps.map((step) => step.step), ["prepare"]);
  assert.equal(flow.batch, null);
  assert.equal(flow.preflightReceipt, null);
  // The boundary counters of the preflight do not exist: the preflight never ran.
  assert.equal(fs.existsSync(path.join(privateRoot, "production-preflight", "production-preflight-receipt.json")), false);
  // The ACTION LEDGER is empty: no source, no Chrome, no Runtime, no Provider.
  assert.equal(fs.existsSync(path.join(stageRoot, "stage-actions.jsonl")), false);
});

test("O5: a latched resource breach after preflight prevents the sequencer and grant boundary", async (t) => {
  const privateRoot = makeTempRoot("navia-b6o-resource-private-");
  const evidenceRoot = makeTempRoot("navia-b6o-resource-evidence-");
  const stageRoot = makeTempRoot("navia-b6o-resource-stage-");
  const root = makeTempRoot("navia-b6o-resource-snapshot-");
  t.after(() => { for (const owned of [privateRoot, evidenceRoot, stageRoot, root]) {
    fs.rmSync(owned, { recursive: true, force: true });
  } });
  let resourceChecks = 0;
  let sequencerLaunches = 0;
  let grantsConsumed = 0;
  const flow = await runOfficialCandidateFlow({
    repoRoot: root, toolRoot: root, privateRoot, evidenceRoot, stageRoot,
    runId: "gc-b6o-offline-resource", registrySha256: "a".repeat(64),
    sources: [],
    prepare: () => ({ ok: true, batch: null, snapshotRoot: root,
      manifestPath: path.join(root, "manifest.json"), dependencies: null,
      dependencyFile: null, browserAuthority: null }),
    onPrepared: () => {},
    runPreflight: async () => ({ ok: true, exitCode: 0,
      receipt: { runtimeTerminal: { observed: true } } }),
    resourceAbortReason: () => { resourceChecks += 1; return resourceChecks > 1 ? "disk_reserve" : null; },
    launchSequencer: () => { sequencerLaunches += 1; grantsConsumed += 1; return { ok: true }; },
  });
  assert.equal(flow.ok, false);
  assert.equal(flow.stopReason, "operation_resource_guard_before_sequencer");
  assert.equal(flow.resourceAbortReason, "disk_reserve");
  assert.equal(sequencerLaunches, 0);
  assert.equal(grantsConsumed, 0);
  assert.equal(resourceChecks, 2);
});

test("O5: a valid preparation passes the probe and the candidate lock carries the SAFE schema identity", () => {
  const source = buildPreparationSourceRoot();
  const prerequisites = createOwnedPrerequisiteState({ repoRoot });
  const privateRoot = makeTempRoot("navia-b6o-private-");
  const prepared = prepareCandidate({
    repoRoot: source,
    toolRoot: repoRoot,
    privateRoot,
    runId: "gc-b6o-offline",
    environment: prerequisites.environment,
  });
  assert.equal(prepared.ok, true, `the preparation must pass: ${prepared.codes.join(",")}`);
  assert.equal(prepared.contractProbe.ok, true);
  const lock = buildCandidateLock({
    runId: "gc-b6o-offline",
    registrySha256: null,
    registryOrder: [],
    reserves: [],
    manifest: prepared.manifest,
    dependencies: null,
    contractProbe: prepared.contractProbe,
  });
  const real = fs.readFileSync(path.join(repoRoot, V21_SCHEMA_RELATIVE));
  const identity = lock.executionClosure.contractInputs.find((entry) => entry.key === V21_SCHEMA_KEY);
  assert.deepEqual(identity, { key: V21_SCHEMA_KEY, sha256: sha256(real), byteCount: real.length });
  assert.deepEqual(lock.executionClosure.contractProbe, {
    ok: true,
    underSnapshot: true,
    keywordSupport: true,
    exitCode: 0,
  });
  // The lock carries no path.
  assert.equal(JSON.stringify(lock.executionClosure).includes(repoRoot), false);
  assert.equal(JSON.stringify(lock.executionClosure.contractInputs).includes("docs/"), false);
});

// ---------------------------------------------------------------------------
// O5 — the post-source latch and the public projection
// ---------------------------------------------------------------------------

test("O5: a post-source schema drift stays FATAL and LATCHED after the restoration", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const declared = path.join(snapshotRoot, V21_SCHEMA_RELATIVE);
  const original = fs.readFileSync(declared);
  // The drift appears AFTER the source ran.
  fs.appendFileSync(declared, "\n");
  const drifted = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(drifted.ok, false);
  assert.ok(drifted.contract.drifted.includes(V21_SCHEMA_RELATIVE));
  // The bytes are restored: the verification is green again.
  fs.writeFileSync(declared, original);
  const restored = verifyExecutionSnapshot({ manifest: mirrorManifest, snapshotRoot, toolRoot: mirror });
  assert.equal(restored.ok, true);
  // The LATCH: the durable receipt never clears the failure.
  const failed = {
    runId: "gc-b6o-offline",
    order: 1,
    bvid: "BV11t8w6oEtP",
    disposition: "failed",
    failureCode: "B6_EXECUTION_CLOSURE_INVALID",
    executionClosure: {
      stage: "post-source",
      present: true,
      ok: false,
      codes: [EXECUTION_CLOSURE_FAILURE.DRIFT],
      fileCount: 1,
      driftedCount: 1,
      missingCount: 0,
      extraCount: 0,
      contractInputs: [],
    },
  };
  const merged = mergeMachineReceipt({ previous: failed, next: { ...failed, disposition: "complete", failureCode: null, executionClosure: { ...failed.executionClosure, ok: true, driftedCount: 0 } } });
  assert.equal(merged.disposition, "failed");
  assert.equal(merged.failureCode, "B6_EXECUTION_CLOSURE_INVALID");
  // The AGGREGATE refuses the row: the closure failure is fatal.
  const rows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  rows[0].receipt.executionClosure = failed.executionClosure;
  const verdict = evaluateAggregate({
    rows,
    runId: "gc-b6o-offline",
    registrySha256: rows[0].receipt.registrySha256,
    ledgerIntegrityOk: true,
  });
  assert.equal(verdict.positive, false);
});

test("tool identity mismatch keeps the verifier fail-closed and emits field-only safe facts", () => {
  const snapshotRoot = materializeMirrorSnapshot();
  const manifest = structuredClone(mirrorManifest);
  manifest.toolIdentities.node = "synthetic-foreign-identity";
  const diagnostics = [];
  const verdict = verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: mirror,
    onDiagnostic: (event) => diagnostics.push(event) });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.codes.includes(EXECUTION_CLOSURE_FAILURE.TOOL));
  const identityFacts = diagnostics.filter((event) => event.kind === "identity-field")
    .map(({ field, outcome }) => ({ field, outcome }));
  assert.deepEqual(identityFacts.find((fact) => fact.field === "node"),
    { field: "node", outcome: "mismatch" });
  assert.equal(identityFacts.length, 8);
  assert.equal(JSON.stringify(identityFacts).includes("synthetic-foreign-identity"), false);
  const runner = fs.readFileSync(path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs"), "utf8");
  assert.match(runner, /verifyExecutionSnapshot\(\{\s*manifest,\s*snapshotRoot,\s*toolRoot,\s*onDiagnostic:/);
  assert.match(runner, /toolIdentityDiagnostics\.push\(\{ field: event\.field, outcome: event\.outcome \}\)/);
  assert.match(runner, /latchToolIdentityDiagnostics\(/);
  assert.match(runner, /\.map\(\(\{ field, outcome \}\) => \(\{ field, outcome \}\)\)/);
});

test("O5: the public evidence accepts the new SAFE closure facts", () => {
  const rows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  rows[0].receipt.executionClosure = {
    stage: "post-source",
    present: true,
    ok: true,
    codes: [],
    fileCount: 511,
    driftedCount: 0,
    missingCount: 0,
    extraCount: 0,
    contractInputs: FIXTURE_CONTRACT_INPUTS.map((entry) => ({ ...entry })),
  };
  const built = buildPackage({ repoRoot, aggregateRows: rows });
  const verdict = validatePackage(built, { repoRoot });
  assert.equal(verdict.ok, true, JSON.stringify(verdict.codes));
});

/** The package of a candidate with a MUTATED candidate lock. */
function packageWithLock(mutate) {
  const built = buildPackage({
    repoRoot,
    aggregateRows: syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] }),
  });
  const lock = JSON.parse(built.payloads.find((payload) => payload.name === "01-candidate-lock.json").content);
  mutate(lock);
  return {
    ...built,
    payloads: built.payloads.map((payload) => (payload.name === "01-candidate-lock.json"
      ? { ...payload, content: `${JSON.stringify(lock, null, 2)}\n` }
      : payload)),
  };
}

test("O5: the public evidence refuses a NULL or a MISSING contract probe", () => {
  const cases = {
    null: (lock) => { lock.executionClosure.contractProbe = null; },
    missing: (lock) => { delete lock.executionClosure.contractProbe; },
    false: (lock) => { lock.executionClosure.contractProbe = { ...lock.executionClosure.contractProbe, ok: false }; },
    notSnapshot: (lock) => { lock.executionClosure.contractProbe = { ...lock.executionClosure.contractProbe, underSnapshot: false }; },
    noKeyword: (lock) => { lock.executionClosure.contractProbe = { ...lock.executionClosure.contractProbe, keywordSupport: false }; },
    exit: (lock) => { lock.executionClosure.contractProbe = { ...lock.executionClosure.contractProbe, exitCode: 1 }; },
    extra: (lock) => { lock.executionClosure.contractProbe = { ...lock.executionClosure.contractProbe, extra: 1 }; },
  };
  for (const [label, mutate] of Object.entries(cases)) {
    const verdict = validatePackage(packageWithLock(mutate), { repoRoot });
    assert.equal(verdict.ok, false, `${label} must be refused`);
  }
});

test("O5: the public evidence refuses an EMPTY, an INCOMPLETE, an UNKNOWN or a DUPLICATED contract identity set", () => {
  const cases = {
    empty: (lock) => { lock.executionClosure.contractInputs = []; },
    missingV21: (lock) => {
      lock.executionClosure.contractInputs = lock.executionClosure.contractInputs
        .filter((entry) => entry.key !== "v21GroundedComprehensionSchema");
    },
    unknown: (lock) => {
      lock.executionClosure.contractInputs = [
        ...lock.executionClosure.contractInputs,
        { key: "unknownContract", sha256: "a".repeat(64), byteCount: 12 },
      ];
    },
    duplicate: (lock) => {
      lock.executionClosure.contractInputs = [
        ...lock.executionClosure.contractInputs,
        { ...lock.executionClosure.contractInputs[0] },
      ];
    },
    badDigest: (lock) => {
      lock.executionClosure.contractInputs = lock.executionClosure.contractInputs
        .map((entry, index) => (index === 0 ? { ...entry, sha256: "not-a-digest" } : entry));
    },
    badCount: (lock) => {
      lock.executionClosure.contractInputs = lock.executionClosure.contractInputs
        .map((entry, index) => (index === 0 ? { ...entry, byteCount: 0 } : entry));
    },
    extraField: (lock) => {
      lock.executionClosure.contractInputs = lock.executionClosure.contractInputs
        .map((entry, index) => (index === 0 ? { ...entry, relative: "docs/contract.json" } : entry));
    },
  };
  for (const [label, mutate] of Object.entries(cases)) {
    const verdict = validatePackage(packageWithLock(mutate), { repoRoot });
    assert.equal(verdict.ok, false, `${label} must be refused`);
  }
});

test("O5: the public evidence binds the ROW contract identities to the CANDIDATE LOCK", () => {
  const cases = {
    digest: (closure) => {
      closure.contractInputs = closure.contractInputs.map((entry, index) => (
        index === 0 ? { ...entry, sha256: "b".repeat(64) } : entry
      ));
    },
    byteCount: (closure) => {
      closure.contractInputs = closure.contractInputs.map((entry, index) => (
        index === 0 ? { ...entry, byteCount: entry.byteCount + 1 } : entry
      ));
    },
    substituted: (closure) => {
      closure.contractInputs = closure.contractInputs.map((entry) => (
        entry.key === "v21GroundedComprehensionSchema"
          ? { ...entry, key: "registry", sha256: "c".repeat(64), byteCount: 1 }
          : entry
      ));
    },
    omitted: (closure) => {
      closure.contractInputs = closure.contractInputs
        .filter((entry) => entry.key !== "v21GroundedComprehensionSchema");
    },
    empty: (closure) => { closure.contractInputs = []; },
  };
  for (const [label, mutate] of Object.entries(cases)) {
    const rows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
    const closure = rows[0].receipt.executionClosure;
    mutate(closure);
    const verdict = validatePackage(buildPackage({ repoRoot, aggregateRows: rows }), { repoRoot });
    assert.equal(verdict.ok, false, `${label} must be refused`);
  }
});

test("O5: an ATTEMPTED row may not OMIT its contract identities and a NOT-ATTEMPTED row keeps the null semantics", () => {
  // An attempted row without a closure block is refused.
  const attempted = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  attempted[0].receipt.executionClosure = null;
  const attemptedVerdict = validatePackage(buildPackage({ repoRoot, aggregateRows: attempted }), { repoRoot });
  assert.equal(attemptedVerdict.ok, false, "an attempted row may not omit the closure facts");
  // A NOT-ATTEMPTED row keeps the null semantics.
  const notAttempted = syntheticRows({ dispositions: ["not_attempted", "not_attempted", "not_attempted", "not_attempted", "not_attempted", "not_attempted"] });
  for (const row of notAttempted) {
    row.attempted = false;
    row.receipt.failureCode = null;
    row.receipt.provider = null;
    row.receipt.derivativeSha256 = null;
    row.receipt.reviewCapture = null;
    row.receipt.reviewCaptureFailureCodes = [];
    row.receipt.cleanup = null;
    row.receipt.muteAudioVerified = null;
    row.receipt.stageADiagnostic = null;
    row.receipt.captureDiagnostic = null;
    row.receipt.executionClosure = null;
    row.receipt.uploadCounters = {
      rawVideoUploadCount: 0,
      rawAudioUploadCount: 0,
      frameByteUploadCount: 0,
      cookieUploadCount: 0,
      apiKeyDisclosureCount: 0,
      localPathUploadCount: 0,
    };
  }
  const notAttemptedVerdict = validatePackage(buildPackage({
    repoRoot,
    aggregateRows: notAttempted,
    // A NOT-ATTEMPTED set owns NO action: the ledger carries no event.
    ledger: {
      integrityOk: true,
      malformedLines: 0,
      eventCount: 0,
      candidate: { providerCall: 0, runtimeSynthesize: 0 },
      stage: { providerCall: 0, runtimeSynthesize: 0 },
    },
  }), { repoRoot });
  assert.equal(notAttemptedVerdict.ok, true, JSON.stringify(notAttemptedVerdict.codes));
});

test("O5: the public evidence refuses an ARBITRARY candidate lock with a contract probe", () => {
  const rows = syntheticRows({ dispositions: ["failed", "limited", "limited", "limited", "limited", "limited"] });
  const built = buildPackage({ repoRoot, aggregateRows: rows });
  const lock = JSON.parse(built.payloads.find((payload) => payload.name === "01-candidate-lock.json").content);
  lock.executionClosure.contractProbe = { ok: true, underSnapshot: false, keywordSupport: true, exitCode: 0 };
  const mutated = {
    ...built,
    payloads: built.payloads.map((payload) => (payload.name === "01-candidate-lock.json"
      ? { ...payload, content: `${JSON.stringify(lock, null, 2)}\n` }
      : payload)),
  };
  const verdict = validatePackage(mutated, { repoRoot });
  assert.equal(verdict.ok, false);
});
