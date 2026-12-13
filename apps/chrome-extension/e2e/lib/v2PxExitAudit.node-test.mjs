import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

import {
  PX6_SCHEMA_PATH,
  PX6_AUTHORIZATION_PATH,
  REPOSITORY_ROOT,
  DOCUMENT_AUDIT_PATH,
  T04_AUDIT_ROOT,
  T04_IMPLEMENTATION_AUDIT_PATH,
  T04_RUNS_ROOT,
  createDeterministicMachinePackage,
  createMachineArtifacts,
  readAndValidateCandidate,
  runPx6NegativeSuite,
  validateActiveDocuments,
  validateContentSha256,
  validateContractFreeze,
  validateLegacyInvocation,
  validateMachineBoundary,
  withContentSha256
} from "./v2PxExitAudit.mjs";
import { validateJsonSchema } from "./v2PxPipelineIo.mjs";
import { sha256 } from "./v2PxArtifactReader.mjs";

const bindingPath = path.join(REPOSITORY_ROOT, "docs/active/project/evidence/v2_external_brain_productization/px-6/implementation/candidate-binding-px6-machine-exit-20260914t164500z.json");
let realContext;
let historicalRepositoryRoot;

function repositorySnapshotRoot() {
  if (historicalRepositoryRoot) return historicalRepositoryRoot;

  const binding = JSON.parse(fs.readFileSync(bindingPath, "utf8"));
  const t04Root = path.join(T04_RUNS_ROOT, binding.t04RunId);
  const manifest = JSON.parse(fs.readFileSync(path.join(t04Root, "snapshot-input-manifest.json"), "utf8"));
  const snapshotRefs = new Map();
  const collectRepositorySnapshotRefs = (value) => {
    if (!value || typeof value !== "object") return;
    if (value.artifactRoot === "repository_snapshot" && typeof value.path === "string") {
      const prior = snapshotRefs.get(value.path);
      if (prior && (prior.sha256 !== value.sha256 || prior.byteLength !== value.byteLength)) {
        throw new Error(`conflicting repository snapshot refs: ${value.path}`);
      }
      snapshotRefs.set(value.path, value);
    }
    for (const child of Object.values(value)) collectRepositorySnapshotRefs(child);
  };
  collectRepositorySnapshotRefs(manifest);
  if (binding.snapshotCommit !== manifest.snapshot.acceptanceCommit) {
    throw new Error("PX6 binding and T04 snapshot commit disagree");
  }
  const supplementalPins = new Map([
    [path.join(REPOSITORY_ROOT, "docs/active/project/stage-gates/v2-external-brain-productization.md"), { sha256: "85a1f6305fb7473eca629dd26a3f07bc6e10852a605302e7a0aaf8c4fd9d1c76", byteLength: 18249 }],
    [DOCUMENT_AUDIT_PATH, { sha256: "42ba594842b9db3bd767010223c27279f7f8a245343ce939f962a7e74f49d63e", byteLength: 22702 }],
    [T04_IMPLEMENTATION_AUDIT_PATH, { sha256: "5f48071ea11010a485a3e1189330961d8c6f7fda0bf04a468ae28f5831f0e3dc", byteLength: 27197 }],
    [PX6_AUTHORIZATION_PATH, { sha256: "e9d099c69a5f18287c117c4e1c11e2a6628fdb052b529140c1a9053ff03a17b5", byteLength: 741 }],
    [path.join(T04_AUDIT_ROOT, "t04.1-implementation-authorization.json"), { sha256: "47863e4197dcf66700b81d15d7136d5595a3153c1940d2a206227aee2ae92a97", byteLength: 526 }]
  ]);

  historicalRepositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-px6-source-snapshot-"));
  fs.chmodSync(historicalRepositoryRoot, 0o700);
  try {
    for (const [relative, ref] of snapshotRefs) {
      if (!relative || path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..")) {
        throw new Error(`noncanonical repository snapshot path: ${relative}`);
      }
      const result = spawnSync("git", ["show", `${manifest.snapshot.acceptanceCommit}:${relative}`], {
        cwd: REPOSITORY_ROOT,
        encoding: null,
        maxBuffer: 32 * 1024 * 1024
      });
      if (result.status !== 0) throw new Error(`historical source fixture is unavailable: ${relative}`);
      if (result.stdout.length !== ref.byteLength || sha256(result.stdout) !== ref.sha256) {
        throw new Error(`repository snapshot bytes disagree with pinned ref: ${relative}`);
      }
      const destination = path.join(historicalRepositoryRoot, ...relative.split("/"));
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, result.stdout, { mode: 0o600 });
    }
    for (const absolute of [
      path.join(REPOSITORY_ROOT, "docs/active/project/01-prd.md"),
      path.join(REPOSITORY_ROOT, "docs/active/project/02-architecture.md"),
      path.join(REPOSITORY_ROOT, "docs/active/project/04-acceptance-plan.md"),
      path.join(REPOSITORY_ROOT, "docs/active/project/stage-gates/v2-external-brain-productization.md"),
      path.join(REPOSITORY_ROOT, "docs/active/project/design/v2-memory-personal-knowledge-base-gap.drawio"),
      DOCUMENT_AUDIT_PATH,
      T04_IMPLEMENTATION_AUDIT_PATH,
      PX6_AUTHORIZATION_PATH,
      path.join(T04_AUDIT_ROOT, "t04.1-implementation-authorization.json")
    ]) {
      const relative = path.relative(REPOSITORY_ROOT, absolute);
      const destination = path.join(historicalRepositoryRoot, ...relative.split("/"));
      if (fs.existsSync(destination)) continue;
      const ref = snapshotRefs.get(relative);
      const expected = ref ?? supplementalPins.get(absolute);
      if (!ref && expected) {
        const raw = fs.readFileSync(absolute);
        if (raw.length !== expected.byteLength || sha256(raw) !== expected.sha256) {
          throw new Error(`supplementary repository fixture is not pinned or has drifted: ${relative}`);
        }
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.writeFileSync(destination, raw, { mode: 0o600 });
        continue;
      }
      const fromCommit = spawnSync("git", ["show", `${manifest.snapshot.acceptanceCommit}:${relative}`], {
        cwd: REPOSITORY_ROOT,
        encoding: null,
        maxBuffer: 32 * 1024 * 1024
      });
      if (fromCommit.status !== 0) throw new Error(`supplementary repository fixture is unavailable: ${relative}`);
      const raw = fromCommit.stdout;
      fs.mkdirSync(path.dirname(destination), { recursive: true });
      fs.writeFileSync(destination, raw, { mode: 0o600 });
    }
  } catch (error) {
    fs.rmSync(historicalRepositoryRoot, { recursive: true, force: true });
    historicalRepositoryRoot = undefined;
    throw error;
  }
  return historicalRepositoryRoot;
}

test.after(() => {
  if (historicalRepositoryRoot) {
    fs.rmSync(historicalRepositoryRoot, { recursive: true, force: true });
    assert.equal(fs.existsSync(historicalRepositoryRoot), false);
    historicalRepositoryRoot = undefined;
  }
});

test("PX6-0 contract freeze has seven positives and twenty exact cases", () => {
  const result = validateContractFreeze();
  assert.deepEqual([result.positiveCount, result.requirementCount, result.caseCount, result.failureCodeCount], [7, 20, 20, 20]);
});

test("content hash uses canonical JSON without its own field", () => {
  const document = withContentSha256({ schemaVersion: "fixture", nested: { b: 2, a: 1 } });
  assert.equal(validateContentSha256(document), true);
  assert.throws(() => validateContentSha256({ ...document, nested: { a: 9 } }), /PX6_T04_EXIT_MANIFEST_CONTENT_MISMATCH/);
});

test("active documents and Draw.io are structurally aligned", () => {
  const audit = validateActiveDocuments();
  assert.equal(audit.pages, 8);
  assert.equal(audit.snapshots.length, 5);
  assert.equal(audit.snapshots.every((item) => item.sourcePath.startsWith("docs/active/project/") && item.snapshotPath.startsWith("document-snapshot/") && item.bytes.length > 0), true);
});

test("legacy PX-6 runner is rejected", () => {
  assert.throws(() => validateLegacyInvocation(["node", "e2e/audit-v2-external-brain-exit.mjs"]), /PX6_LEGACY_PIPELINE_FORBIDDEN/);
});

test("PX6-1 and PX6-2 independently revalidate the real T04.1 candidate", { timeout: 120_000 }, () => {
  realContext = readAndValidateCandidate(bindingPath, { repositoryRoot: repositorySnapshotRoot() });
  assert.equal(realContext.binding.t04RunId, "t04-r4-resolved-invocation-20260914t145648z");
  assert.equal(realContext.recomputed.gaps.length, 0);
  assert.equal(realContext.publicAudit.memberCount, 1358);
  assert.equal(realContext.validation.ruleResults.length, 63);
});

test("PX6-4 executes all twenty registered mutations against real candidate facts", { timeout: 120_000 }, () => {
  realContext ??= readAndValidateCandidate(bindingPath, { repositoryRoot: repositorySnapshotRoot() });
  const results = runPx6NegativeSuite(realContext);
  assert.equal(results.length, 20);
  assert.equal(results.filter((item) => item.passed).length, 20);
  assert.equal(new Set(results.map((item) => item.observedPrimaryFailure)).size, 20);
});

test("PX6-3 and PX6-5 create a schema-valid machine-only package", { timeout: 120_000 }, () => {
  realContext ??= readAndValidateCandidate(bindingPath, { repositoryRoot: repositorySnapshotRoot() });
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-px6-test-"));
  try {
    const result = createMachineArtifacts(realContext, outputRoot, { generatedAt: "2026-09-14T16:00:00.000Z" });
    validateJsonSchema(PX6_SCHEMA_PATH, result.machine);
    validateJsonSchema(PX6_SCHEMA_PATH, result.reviewRequest);
    validateJsonSchema(PX6_SCHEMA_PATH, result.evidenceIndex);
    const machinePackage = createDeterministicMachinePackage(outputRoot);
    assert.equal(machinePackage.machinePassed, true);
    assert.equal(machinePackage.finalPassed, false);
    assert.equal(validateMachineBoundary(outputRoot), true);
    const documentAudit = JSON.parse(fs.readFileSync(path.join(outputRoot, "document-drawio-audit.json"), "utf8"));
    assert.equal(documentAudit.artifacts.length, 5);
    for (const item of documentAudit.artifacts) {
      assert.equal(item.snapshot.artifactRoot, "px6_run");
      const encoded = fs.readFileSync(path.join(outputRoot, item.snapshot.path));
      assert.equal(item.encoding, "base64");
      assert.equal(Buffer.from(encoded.toString("ascii"), "base64").length, item.sourceByteLength);
      assert.equal(fs.existsSync(path.join(outputRoot, item.snapshot.path)), true);
    }
    for (const forbidden of ["review-submission.json", "final-disposition.json", "final-report.json"]) assert.equal(fs.existsSync(path.join(outputRoot, forbidden)), false);
    const html = fs.readFileSync(path.join(outputRoot, "final-review.html"), "utf8");
    assert.match(html, /只读/);
    assert.doesNotMatch(html, /<button/i);
  } finally {
    fs.rmSync(outputRoot, { recursive: true, force: true });
  }
});

test("CLI rejects a relative binding with exit code 2", () => {
  const outputRoot = path.join(os.tmpdir(), `navia-px6-cli-relative-${process.pid}`);
  const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, "apps/chrome-extension/e2e/run-v2-px-6-exit-audit.mjs"), "--candidate-binding", "relative.json", "--output-root", outputRoot], { encoding: "utf8" });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /PX6_T04_ARTIFACT_ROOT_UNRESOLVED/);
});

test("CLI never clears a non-empty output root", () => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-px6-cli-nonempty-"));
  try {
    fs.writeFileSync(path.join(outputRoot, "sentinel.txt"), "keep");
    const result = spawnSync(process.execPath, [path.join(REPOSITORY_ROOT, "apps/chrome-extension/e2e/run-v2-px-6-exit-audit.mjs"), "--candidate-binding", bindingPath, "--output-root", outputRoot], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(fs.readFileSync(path.join(outputRoot, "sentinel.txt"), "utf8"), "keep");
  } finally {
    fs.rmSync(outputRoot, { recursive: true, force: true });
  }
});
