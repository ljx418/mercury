import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { mkdtempSync, lstatSync, existsSync, rmSync, renameSync, readFileSync, unlinkSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { postV74WatchdogExitObserved, recoverPostV74LocalRoot,
  superviseStandingLocalChild, finalizeStandingLocalCustody, standingQualificationBoundary, standingQualificationReceiptAdmitted,
  readMountedStandingBytes, createLocalBrowserObserver, observeLocalBrowserLaunch } from "../qualify_post_v74_chromium.mjs";
import { POST_V74_EXTENSION, standingDualIntent, validateMountedStandingLocalProof,
  validatePostV74CandidateQualification } from "../bounded_human_preview_operation.mjs";
import { claimPreviewAuthorityEnvelope } from "../lib/preview_authority_envelope.mjs";
import { validateStandingLocalExecution } from "../lib/preview_local_standing_admission.mjs";
import { v79LocalPlanMatches, claimV80LocalLineage, v80LocalLineageMatches, V79_PREVIOUS, V80_PREVIOUS, V81_PREVIOUS, V84_PREVIOUS, V85_PREVIOUS, V86_PREVIOUS,
  V79_SUCCESSOR_OWNER, V80_SCOPE, V81_SCOPE, V84_SCOPE, V85_SCOPE, V86_SCOPE, V87_SCOPE, V88_SCOPE, V89_SCOPE, V90_SCOPE, V91_SCOPE, V92_SCOPE, V93_SCOPE, V94_SCOPE, V95_SCOPE,
  V96_SCOPE, V96_PREVIOUS, isV95Successor, isV96Successor, isMountedStandingSuccessor, mountedStandingPrevious,
  readClosedV96PreviewBasis, readClosedV99PreviewBasis, readV99StrictQualification, readV79Successor,
  V97_SCOPE, V99_PREVIOUS, V99_SCOPE, V99_STRICT_SOURCE, isV99Successor, v79FreshRootBasename,
  V100_PREVIOUS, V100_SCOPE, V100_REVIEW_ONLY_TEST, V100_SNAPSHOT_PIN_PROOF_PATH,
  readClosedV100PreviewBasis, V101_PREVIOUS, V101_SCOPE, V101_SNAPSHOT_PIN_PROOF_PATH,
  isV101Successor, readClosedV101PreviewBasis, V102_PREVIOUS, isV102Successor, readClosedV102PreviewBasis,
  V102_SCOPE, V102_SNAPSHOT_PIN_PROOF_PATH, V103_PREVIOUS, V103_SCOPE, V103_SNAPSHOT_PIN_PROOF_PATH,
  readClosedV103PreviewBasis, V104_PREVIOUS, V104_SCOPE, V104_SNAPSHOT_PIN_PROOF_PATH,
  isV104Successor, readClosedV104PreviewBasis, isV105Successor, V105_SCOPE,
  V105_SNAPSHOT_PIN_PROOF_PATH, v105ExecutionPinsMatch,
  V106_CLOSEOUT, V106_PREVIOUS, isV106Successor, readClosedV106PreviewBasis,
  V108_CLOSEOUT, V108_SCOPE, V108_SNAPSHOT_PIN_PROOF_PATH, readClosedV108PreviewBasis,
  readV108SnapshotPinProof, v108ExecutionPinsMatch, v108ExecutionPinPathsMatch,
  V109_REVIEWED_TEST_SOURCE_CAPS } from "../lib/preview_v79_successor.mjs";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { POST_V74_SUCCESSOR_PROFILE, successorPolicy, verifyAttributionPredecessor } from "../lib/preview_attribution_draft.mjs";
import { POST_V74_LOCAL_LIMITS, postV74QualificationIntentDigest, postV74QualificationReceiptPath,
  validatePostV74LocalPlan, validatePostV74QualificationReceipt } from "../lib/post_v74_qualification.mjs";

const digest = char => char.repeat(64);
const ordinal36ReviewedTest = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs";

test("the legacy pinned-source read cap exempts exactly the two grown review sources", () => {
  const root = path.resolve(fileURLToPath(import.meta.url), "../../../..");
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  // The ordinal-45 registration grew two pinned review sources past the
  // legacy 64 KiB cap, and the legacy standing-local gates still read them.
  const exempted = [...V109_REVIEWED_TEST_SOURCE_CAPS.keys()];
  assert.deepEqual(exempted.sort(), [
    "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs",
    "scripts/tests/test_verify_v3_stage_packet.py",
  ]);
  for (const relative of exempted) {
    const bytes = readFileSync(path.join(root, relative));
    assert.ok(bytes.length > 65536, relative);
    assert.ok(readMountedStandingBytes({ path: relative, sha256: sha(bytes) }).equals(bytes), relative);
  }
  // No other path is exempt: the cap map carries no other entry.
  assert.equal(V109_REVIEWED_TEST_SOURCE_CAPS.size, 2);
});

test("ordinal 43 uses V106's exact graph refusal without reopening its run", () => {
  const frame = ordinal => ({ standingAttempt: { ordinal } });
  assert.equal(isV106Successor(frame(43)), true);
  assert.equal(isV106Successor(frame("43")), false);
  assert.equal(isMountedStandingSuccessor(frame(46)), false);
  assert.deepEqual(mountedStandingPrevious(frame(43)), V106_PREVIOUS);
  const read = pin => readMountedStandingBytes(pin, undefined, { ordinal: 43 });
  const row = JSON.parse(read(V106_CLOSEOUT));
  const basis = readClosedV106PreviewBasis(V106_CLOSEOUT, read);
  assert.ok(basis);
  assert.equal(isV106Successor(basis.prior), false);
  for (const pin of [row.graphRefusal, row.graphRefusalManifest, row.previewTerminal]) {
    assert.equal(readClosedV106PreviewBasis(V106_CLOSEOUT, ref => ref.path === pin.path
      ? Buffer.from("drifted immutable proof") : read(ref)), null, pin.path);
  }
});

test("ordinal 42 proof binds the execution map without accepting test or fixture pins", () => {
  const production = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`src/owner-${i}.mjs`, digest("a")]));
  const proof = pins => ({
    schemaVersion: "navia-hpreview-v106-execution-pin-proof/v1", sourcePinCount: 64,
    executionPinsSha256: createHash("sha256").update(JSON.stringify(Object.fromEntries(
      Object.keys(pins).sort().map(key => [key, pins[key]])
    ))).digest("hex"),
  });
  assert.equal(v105ExecutionPinsMatch(proof(production), production, 64), true);
  assert.equal(v105ExecutionPinsMatch(proof(production), { ...production, "src/owner-0.mjs": digest("b") }, 64), false);
  for (const path of [ordinal36ReviewedTest, "src/a.spec.ts", "src/_fixtures/a.mjs", "src/test_owner.py"]) {
    const { ["src/owner-0.mjs"]: omitted, ...reduced } = production;
    const contaminated = { ...reduced, [path]: digest("a") };
    assert.equal(v105ExecutionPinsMatch(proof(contaminated), contaminated, 64), false, path);
  }
});

test("ordinal 45 proof binds the frozen V108 basis and the current executable closure", () => {
  const root = path.resolve(fileURLToPath(import.meta.url), "../../../..");
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const read = binding => readFileSync(path.join(root, binding.path));
  // The frozen V108 basis is the only authority for the build facts the
  // ordinal-45 proof claims, and it stays readable only while every record it
  // names still matches its own digest.
  const basis = readClosedV108PreviewBasis(V108_CLOSEOUT, read);
  assert.ok(basis, "the frozen V108 basis must stay readable");
  const proofBytes = readFileSync(path.join(root, V108_SNAPSHOT_PIN_PROOF_PATH));
  const proofRef = { path: V108_SNAPSHOT_PIN_PROOF_PATH, sha256: sha(proofBytes) };
  const review = { build: basis.buildReview.build, sourcePins: basis.buildReview.sourcePins };
  const proof = readV108SnapshotPinProof(proofRef, read, review, V108_SCOPE);
  assert.ok(proof, "the ordinal 45 pin proof must bind the frozen build facts");
  assert.deepEqual(proof, JSON.parse(proofBytes.toString("utf8")));
  assert.equal(proof.schemaVersion, "navia-hpreview-v109-execution-pin-proof/v1");
  assert.equal(proof.approvalSha256, V108_SCOPE.sha256);
  assert.equal(proof.sourcePinCount, 64);
  assert.equal(proof.closureUnresolved, 0);
  assert.equal(proof.liveActions, false);
  for (const flag of ["positiveAccepted", "negativeRejected", "strictRuntimeLoadVerified", "temporarySnapshotRemoved"]) {
    assert.equal(proof[flag], true, flag);
  }
  // The proof is over the sixty-four executable sources as they exist right
  // now, so the digest is recomputed from the current tree.
  const paths = Object.keys(basis.previousExecutionPins);
  assert.equal(paths.length, 64);
  const current = Object.fromEntries(paths.map(relative => [relative, sha(readFileSync(path.join(root, relative)))]));
  assert.equal(v108ExecutionPinPathsMatch(current), true);
  assert.equal(v108ExecutionPinsMatch(proof, current, 64), true);
  // One changed byte of one pinned source is a different closure.
  const drifted = { ...current, [paths[0]]: "0".repeat(64) };
  assert.equal(v108ExecutionPinsMatch(proof, drifted, 64), false);
  assert.equal(v108ExecutionPinsMatch({ ...proof, sourcePinCount: 63 }, current, 64), false);
  assert.equal(v108ExecutionPinsMatch({ ...proof, schemaVersion: "navia-hpreview-v108-execution-pin-proof/v1" },
    current, 64), false);
  // A test or fixture path is never part of the executable closure.
  const contaminated = { ...current };
  delete contaminated[paths[0]];
  contaminated["scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs"] = "0".repeat(64);
  assert.equal(v108ExecutionPinPathsMatch(contaminated), false);
  assert.equal(v108ExecutionPinsMatch(proof, contaminated, 64), false);
  // The proof reference itself is bound: another path, another digest and a
  // proof that claims a live action are all refused.
  assert.equal(readV108SnapshotPinProof({ ...proofRef, path: V108_SNAPSHOT_PIN_PROOF_PATH.replace("v109", "v110") },
    read, review, V108_SCOPE), null);
  assert.equal(readV108SnapshotPinProof({ ...proofRef, sha256: "0".repeat(64) }, read, review, V108_SCOPE), null);
  assert.equal(readV108SnapshotPinProof(proofRef, read, review, V108_CLOSEOUT), null);
  const liveBytes = Buffer.from(JSON.stringify({ ...proof, liveActions: true }));
  const liveRead = binding => binding.path === V108_SNAPSHOT_PIN_PROOF_PATH ? liveBytes : read(binding);
  assert.equal(readV108SnapshotPinProof({ path: V108_SNAPSHOT_PIN_PROOF_PATH, sha256: sha(liveBytes) },
    liveRead, review, V108_SCOPE), null);
});

test("ordinal 45 proof binds this generation's build review and its reproduced build", () => {
  const root = path.resolve(fileURLToPath(import.meta.url), "../../../..");
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const read = binding => readFileSync(path.join(root, binding.path));
  const proofBytes = readFileSync(path.join(root, V108_SNAPSHOT_PIN_PROOF_PATH));
  const proof = JSON.parse(proofBytes.toString("utf8"));
  // The ordinal-45 proof names the build review its own build was reproduced
  // from. That reference is part of the proof's exact key set, so a proof
  // without it, or with a malformed one, is not a proof of this generation.
  assert.ok(proof.buildReview, "the ordinal 45 proof must name its build review");
  assert.deepEqual(Object.keys(proof.buildReview).sort(), ["path", "sha256"]);
  const reviewBytes = readFileSync(path.join(root, proof.buildReview.path));
  assert.equal(sha(reviewBytes), proof.buildReview.sha256);
  const review = JSON.parse(reviewBytes.toString("utf8"));
  // The successor binds its own build record, not the frozen V108 one.
  assert.notEqual(proof.buildReview.path,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v108-build-review.json");
  assert.equal(review.schemaVersion, "navia-hpreview-v108-build-review/v1");
  assert.equal(review.independent, true);
  assert.equal(review.result, "OFFLINE_BUILD_READY");
  assert.equal(review.liveActions, false);
  const build = review.build;
  const reproduction = build.rebuildReproduction;
  assert.equal(typeof reproduction.command, "string");
  assert.ok(reproduction.command.length > 0);
  assert.equal(reproduction.reproduced, true);
  assert.equal(reproduction.rebuiltFileCount, build.extensionFileCount);
  assert.equal(reproduction.rebuiltManifestSha256, build.extensionManifestSha256);
  assert.equal(reproduction.rebuiltBackgroundJsSha256, build.backgroundJsSha256);
  assert.equal(proof.extensionFileCount, build.extensionFileCount);
  assert.equal(proof.extensionManifestSha256, build.extensionManifestSha256);
  assert.equal(proof.backgroundJsSha256, build.backgroundJsSha256);
  // Every reviewed source is pinned at the bytes it has right now.
  for (const [relative, pin] of Object.entries(review.sourcePins)) {
    assert.equal(sha(readFileSync(path.join(root, relative))), pin, relative);
  }
  // A proof that drops the build review reference, or states a malformed one,
  // is refused by the reader.
  const basis = readClosedV108PreviewBasis(V108_CLOSEOUT, read);
  const legacyReview = { build: basis.buildReview.build, sourcePins: basis.buildReview.sourcePins };
  const without = { ...proof };
  delete without.buildReview;
  const withoutBytes = Buffer.from(JSON.stringify(without));
  const withoutRead = binding => binding.path === V108_SNAPSHOT_PIN_PROOF_PATH ? withoutBytes : read(binding);
  assert.equal(readV108SnapshotPinProof({ path: V108_SNAPSHOT_PIN_PROOF_PATH, sha256: sha(withoutBytes) },
    withoutRead, legacyReview, V108_SCOPE), null);
  const malformedBytes = Buffer.from(JSON.stringify({ ...proof, buildReview: { path: proof.buildReview.path } }));
  const malformedRead = binding => binding.path === V108_SNAPSHOT_PIN_PROOF_PATH ? malformedBytes : read(binding);
  assert.equal(readV108SnapshotPinProof({ path: V108_SNAPSHOT_PIN_PROOF_PATH, sha256: sha(malformedBytes) },
    malformedRead, legacyReview, V108_SCOPE), null);
});

test("ordinal 45 reads every executable freeze source within its bound", () => {
  const root = path.resolve(fileURLToPath(import.meta.url), "../../../..");
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const freeze = JSON.parse(readFileSync(path.join(root,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-11-r108.json"),
    "utf8"));
  const paths = Object.keys(freeze.sourcePins);
  assert.equal(paths.length, 64);
  // The ordinal-45 reader must admit every path of the executable closure at
  // its current bytes. A cap that silently regressed for this ordinal would
  // only fail at the live standing-local gate, where the read error is
  // swallowed into a null basis and the reported cause is unrelated.
  for (const relative of paths) {
    const bytes = readFileSync(path.join(root, relative));
    assert.doesNotThrow(
      () => readMountedStandingBytes({ path: relative, sha256: sha(bytes) }, root, { ordinal: 45 }),
      relative);
  }
});

for (const ordinal of [36, 37, 38, 39]) test(`ordinal ${ordinal} local reader bounds the oversized reviewed test by its exact path`, t => {
  const root = mkdtempSync("/tmp/navia-v99-reviewed-test-pin-");
  t.after(() => rmSync(root, { recursive: true }));
  // The sample is the reviewed test path at its EXACT legacy bound. The
  // successor generation reads the live file under its OWN bound, and the
  // bound of these four ordinals is not changed by that growth.
  const bytes = Buffer.alloc(320 * 1024, 0x62);
  assert.ok(bytes.length > 64 * 1024 && bytes.length <= 320 * 1024);
  const sha = value => createHash("sha256").update(value).digest("hex");
  const unlisted = "scripts/stage_b_b5_3/test/unlisted/bounded_human_preview_operation.node-test.mjs";
  for (const relative of [ordinal36ReviewedTest, unlisted]) {
    const filename = path.join(root, relative);
    mkdirSync(path.dirname(filename), { recursive: true });
    writeFileSync(filename, bytes);
  }
  const read = (relative, sha256 = sha(bytes)) => readMountedStandingBytes({ path: relative, sha256 }, root, { ordinal });
  assert.deepEqual(read(ordinal36ReviewedTest), bytes);
  assert.throws(() => read(unlisted));
  assert.throws(() => read(ordinal36ReviewedTest, digest("f")));
  const oversized = Buffer.alloc(320 * 1024 + 1, 0x61);
  writeFileSync(path.join(root, ordinal36ReviewedTest), oversized);
  assert.throws(() => read(ordinal36ReviewedTest, sha(oversized)));
  assert.deepEqual(readMountedStandingBytes({ path: ordinal36ReviewedTest, sha256: sha(oversized) }, root), oversized);
});

test("ordinal 36 verifies the immutable V99 v1 finish refusal and unchanged disposal cutoff", () => {
  const basis = readClosedV99PreviewBasis(V99_PREVIOUS.closeout, readMountedStandingBytes);
  assert.ok(basis);
  assert.equal(basis.preparedAtMs, Date.parse("2026-12-10T06:37:46.976Z"));
  assert.equal(basis.finishedAtMs, Date.parse("2026-12-10T06:38:01.422Z"));
  const op = ordinal => ({ standingAttempt: { ordinal } });
  assert.equal(isV99Successor(op(36)), true);
  assert.equal(isV99Successor(op("36")), false);
  assert.equal(isV99Successor(basis.prior), false);
  assert.equal(isMountedStandingSuccessor(op(36)), true);
  assert.equal(isMountedStandingSuccessor(op(46)), false);
  assert.deepEqual(mountedStandingPrevious(op(36)), V99_PREVIOUS);
  for (const role of ["graphRefusal", "graphManifest", "terminalManifest", "controller", "browserObserver"]) {
    assert.equal(readClosedV99PreviewBasis(V99_PREVIOUS.closeout, pin => pin.path === V99_PREVIOUS[role].path
      ? Buffer.from("tampered") : readMountedStandingBytes(pin)), null, role);
  }
});

test("ordinal 37 binds the consumed V100 controller and local proof without a product terminal", () => {
  const reads = [];
  const basis = readClosedV100PreviewBasis(V100_PREVIOUS.closeout, pin => {
    reads.push(pin.path);
    return readMountedStandingBytes(pin, undefined, { ordinal: 37 });
  });
  assert.ok(basis);
  assert.equal(basis.preparedAtMs, Date.parse("2026-12-10T08:58:05.535Z"));
  assert.equal(basis.finishedAtMs, Date.parse("2026-12-10T09:01:30.594Z"));
  assert.equal(reads.some(path => path.endsWith("/preview-terminal.json")), false);
  const operation = { standingAttempt: { ordinal: 37 } };
  assert.equal(isMountedStandingSuccessor(operation), true);
  assert.deepEqual(mountedStandingPrevious(operation), V100_PREVIOUS);
  assert.equal(readClosedV100PreviewBasis(V99_PREVIOUS.closeout, readMountedStandingBytes), null);
  for (const key of ["controller", "localQualification", "browserObserver"]) {
    assert.equal(readClosedV100PreviewBasis(V100_PREVIOUS.closeout, pin => pin.path === V100_PREVIOUS[key].path
      ? Buffer.from("tampered") : readMountedStandingBytes(pin)), null, key);
  }
});

test("ordinal 38 verifies the consumed V101 public terminal independently of the controller claim", () => {
  const read = pin => readMountedStandingBytes(pin, undefined, { ordinal: 38 });
  const reads = [];
  const basis = readClosedV101PreviewBasis(V101_PREVIOUS.closeout, pin => {
    reads.push(pin.path);
    return read(pin);
  });
  assert.ok(basis);
  assert.equal(basis.prior.runId, "gc-b6b-20261210T093139Z");
  assert.equal(basis.finishedAtMs, Date.parse("2026-12-10T09:36:31.469Z"));
  assert.equal(JSON.parse(read(V101_PREVIOUS.controller)).productTerminal, false);
  assert.equal(JSON.parse(read(V101_PREVIOUS.closeout)).actual.publicProductTerminalRecordPresent, true);
  const op = ordinal => ({ standingAttempt: { ordinal } });
  assert.equal(isV101Successor(op(38)), true);
  assert.equal(isV101Successor(op("38")), false);
  assert.equal(isV101Successor(basis.prior), false);
  assert.equal(isMountedStandingSuccessor(op(38)), true);
  assert.deepEqual(mountedStandingPrevious(op(38)), V101_PREVIOUS);
  assert.equal(readClosedV101PreviewBasis(V100_PREVIOUS.closeout, read), null);
  for (const [role, ref] of Object.entries(V101_PREVIOUS)) {
    assert.ok(reads.includes(ref.path), role);
    assert.equal(readClosedV101PreviewBasis(V101_PREVIOUS.closeout, pin => pin.path === ref.path
      ? Buffer.concat([read(pin), Buffer.from("\n")]) : read(pin)), null, role);
  }
});

test("ordinal 39 binds V102 cancellation, terminal and controller to the same consumed run", () => {
  const read = pin => readMountedStandingBytes(pin, undefined, { ordinal: 39 });
  const reads = new Set();
  const basis = readClosedV102PreviewBasis(V102_PREVIOUS.closeout, pin => {
    reads.add(pin.path);
    return read(pin);
  });
  assert.ok(basis);
  assert.equal(basis.prior.runId, "gc-b6b-20261210T105215Z");
  assert.equal(basis.prior.standingAttempt.ordinal, 38);
  assert.equal(isV102Successor(basis.prior), false);
  const operation = { standingAttempt: { ordinal: 39 } };
  assert.equal(isV102Successor(operation), true);
  assert.deepEqual(mountedStandingPrevious(operation), V102_PREVIOUS);
  assert.equal(readClosedV102PreviewBasis(V101_PREVIOUS.closeout, read), null);
  for (const [role, pin] of Object.entries(V102_PREVIOUS)) {
    assert.ok(reads.has(pin.path), role);
    assert.equal(readClosedV102PreviewBasis(V102_PREVIOUS.closeout, current => current.path === pin.path
      ? Buffer.concat([read(current), Buffer.from("\n")]) : read(current)), null, role);
  }
});

test("ordinal 40 uses the immutable V103 secondary no-go as its predecessor", () => {
  const read = ref => readMountedStandingBytes(ref, undefined, { ordinal: 40 });
  const basis = readClosedV103PreviewBasis(V103_PREVIOUS.closeout, read);
  assert.ok(basis);
  assert.equal(basis.prior.standingAttempt.ordinal, 39);
  const operation = { standingAttempt: { ordinal: 40 } };
  assert.equal(isMountedStandingSuccessor(operation), true);
  assert.equal(isMountedStandingSuccessor({ standingAttempt: { ordinal: "40" } }), false);
  assert.deepEqual(mountedStandingPrevious(operation), V103_PREVIOUS);
  assert.equal(readClosedV103PreviewBasis(V102_PREVIOUS.closeout, read), null);
  for (const [role, ref] of Object.entries(V103_PREVIOUS)) {
    assert.equal(readClosedV103PreviewBasis(V103_PREVIOUS.closeout,
      pin => pin.path === ref.path ? Buffer.concat([read(pin), Buffer.from("\n")]) : read(pin)), null, role);
  }
});

for (const ordinal of [37, 38, 39, 40, 41, 42]) test(`ordinal ${ordinal} local successor requires exact proof, the inherited strict receipt and a fresh identity`, () => {
  const postV101 = ordinal === 38;
  const postV102 = ordinal === 39;
  const postV103 = ordinal === 40;
  const postV104 = ordinal === 41;
  const postV105 = ordinal === 42;
  const version = postV105 ? "v105" : postV104 ? "v104" : postV103 ? "v103" : postV102 ? "v102" : postV101 ? "v101" : "v100";
  const candidate = postV105 ? "v106" : postV104 ? "v105" : postV103 ? "v104" : postV102 ? "v103" : postV101 ? "v102" : "v101";
  const previous = postV105 || postV104 ? V104_PREVIOUS : postV103 ? V103_PREVIOUS : postV102 ? V102_PREVIOUS : postV101 ? V101_PREVIOUS : V100_PREVIOUS;
  const scopeRef = postV105 ? V105_SCOPE : postV104 ? V104_SCOPE : postV103 ? V103_SCOPE : postV102 ? V102_SCOPE : postV101 ? V101_SCOPE : V100_SCOPE;
  const proofPath = postV105 ? V105_SNAPSHOT_PIN_PROOF_PATH : postV104 ? V104_SNAPSHOT_PIN_PROOF_PATH : postV103 ? V103_SNAPSHOT_PIN_PROOF_PATH : postV102 ? V102_SNAPSHOT_PIN_PROOF_PATH : postV101 ? V101_SNAPSHOT_PIN_PROOF_PATH : V100_SNAPSHOT_PIN_PROOF_PATH;
  const files = new Map();
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const put = (path, record) => {
    const bytes = Buffer.from(JSON.stringify(record));
    const sha256 = sha(bytes);
    files.set(`${path}:${sha256}`, bytes);
    return { path, sha256 };
  };
  const read = pin => files.get(`${pin.path}:${pin.sha256}`) ?? readMountedStandingBytes(pin, undefined, { ordinal });
  const historical = (postV105 || postV104 ? readClosedV104PreviewBasis : postV103 ? readClosedV103PreviewBasis : postV102 ? readClosedV102PreviewBasis : postV101 ? readClosedV101PreviewBasis : readClosedV100PreviewBasis)(previous.closeout, read);
  const { prior } = historical;
  const scope = JSON.parse(read(scopeRef));
  const paths = postV105 ? [...new Set([...Object.keys(JSON.parse(readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v105-build-review.json")).sourcePins),
    ...Object.keys(scope.baselineSourcePins)])]
    : postV104 ? [...new Set([...Object.keys(JSON.parse(readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v104-build-review-r2.json")).sourcePins),
    ...Object.keys(JSON.parse(read(scope.reviewedOfflineResult)).acceptedSources), ...Object.keys(scope.baselineSourcePins)])]
    : postV103 ? [...new Set([...Object.keys(JSON.parse(readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v103-build-review.json")).sourcePins),
    ...Object.keys(JSON.parse(read(scope.reviewedOfflineResult)).acceptedSources), ...Object.keys(scope.baselineSourcePins)])]
    : postV102 ? [...new Set([...Object.keys(JSON.parse(readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v102-build-review.json")).sourcePins),
    ...Object.keys(scope.baselineSourcePins)])] : [...new Set([...JSON.parse(read(V97_SCOPE)).sourceReviewPaths,
    "scripts/stage_b_b5_3/test/human_preview.node-test.mjs", ...Object.keys(JSON.parse(read(V99_SCOPE)).baselineSourcePins),
    ...Object.keys(JSON.parse(read(V100_SCOPE)).baselineSourcePins), ...Object.keys(scope.baselineSourcePins)])];
  if (!postV102 && !postV103 && !postV104 && !postV105) assert.equal(paths.length, 26);
  // Historical fixtures model reviewed bytes, not current file sizes.
  // The current successor exercises the real ordinal-42 bounded reader.
  const sourcePins = Object.fromEntries(paths.map(path => {
    const bytes = readFileSync(path);
    const sha256 = sha(bytes);
    if (!postV105) files.set(`${path}:${sha256}`, bytes);
    return [path, sha256];
  }));
  const strict = prior.strictGraphRouting.qualification;
  const build = Object.fromEntries(["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256", "buildMount"]
    .map(key => [key, structuredClone(prior.sourceBuildBinding[key])]));
  build.buildMount.directoryIdentity.ino += 1;
  const reviewedBuild = { schemaVersion: `navia-hpreview-${version}-build-review/v1`, scope: scopeRef,
    independent: true, reviewerAgentId: "fixture", result: "OFFLINE_BUILD_READY", liveActions: false, sourcePins, build };
  const reviewPath = `fixture-${candidate}-build-review.json`;
  const buildReview = put(reviewPath, reviewedBuild);
  const target = (time, latest, stop, cleanup, drop) => {
    const date = postV103 || postV104 || postV105 ? "2026-12-11" : "2026-12-10";
    const runId = `gc-b6b-${date.replaceAll("-", "")}T${time}00Z`;
    return { runId, authorizationId: runId.replace("gc-b6b-", "authorization-hpreview-c3b-"), rootBasename: v79FreshRootBasename(runId),
      latestStartUtc: `${date}T${latest}:00Z`, sessionStopUtc: `${date}T${stop}:00Z`,
      cleanupByUtc: `${date}T${cleanup}:00Z`, deleteByUtc: `${date}T${drop}:00Z` };
  };
  const local = postV105 ? target("0700", "07:02", "07:03", "07:04", "07:05")
    : postV104 ? target("0600", "06:02", "06:03", "06:04", "06:05")
    : postV103 ? target("0500", "05:02", "05:03", "05:04", "05:05")
    : postV102 ? target("1100", "11:02", "11:03", "11:04", "11:05")
    : postV101 ? target("0940", "09:42", "09:43", "09:44", "09:45")
    : target("0910", "09:12", "09:13", "09:14", "09:15");
  const dual = postV105 ? target("0706", "07:08", "07:20", "07:22", "07:24")
    : postV104 ? target("0606", "06:08", "06:20", "06:22", "06:24")
    : postV103 ? target("0506", "05:08", "05:20", "05:22", "05:24")
    : postV102 ? target("1106", "11:08", "11:20", "11:22", "11:24")
    : postV101 ? target("0946", "09:48", "10:00", "10:02", "10:04")
    : target("0916", "09:18", "09:30", "09:32", "09:34");
  const spec = { schemaVersion: `navia-hpreview-${version}-successor-intent/v1`, previous, buildReview, local, dual,
    ...(postV105 ? { localOnlyCloseout: scope.localOnlyCloseout } : {}) };
  const { schemaVersion, approvalSha256, ...oldDecision } = JSON.parse(read(prior.authoritySpend.envelope));
  const snapshot = { schemaVersion: `navia-hpreview-${candidate}-execution-pin-proof/v1`, approvalSha256: scopeRef.sha256,
    executionPinsSha256: digest("b"), reviewOnlyTestSha256: sourcePins[V100_REVIEW_ONLY_TEST],
    extensionManifestSha256: build.extensionManifestSha256, backgroundJsSha256: build.backgroundJsSha256,
    sourcePinCount: postV105 || postV104 ? 64 : 62, extensionFileCount: build.extensionFileCount, contractFileCount: 39, closureUnresolved: 0,
    positiveAccepted: true, negativeRejected: true, strictRuntimeLoadVerified: true, temporarySnapshotRemoved: true, liveActions: false };
  const proof = put(proofPath, snapshot);
  const control = JSON.parse(readFileSync("docs/active/project/design/v3-execution-control.json"));
  const admit = ({ proofRef = proof, strictRef = strict, intent = spec, controlDelta = {}, decisionDelta = {}, readRef = read } = {}) => {
    const admission = put(`fixture-${candidate}-intent.json`, intent);
    const decision = { ...oldDecision, decisionId: `decision_${admission.sha256.slice(0, 32)}`,
      notBeforeUtc: postV105 ? "2026-12-11T06:59:00Z" : postV104 ? "2026-12-11T05:59:00Z" : postV103 ? "2026-12-11T04:59:00Z" : postV102 ? "2026-12-10T10:59:00Z" : postV101 ? "2026-12-10T09:39:00Z" : "2026-12-10T09:09:00Z",
      expiresAtUtc: dual.deleteByUtc, ...decisionDelta };
    const approval = put(`fixture-${candidate}-approval.json`, { ...decision, schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved" });
    const envelope = put(`fixture-${candidate}-envelope.json`, { ...decision, schemaVersion, approvalSha256: approval.sha256 });
    return readV79Successor({ control: { ...control, [`${version}PreviewCloseout`]: previous.closeout,
      v99StrictQualification: strictRef, [`${version}SnapshotPinProof`]: proofRef,
      ...(postV101 ? { postV101ConditionalApproval: scopeRef, postV101OfflineResult: scope.reviewedOfflineResult } : {}),
      ...(postV103 ? { postV103AdmissionApproval: scopeRef, postV103SecondaryOfflineResult: scope.reviewedOfflineResult } : {}),
      ...(postV104 ? { postV104AdmissionApproval: scopeRef, postV104QualificationOfflineResult: scope.reviewedOfflineResult } : {}),
      ...(postV105 ? { postV105AdmissionApproval: scopeRef, v105LocalOnlyCloseout: scope.localOnlyCloseout } : {}),
      ...controlDelta }, admission, authority: { approval, envelope }, read: readRef, postV100: ordinal === 37, postV101, postV102, postV103, postV104, postV105 });
  };
  const successor = admit();
  if (sourcePins[V99_STRICT_SOURCE] !== JSON.parse(read(strict)).sourceSha256) {
    // A current prompt revision cannot impersonate the historical request.
    assert.equal(successor, null);
    return;
  }
  if (postV101) {
    const accepted = JSON.parse(read(scope.reviewedOfflineResult)).acceptedSourcePins;
    const preserved = ["scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs",
      "scripts/stage_b_b5_3/test/human_preview.node-test.mjs"];
    if (preserved.some(path => sourcePins[path] !== accepted[path])) {
      // Current bytes cannot serve as a positive historical-authority fixture.
      assert.equal(successor, null);
      return;
    }
  }
  if (postV102) {
    const frozen = JSON.parse(readFileSync("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v102-build-review.json")).sourcePins;
    if (Object.entries(frozen).some(([name, pin]) => !Object.hasOwn(scope.baselineSourcePins, name) && sourcePins[name] !== pin)) {
      assert.equal(successor, null);
      return;
    }
  }
  if (postV103) {
    const frozen = JSON.parse(read(scope.reviewedOfflineResult)).acceptedSources;
    if (Object.entries(frozen).some(([name, pin]) => Object.hasOwn(sourcePins, name)
        && !Object.hasOwn(scope.baselineSourcePins, name) && sourcePins[name] !== pin)) {
      assert.equal(successor, null);
      return;
    }
  }
  assert.ok(successor);
  const plan = { ...historical.oldLocal, ...local, sourcePins: { ...historical.oldLocal.sourcePins, ...sourcePins },
    previousCloseoutSha256: postV105 ? scope.localOnlyCloseout.sha256 : previous.controller.sha256, mountBinding: build.buildMount };
  assert.equal(v79LocalPlanMatches(successor, plan), true);
  const { [V100_REVIEW_ONLY_TEST]: omitted, ...withoutReviewOnly } = plan.sourcePins;
  assert.equal(v79LocalPlanMatches(successor, { ...plan, sourcePins: withoutReviewOnly }), false);
  assert.equal(admit({ proofRef: null }), null);
  assert.equal(admit({ strictRef: null }), null);
  assert.equal(admit({ intent: { ...spec, previous: V99_PREVIOUS } }), null);
  assert.equal(admit({ intent: { ...spec, dual: { ...dual, runId: prior.runId } } }), null);
  if (postV105) {
    assert.equal(isV105Successor({ standingAttempt: { ordinal } }), true);
    assert.equal(isV105Successor({ standingAttempt: { ordinal: String(ordinal) } }), false);
    assert.deepEqual(mountedStandingPrevious({ standingAttempt: { ordinal } }), previous);
    for (const key of ["postV105AdmissionApproval", "v105LocalOnlyCloseout", "v105SnapshotPinProof"]) {
      assert.equal(admit({ controlDelta: { [key]: null } }), null, key);
    }
  }
  if (postV104) {
    const operation = { standingAttempt: { ordinal } };
    assert.equal(isV104Successor(operation), true);
    assert.equal(isV104Successor({ standingAttempt: { ordinal: String(ordinal) } }), false);
    assert.equal(isMountedStandingSuccessor(operation), true);
    assert.deepEqual(mountedStandingPrevious(operation), previous);
    for (const key of ["postV104AdmissionApproval", "postV104QualificationOfflineResult", "v104PreviewCloseout"]) {
      assert.equal(admit({ controlDelta: { [key]: null } }), null, key);
    }
    const priorCloseout = JSON.parse(read(previous.closeout));
    for (const pin of [priorCloseout.order6Refusal, priorCloseout.order6RefusalManifest]) {
      assert.ok(pin);
      assert.equal(readClosedV104PreviewBasis(previous.closeout, ref => ref.path === pin.path
        ? Buffer.from("drifted historical refusal proof") : read(ref)), null);
    }
  }
  if (postV102 || postV103) {
    for (const key of postV103 ? ["postV103AdmissionApproval", "postV103SecondaryOfflineResult", "v103PreviewCloseout"]
      : ["postV102ObservedApproval", "postV102CausalResult", "v102PreviewCloseout"]) {
      assert.equal(admit({ controlDelta: { [key]: null } }), null, key);
    }
    assert.equal(admit({ decisionDelta: { allowedEffects: {} } }), null);
    assert.equal(admit({ intent: { ...spec, buildReview: scopeRef } }), null);
    for (const change of [{ extensionFileCount: build.extensionFileCount + 1 },
      { extensionManifestSha256: digest("e") }, { backgroundJsSha256: digest("f") }]) {
      const changedBuild = put(reviewPath, { ...reviewedBuild, build: { ...build, ...change } });
      const changedProof = put(proofPath, { ...snapshot, ...change });
      assert.equal(admit({ intent: { ...spec, buildReview: changedBuild }, proofRef: changedProof }), null);
    }
  }
  for (const change of [{ liveActions: true }, { closureUnresolved: 1 }, { negativeRejected: false },
    { strictRuntimeLoadVerified: false }, { temporarySnapshotRemoved: false }, { positiveAccepted: false },
    { approvalSha256: V99_SCOPE.sha256 }, { extensionFileCount: build.extensionFileCount + 1 },
    { backgroundJsSha256: digest("f") }, { reviewOnlyTestSha256: digest("f") }]) {
    assert.equal(admit({ proofRef: put(proofPath, { ...snapshot, ...change }) }), null);
  }
  if (postV101) {
    const [changedOwner] = Object.keys(scope.baselineSourcePins);
    const { [changedOwner]: omitted, ...missing } = sourcePins;
    for (const change of [{ independent: false }, { liveActions: true }, { scope: V100_SCOPE },
      { sourcePins: missing }, { sourcePins: { ...sourcePins, "unexpected.mjs": digest("a") } }]) {
      assert.equal(admit({ intent: { ...spec, buildReview: put(reviewPath, { ...reviewedBuild, ...change }) } }), null);
    }
    assert.equal(admit({ readRef: pin => pin.path === changedOwner ? Buffer.from("drifted current source") : read(pin) }), null);
    const offlineOwner = "scripts/stage_b_b5_3/lib/human_preview.mjs";
    const changedBytes = Buffer.from("changed after offline review");
    const changedSha = sha(changedBytes);
    const changedReview = put(reviewPath, { ...reviewedBuild, sourcePins: { ...sourcePins, [offlineOwner]: changedSha } });
    assert.equal(admit({ intent: { ...spec, buildReview: changedReview },
      readRef: pin => pin.path === offlineOwner && pin.sha256 === changedSha ? changedBytes : read(pin) }), null);
    for (const key of ["postV101ConditionalApproval", "postV101OfflineResult", "v101PreviewCloseout"]) {
      assert.equal(admit({ controlDelta: { [key]: null } }), null, key);
    }
    assert.equal(admit({ proofRef: put(V100_SNAPSHOT_PIN_PROOF_PATH, snapshot) }), null);
    assert.equal(admit({ proofRef: put(proofPath, { ...snapshot, schemaVersion: "navia-hpreview-v101-execution-pin-proof/v1" }) }), null);
    assert.equal(admit({ intent: { ...spec, previous: V100_PREVIOUS } }), null);
    assert.equal(admit({ intent: { ...spec, local: target("0935", "09:42", "09:43", "09:44", "09:45") } }), null);
    assert.equal(admit({ decisionDelta: { notBeforeUtc: "2026-12-10T09:36:00Z" } }), null);
  }
});

test("ordinal 36 qualification requires a fresh exact synthetic receipt and the local serializer pin", () => {
  const files = new Map();
  const put = (path, record) => {
    const bytes = Buffer.isBuffer(record) ? record : Buffer.from(JSON.stringify(record));
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    files.set(path, { sha256, bytes });
    return { path, sha256 };
  };
  // The local serializer pin is the LIVE reviewed test file. It outgrew the
  // legacy ordinal-36 bound, so it is read under the successor's OWN bound;
  // the legacy bound of these four ordinals is proved by the dedicated bound
  // test above and is not changed by that growth.
  const read = pin => pin.path !== ordinal36ReviewedTest && files.get(pin.path)?.sha256 === pin.sha256
    ? files.get(pin.path).bytes : readMountedStandingBytes(pin, undefined,
      { ordinal: pin.path === ordinal36ReviewedTest ? 45 : 36 });
  const historical = readClosedV99PreviewBasis(V99_PREVIOUS.closeout, read);
  const prior = historical.prior;
  const paths = [...new Set([...JSON.parse(read(V97_SCOPE)).sourceReviewPaths, "scripts/stage_b_b5_3/test/human_preview.node-test.mjs",
    ...Object.keys(JSON.parse(read(V99_SCOPE)).baselineSourcePins)])];
  assert.equal(paths.length, 26);
  const sourcePins = Object.fromEntries(paths.map(path => [path, put(path, path === V99_STRICT_SOURCE
    ? Buffer.from("synthetic reviewed serializer") : readFileSync(path)).sha256]));
  const operationId = "hpreview-post-v99-strict-synthetic-20261210T064900Z";
  const syntheticPath = `docs/active/project/evidence/v3_media_companion/v3-completion/${operationId}/qualification.json`;
  const receipt = { schemaVersion: "navia-hpreview-post-v99-strict-qualification/v1", endpoint: "https://api.deepseek.com/beta/chat/completions",
    operationId, planSha256: digest("b"), reviewSha256: digest("c"), attemptAdmitted: true, ownedRootRemoved: true,
    model: "deepseek-flash", requestSha256: digest("a"), requestBytes: 7256, sourceSha256: sourcePins[V99_STRICT_SOURCE],
    approvalSha256: V99_SCOPE.sha256, thinkingDisabled: true, syntheticOnly: true, httpDispatches: 1, adapterHttpAttempts: 1,
    upstreamHttpStatus: 200, toolAccepted: true, projectedSchemaAccepted: true, localSchemaAndEvidenceAccepted: true,
    transportClosed: true, qualified: true, rawResponsePersisted: false, productionStateChanged: false, finishedAtUtc: "2026-12-10T06:50:00Z" };
  const build = { extensionFileCount: prior.sourceBuildBinding.extensionFileCount,
    extensionManifestSha256: prior.sourceBuildBinding.extensionManifestSha256, backgroundJsSha256: prior.sourceBuildBinding.backgroundJsSha256,
    buildMount: structuredClone(prior.sourceBuildBinding.buildMount) };
  build.buildMount.directoryIdentity.ino += 1;
  const buildReview = put("fixture-review.json", { schemaVersion: "navia-hpreview-v99-build-review/v1", scope: V99_SCOPE,
    independent: true, reviewerAgentId: "fixture", result: "OFFLINE_BUILD_READY", liveActions: false, sourcePins, build });
  const target = (time, latest, stop, cleanup, drop) => {
    const runId = `gc-b6b-20261210T${time}00Z`;
    return { runId, authorizationId: runId.replace("gc-b6b-", "authorization-hpreview-c3b-"), rootBasename: v79FreshRootBasename(runId),
      latestStartUtc: `2026-12-10T${latest}:00Z`, sessionStopUtc: `2026-12-10T${stop}:00Z`,
      cleanupByUtc: `2026-12-10T${cleanup}:00Z`, deleteByUtc: `2026-12-10T${drop}:00Z` };
  };
  const local = target("0700", "07:02", "07:03", "07:04", "07:05");
  const dual = target("0706", "07:08", "07:20", "07:22", "07:24");
  const admission = put("fixture-intent.json", { schemaVersion: "navia-hpreview-v99-successor-intent/v1", previous: V99_PREVIOUS, buildReview, local, dual });
  const old = JSON.parse(read(prior.authoritySpend.envelope));
  const { schemaVersion, approvalSha256, ...decision } = old;
  Object.assign(decision, { decisionId: `decision_${admission.sha256.slice(0, 32)}`,
    notBeforeUtc: "2026-12-10T06:59:00Z", expiresAtUtc: "2026-12-10T07:24:00Z" });
  const approval = put("fixture-approval.json", { ...decision, schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved" });
  const envelope = put("fixture-envelope.json", { ...decision, schemaVersion, approvalSha256: approval.sha256 });
  const control = JSON.parse(readFileSync("docs/active/project/design/v3-execution-control.json"));
  const admit = binding => readV79Successor({ control: { ...control, v99StrictQualification: binding },
    admission, authority: { approval, envelope }, read, postV99: true });
  const qualified = put(syntheticPath, receipt);
  assert.equal(readV99StrictQualification(qualified, read).sourceSha256, sourcePins[V99_STRICT_SOURCE]);
  const successor = admit(qualified);
  assert.ok(successor);
  const plan = { ...historical.oldLocal, ...local, sourcePins: { ...historical.oldLocal.sourcePins, ...sourcePins },
    previousCloseoutSha256: V99_PREVIOUS.controller.sha256, mountBinding: build.buildMount };
  assert.equal(v79LocalPlanMatches(successor, plan), true);
  assert.equal(v79LocalPlanMatches(successor, { ...plan, sourcePins: { ...plan.sourcePins, [V99_STRICT_SOURCE]: digest("f") } }), false);
  assert.equal(admit(null), null);
  for (const change of [{ sourceSha256: digest("f") }, { thinkingDisabled: false }, { adapterHttpAttempts: 2 },
    { transportClosed: false }, { finishedAtUtc: local.latestStartUtc }, { finishedAtUtc: "2026-12-10T06:37:00Z" },
    { approvalSha256: digest("f") }, { rawResponsePersisted: true }, { rawResponse: "must not persist" },
    { operationId: "foreign" }, { planSha256: undefined }, { reviewSha256: "foreign" },
    { ownedRootRemoved: false }, { attemptAdmitted: false }]) {
    assert.equal(admit(put(syntheticPath, { ...receipt, ...change })), null);
  }
});

test("ordinal 36 through 40 lineage cannot reuse a prior slot or consume twice", t => {
  const store = mkdtempSync("/tmp/navia-v99-lineage-test-");
  t.after(() => rmSync(store, { recursive: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const intent = { effect: "localQualification", planSha256: digest("a"), deleteByUtc: "2026-12-10T07:24:00Z" };
  const record = { store, storeIdentity, planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc };
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV98: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV99: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV99: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV99: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV99: true }), false);
  assert.equal(v80LocalLineageMatches({ ...record, postV100: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV100: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV100: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV100: true }), false);
  assert.equal(v80LocalLineageMatches({ ...record, postV101: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV101: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV101: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, planSha256: digest("b"), postV101: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV101: true }), false);
  assert.equal(v80LocalLineageMatches({ ...record, postV102: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV102: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV102: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV102: true }), false);
  assert.equal(v80LocalLineageMatches({ ...record, postV103: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV103: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV103: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV103: true }), false);
});

test("local observer binds a startup identity to ready and latches a startup refusal", () => {
  const main = { pid: 42, startTicks: "123", argvSha256: digest("a") };
  let calls = 0;
  const good = createLocalBrowserObserver({ runnerPid: 1, expectedExecutableSha256: digest("b"),
    observe({ runnerPid, expectedMain }) {
      assert.equal(runnerPid, 1);
      assert.equal(expectedMain, ++calls === 1 ? null : main);
      return { valid: true, observed: true, main };
    } });
  good.sample("startup");
  good.sample("startup");
  good.sample("ready");
  assert.equal(calls, 2);
  assert.deepEqual(good.result(), { phase: "complete", outcome: "verified", failureCode: null });
  const bad = createLocalBrowserObserver({ observe({ onIdentityRefusal }) {
    onIdentityRefusal("multiple_main_candidates");
    return { observed: true, valid: false };
  } });
  bad.sample("startup");
  bad.sample("ready");
  assert.deepEqual(bad.result(), { phase: "startup", outcome: "refused", failureCode: "multiple_main_candidates" });
  const noStart = createLocalBrowserObserver({ observe() { assert.fail("cannot skip startup proof"); } });
  noStart.sample("ready");
  assert.equal(noStart.result().failureCode, "startup_not_seen");
});

test("fast browser launch cannot be backfilled as startup observation after it resolves", async () => {
  const observer = createLocalBrowserObserver({ observe() { assert.fail("no launch-pending sample"); } });
  let cancelled = false;
  assert.equal(await observeLocalBrowserLaunch(async () => "launched", observer, {
    schedule: () => 1,
    cancel: token => { assert.equal(token, 1); cancelled = true; },
  }), "launched");
  assert.equal(cancelled, true);
  observer.sample("ready");
  assert.deepEqual(observer.result(), { phase: "ready", outcome: "refused", failureCode: "startup_not_seen" });
});

for (const pin of [V80_SCOPE, V81_SCOPE, V84_SCOPE, V85_SCOPE, V86_SCOPE, V87_SCOPE, V88_SCOPE, V89_SCOPE, V90_SCOPE, V91_SCOPE, V92_SCOPE, V93_SCOPE, V94_SCOPE, V95_SCOPE, V96_SCOPE]) test(`qualifier reads pinned sources of ${pin.path.split("/").at(-1)}`, () => {
  const scope = JSON.parse(readMountedStandingBytes(pin));
  for (const path of Object.keys(scope.proposedBaselinePins)) {
    const bytes = readFileSync(path);
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    assert.deepEqual(readMountedStandingBytes({ path, sha256 }), bytes);
    assert.throws(() => readMountedStandingBytes({ path, sha256: digest("f") }));
  }
});

test("post-V96 verifies the pinned graph refusal and selects ordinal 33 only", () => {
  const basis = readClosedV96PreviewBasis(V96_PREVIOUS.closeout, readMountedStandingBytes);
  assert.ok(basis);
  assert.equal(isV95Successor(basis.prior), true);
  assert.equal(isV96Successor(basis.prior), false);
  const successor = { standingAttempt: { ordinal: 33 } };
  assert.equal(isV96Successor(successor), true);
  assert.equal(isMountedStandingSuccessor(successor), true);
  assert.deepEqual(mountedStandingPrevious(successor), V96_PREVIOUS);
  assert.equal(isV96Successor({ standingAttempt: { ordinal: "33" } }), false);
  assert.equal(readClosedV96PreviewBasis({ ...V96_PREVIOUS.closeout, sha256: digest("f") }, readMountedStandingBytes), null);
  for (const key of ["graphRefusal", "graphManifest", "terminalManifest", "browserObserver"]) {
    assert.equal(readClosedV96PreviewBasis(V96_PREVIOUS.closeout, pin => pin.path === V96_PREVIOUS[key].path
      ? Buffer.from("changed") : readMountedStandingBytes(pin)), null, key);
  }
});

test("post-V96 lineage is separate from the V96 predecessor debit and cannot be replayed", t => {
  const store = mkdtempSync("/tmp/navia-v96-lineage-test-");
  t.after(() => rmSync(store, { recursive: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const intent = { effect: "localQualification", planSha256: digest("a"), deleteByUtc: "2026-12-09T15:00:00Z" };
  const record = { store, storeIdentity, planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc };
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV95: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV96: true }), false);
  const next = { ...intent, planSha256: digest("b") };
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent: next, postV96: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, postV95: true }), true);
  assert.equal(v80LocalLineageMatches({ ...record, planSha256: next.planSha256, postV96: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV96: true }), false);
});

test("post-V80 lineage stays spent even when a different decision and plan are presented", t => {
  const store = mkdtempSync("/tmp/navia-v80-lineage-test-");
  t.after(() => rmSync(store, { recursive: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const intent = { effect: "localQualification", planSha256: digest("a"), deleteByUtc: "2026-12-08T15:00:00Z" };
  const claim = { store, storeIdentity, planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc };
  assert.equal(v80LocalLineageMatches(claim), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent }), true);
  assert.equal(v80LocalLineageMatches(claim), true);
  assert.equal(v80LocalLineageMatches({ ...claim, planSha256: digest("c") }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent: { ...intent, planSha256: digest("b"),
    deleteByUtc: "2026-12-08T16:00:00Z" } }), false);
  assert.equal(v80LocalLineageMatches({ ...claim, postV81: true }), false);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent, postV81: true }), true);
  assert.equal(v80LocalLineageMatches({ ...claim, postV81: true }), true);
  assert.equal(claimV80LocalLineage({ store, storeIdentity, intent: { ...intent, planSha256: digest("d") }, postV81: true }), false);
});

for (const [version, previous, scope] of [[81, V81_PREVIOUS, { postV81: true }], [84, V84_PREVIOUS, { postV84: true }],
  [85, V85_PREVIOUS, { postV85: true }], [86, V86_PREVIOUS, { postV86: true }], [96, V96_PREVIOUS, { postV96: true }],
  [101, V101_PREVIOUS, { postV101: true }]])
test(`post-V${version} dual consumer needs valid local receipt, debit and its own lineage`, t => {
  const store = mkdtempSync("/tmp/navia-v81-lineage-test-");
  t.after(() => rmSync(store, { recursive: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const bytes = record => Buffer.from(JSON.stringify(record));
  const at = minute => `2026-12-09T08:${minute}:00Z`;
  const archived = JSON.parse(readMountedStandingBytes(previous.plan)).previewOperation;
  const localPlan = JSON.parse(readMountedStandingBytes(archived.browserQualification.plan));
  const approval = JSON.parse(readMountedStandingBytes(archived.authoritySpend.approval));
  const envelope = JSON.parse(readMountedStandingBytes(archived.authoritySpend.envelope));
  const decision = { decisionId: `decision_${"e".repeat(32)}`, notBeforeUtc: at("00"), expiresAtUtc: at("26") };
  const approvalBytes = bytes({ ...approval, ...decision }), approvalSha256 = sha(approvalBytes);
  const envelopeBytes = bytes({ ...envelope, ...decision, approvalSha256 }), expectedSha256 = sha(envelopeBytes);
  const references = { approval: { path: "approval.json", sha256: approvalSha256 },
    envelope: { path: "envelope.json", sha256: expectedSha256 } };
  const previousCloseoutSha256 = previous.controller.sha256;
  Object.assign(localPlan, { authority: references, previousCloseoutSha256, runId: "gc-b6b-20261209T080100Z",
    authorizationId: "authorization-hpreview-c3b-20261209T080100Z", latestStartUtc: at("03"),
    sessionStopUtc: at("04"), cleanupByUtc: at("05"), deleteByUtc: at("06") });
  const planBytes = bytes(localPlan), planSha256 = sha(planBytes);
  const reviewBytes = bytes({ schemaVersion: "navia-hpreview-standing-local-review/v1", planSha256,
    result: "IMPLEMENTATION_REVIEW_PASS", independent: true, reviewerAgentId: "synthetic", liveActions: false });
  const started = Date.parse(at("02"));
  const local = { planBytes, planSha256, reviewBytes, reviewSha256: sha(reviewBytes), previousCloseoutSha256,
    previousCloseoutVerified: true, authority: { references, envelopeBytes, expectedSha256, approvalBytes, approvalSha256 } };
  const execution = validateStandingLocalExecution({ ...local, now: started });
  assert.ok(execution);
  assert.ok(claimPreviewAuthorityEnvelope({ ...execution.claim, store, storeIdentity,
    clock: () => started, canStart: () => true }).ok);
  const receiptBytes = bytes({ ...JSON.parse(readMountedStandingBytes(previous.localQualification)),
    runId: localPlan.runId, planSha256, previousCloseoutSha256, envelopeSha256: expectedSha256,
    startedAtUtc: new Date(started).toISOString(), finishedAtUtc: new Date(started + 1000).toISOString() });
  const receiptSha256 = sha(receiptBytes);
  const dualIntent = { ...standingDualIntent(archived, digest("c")), runId: "gc-b6b-20261209T080700Z",
    authorizationId: "authorization-hpreview-c3b-20261209T080700Z", latestStartUtc: at("10"),
    sessionStopUtc: at("23"), cleanupByUtc: at("24"), deleteByUtc: at("25") };
  const input = { local, receiptBytes, receiptSha256, manifestBytes: Buffer.from(`${receiptSha256}  qualification.json\n`),
    dualIntent, dualBinding: { ...localPlan, rootBasename: "nhp-0123456789abcdef" }, store, storeIdentity,
    sourcePinMatches: (relative, sha256) => localPlan.sourcePins[relative] === sha256,
    preparedAtMs: Date.parse(at("07")), now: Date.parse(at("08")) };
  const lineage = { store, storeIdentity, intent: execution.claim.intent };
  const options = { ...scope, deleteByUtc: localPlan.deleteByUtc };
  const finishedAt = started + 1_000;
  const publication = () => standingQualificationReceiptAdmitted({ ...input, finishedAt, clock: () => finishedAt,
    sourceStillBound: () => true, admission: { ...options, postV79: true, execution, planSha256,
      plan: localPlan, cleanup: Date.parse(localPlan.cleanupByUtc), stillBound: () => true } });
  assert.equal(claimV80LocalLineage(lineage), true, "old lineage alone cannot authorize the successor");
  assert.equal(validateMountedStandingLocalProof(input, options), null);
  assert.equal(publication(), false);
  assert.equal(claimV80LocalLineage({ ...lineage, ...scope }), true);
  assert.deepEqual(validateMountedStandingLocalProof(input, options), {
    previousCloseoutSha256: receiptSha256, previousCloseoutVerified: true,
  });
  assert.equal(publication(), true);
  unlinkSync(`${store}/${sha(`hpreview-after-v${version}-local-${previousCloseoutSha256}`)}.attempt`);
  assert.equal(validateMountedStandingLocalProof(input, options), null);
  assert.equal(publication(), false, "lineage lost after worker exit must not publish success");
});

for (const previous of [V79_PREVIOUS, V80_PREVIOUS, V81_PREVIOUS]) test(`mounted watchdog rejects stale qualification for ${previous.plan.path.split("-").at(-2)}`, async () => {
  const local = {
    runId: "gc-b6b-20261208T100000Z", authorizationId: "authorization-hpreview-c3b-20261208T100000Z",
    rootBasename: "nhp-0000000000000001", latestStartUtc: "2026-12-08T10:02:00Z", sessionStopUtc: "2026-12-08T10:03:00Z",
    cleanupByUtc: "2026-12-08T10:04:00Z", deleteByUtc: "2026-12-08T10:05:00Z",
  };
  const build = { extensionManifestSha256: digest("a"), backgroundJsSha256: digest("b"),
    buildMount: { schemaVersion: "navia-hpreview-post-v74-build-mount/v1", directoryIdentity: { dev: 1, ino: 2, uid: 1000 } } };
  const successor = { build, spec: { local }, prior: { browserIdentity: { executableSha256: digest("c") } }, previous };
  const plan = { ...local, slot: 1, effectSlot: 1, mountBinding: build.buildMount,
    extensionManifestSha256: build.extensionManifestSha256, backgroundJsSha256: build.backgroundJsSha256,
    browserIdentity: successor.prior.browserIdentity, previousCloseoutSha256: previous.controller.sha256,
    sourcePins: { [V79_SUCCESSOR_OWNER]: digest("d") } };
  assert.equal(v79LocalPlanMatches(successor, plan), true);
  const now = Date.now();
  for (const mismatch of [
    { slot: 3, effectSlot: 2 },
    { extensionManifestSha256: POST_V74_EXTENSION.extensionManifestSha256 },
    { mountBinding: { ...build.buildMount, directoryIdentity: { dev: 1, ino: 3, uid: 1000 } } },
    { previousCloseoutSha256: previous === V79_PREVIOUS ? V80_PREVIOUS.controller.sha256 : V79_PREVIOUS.controller.sha256 },
  ]) {
    const guard = standingQualificationBoundary({ currentDebit: () => true, stillBound: () => true,
      checkBuild: () => v79LocalPlanMatches(successor, { ...plan, ...mismatch }) });
    assert.equal(guard(), false);
    const result = await superviseStandingLocalChild({ args: [], input: Buffer.alloc(0), options: {}, guard,
      session: now + 1000, cleanup: now + 2000, disposal: now + 3000,
      spawnImpl: () => assert.fail("refused qualification dispatched") });
    assert.equal(result.dispatched, false);
    assert.equal(result.error.code, "ENTRY_CLOSED");
  }
});

test("standing qualifier watchdog observes natural exit and stops on revocation", async () => {
  for (const mode of ["closed", "natural", "revoked", "unknown"]) {
    let admitted = mode !== "closed";
    const signals = [];
    let spawned = 0;
    // The watchdog windows are milliseconds wide. The test drives an injected
    // clock so a loaded machine cannot decide whether the natural exit was
    // observed inside the session window.
    const start = 1000;
    let clock = start;
    const now = () => { const value = clock; clock += 1; return value; };
    const child = new EventEmitter();
    child.pid = 123456;
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    const killGroup = (pid, signal) => {
      assert.equal(pid, -child.pid);
      signals.push(signal);
      if (mode === "revoked") setImmediate(() => child.emit("close", 0, null));
      return true;
    };
    const result = await superviseStandingLocalChild({ args: [], input: Buffer.from("fixture"), options: {},
      session: start + 50, cleanup: start + 75, disposal: start + 100, pollMs: 2, guard: () => admitted, now,
      readIdentity: () => "exact-fixture", killGroup,
      spawnImpl: () => {
        spawned++;
        if (mode === "natural") setImmediate(() => {
          child.stdout.write(Buffer.from("fixture-output"));
          child.emit("close", 0, null);
        });
        if (mode === "revoked") admitted = false;
        return child;
      } });
    assert.equal(spawned, mode === "closed" ? 0 : 1);
    if (mode === "natural") {
      assert.equal(result.stdout, "fixture-output");
      assert.equal(result.status, 0);
      assert.equal(result.error, undefined);
    } else assert.ok(result.error);
    assert.equal(postV74WatchdogExitObserved(result), mode === "natural" || mode === "revoked");
    assert.deepEqual(signals, mode === "unknown" ? ["SIGTERM", "SIGKILL"] : mode === "revoked" ? ["SIGTERM"] : []);
    let time = 100, scans = 0, recoveries = 0;
    const custody = finalizeStandingLocalCustody({ child: result, workerEntered: true, deadline: 200,
      now: () => time, sleep: () => { time += 10; },
      namespaceAbsent: () => ++scans > 1, groupAbsent: group => group === child.pid,
      recover: () => { recoveries++; return true; },
    });
    const canDispose = mode === "natural" || mode === "revoked";
    assert.deepEqual(custody, { namespaceGone: canDispose, recovered: canDispose });
    assert.equal(recoveries, Number(canDispose));
  }
});

test("post-V81 start cutoff crossed during build verification never dispatches", async () => {
  let time = 99;
  const guard = standingQualificationBoundary({ currentDebit: () => true, stillBound: deadline => time < deadline,
    checkBuild: () => { time = 100; return true; }, clock: () => time });
  const result = await superviseStandingLocalChild({ args: [], input: Buffer.alloc(0), options: {}, guard,
    canStart: () => guard(100), session: 200, cleanup: 300, disposal: 400, now: () => time,
    spawnImpl: () => assert.fail("the worker must not start after the start cutoff") });
  assert.equal(result.dispatched, false);
  assert.equal(result.error.code, "ENTRY_CLOSED");
});

test("standing qualifier watchdog cleans the exact no-dispatch root without fabricating exit", async t => {
  for (const refusedBeforeSpawn of [true, false]) {
    const start = Date.now();
    let spawnCalls = 0;
    const result = await superviseStandingLocalChild({ args: [], input: Buffer.from("fixture"), options: {},
      session: start + 2000, cleanup: start + 3000, disposal: start + 4000, guard: () => true,
      canStart: () => !refusedBeforeSpawn,
      spawnImpl() { spawnCalls++; throw new Error("fixture synchronous spawn failure"); } });
    assert.equal(spawnCalls, Number(!refusedBeforeSpawn));
    assert.equal(result.dispatched, false);
    assert.equal(postV74WatchdogExitObserved(result), false);
    const root = mkdtempSync("/tmp/navia-post-v74-unstarted-");
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const deadline = start + 4000;
    const { dev, ino, uid } = lstatSync(root);
    const args = { child: result, deadline, groupAbsent: () => assert.fail("no child group exists"),
      namespaceAbsent: () => true, recover: () => recoverPostV74LocalRoot({ root, deadline,
        identity: { dev, ino, uid }, quarantineId: digest("f"), namespaceGone: true }) };
    assert.deepEqual(finalizeStandingLocalCustody({ ...args, workerEntered: true }),
      { namespaceGone: false, recovered: false });
    assert.equal(existsSync(root), true);
    assert.deepEqual(finalizeStandingLocalCustody({ ...args, workerEntered: false }),
      { namespaceGone: false, recovered: true });
    assert.equal(existsSync(root), false);
  }
});
const materialSha256 = POST_V74_SUCCESSOR_PROFILE.sha256;
const approvalSha256 = digest("a");
const approval = {
  materialVerificationSha256: materialSha256,
  runId: "gc-b6b-20261207T140000Z", authorizationId: "authorization-hpreview-c3b-20261207T140000Z",
  shortRoot: "nhp-0123456789abcdef", notBeforeUtc: "2026-12-07T14:00:00.000Z", expiresAtUtc: "2026-12-07T14:30:00.000Z",
};
const plan = {
  schemaVersion: "navia-hpreview-post-v74-qualification-plan/v1", approvalSha256, materialSha256,
  browserIdentity: { source: "existing_playwright_cache_chromium-1228", transportClass: "linux_playwright",
    headless: false, playwrightVersion: "1.60.0", executableBasename: "chrome",
    executableBytes: 99, executableSha256: digest("b") },
  mountBinding: { schemaVersion: "navia-hpreview-post-v74-build-mount/v1", directoryIdentity: { dev: 7, ino: 8, uid: 1000 } },
  extensionManifestSha256: POST_V74_EXTENSION.extensionManifestSha256, backgroundJsSha256: POST_V74_EXTENSION.backgroundJsSha256,
  rootBasename: "nhp-1111111111111111", notBeforeUtc: approval.notBeforeUtc, expiresAtUtc: approval.expiresAtUtc,
  sourcePins: { "example.mjs": digest("c") }, limits: POST_V74_LOCAL_LIMITS,
};
plan.intentSha256 = postV74QualificationIntentDigest(plan, approval);
approval.localQualification = { intentSha256: plan.intentSha256, ...POST_V74_LOCAL_LIMITS };
const nowMs = Date.parse("2026-12-07T14:04:00.000Z");
const planFacts = { approval, approvalSha256, materialSha256, extension: POST_V74_EXTENSION, nowMs };

test("qualification approval commits to the exact build, identities, time and zero nonbrowser effects", () => {
  assert.ok(validatePostV74LocalPlan(plan, planFacts));
  assert.equal(validatePostV74LocalPlan({ ...plan, limits: { ...plan.limits, cookieReads: 1 } }, planFacts), false);
  assert.equal(validatePostV74LocalPlan({ ...plan, sourcePins: { "other.mjs": digest("c") } }, planFacts), false);
  assert.equal(validatePostV74LocalPlan({ ...plan, backgroundJsSha256: digest("d") }, planFacts), false);
  assert.equal(validatePostV74LocalPlan({ ...plan, rootBasename: approval.shortRoot }, planFacts), false);
  assert.equal(validatePostV74LocalPlan(plan, { ...planFacts, approval: { ...approval, shortRoot: "nhp-2222222222222222" } }), false);
  assert.equal(validatePostV74LocalPlan(plan, { ...planFacts, nowMs: Date.parse(plan.expiresAtUtc) }), false);
});

test("receipt names only the exact approved local outcome and rejects unknown exit, cleanup, drift and extra private content", () => {
  const planSha256 = digest("3"), reviewSha256 = digest("4");
  const receipt = { schemaVersion: "navia-hpreview-post-v74-qualification/v1", intentSha256: plan.intentSha256,
    planSha256, reviewSha256, approvalSha256, browserExecutableSha256: plan.browserIdentity.executableSha256,
    extensionManifestSha256: plan.extensionManifestSha256, backgroundJsSha256: plan.backgroundJsSha256,
    startedAtUtc: plan.notBeforeUtc, finishedAtUtc: "2026-12-07T14:03:00.000Z", localSharedStart: 16, reservationSha256: digest("5"),
    diagnostic: { launchAttempts: 1, muted: true, localPageVerified: true, exactWorkerVerified: true },
    exitCode: 0, exitObserved: true, namespaceExited: true, browserClosed: true,
    scratchRemoved: true, ownedRootRemoved: true, hostBuildUnchanged: true };
  const expected = { plan, planSha256, reviewSha256, nowMs };
  assert.ok(validatePostV74QualificationReceipt(receipt, expected));
  for (const fields of [{ exitObserved: false }, { namespaceExited: false }, { ownedRootRemoved: false },
    { exitCode: 1 }, { planSha256: digest("6") }, { intentSha256: digest("7") }, { root: "/private" },
    { finishedAtUtc: "2026-12-07T14:05:00.000Z" }, { localSharedStart: 15 }]) {
    assert.equal(validatePostV74QualificationReceipt({ ...receipt, ...fields }, expected), false);
  }
});

test("the new profile verifies V74's consumed public predecessor, but an old browser receipt cannot authorize it", () => {
  const productConfirmationPolicy = { delegation: POST_V74_SUCCESSOR_PROFILE };
  const policy = successorPolicy({ productConfirmationPolicy });
  assert.equal(policy.predecessorShared, 15);
  assert.equal(policy.shared, 16);
  assert.equal(policy.ordinal, 13);
  assert.ok(verifyAttributionPredecessor(process.cwd(), policy));
  const operation = { productConfirmationPolicy, sourceBuildBinding: {
    extensionManifestSha256: plan.extensionManifestSha256, backgroundJsSha256: plan.backgroundJsSha256,
    extensionFileCount: POST_V74_EXTENSION.fileCount,
  }, standingAttempt: { changeEvidence: { path: policy.approvalPath, sha256: approvalSha256 } },
  browserQualification: { path: postV74QualificationReceiptPath(approvalSha256), sha256: digest("a") } };
  assert.equal(validatePostV74CandidateQualification({ repositoryRoot: process.cwd(), operation, nowMs }), false);
});

test("the actual qualification CLI refuses an inactive control before dispatch in every mode", () => {
  const entry = fileURLToPath(new URL("../qualify_post_v74_chromium.mjs", import.meta.url));
  for (const mode of ["--validate", "--supervisor", "--worker"]) {
    const child = spawnSync(process.execPath, [entry, mode], {
      encoding: "utf8", timeout: 5000, env: { PATH: "/usr/bin:/bin", LANG: "C.UTF-8" },
    });
    assert.equal(child.status, 2, mode);
    assert.deepEqual(JSON.parse(child.stdout), { ready: false, failureCode: "POST_V74_LOCAL_QUALIFICATION_REFUSED" });
    assert.equal(child.stderr, "");
  }
});

test("supervisor removes its exact quarantined root only after observed namespace closure", t => {
  assert.equal(postV74WatchdogExitObserved({ status: null, signal: "SIGKILL" }), true);
  assert.equal(postV74WatchdogExitObserved({ status: null, signal: null, error: { code: "ENOENT" } }), false);
  const root = mkdtempSync("/tmp/navia-post-v74-root-");
  const quarantineId = digest("f");
  const quarantine = `/tmp/.${root.split("/").pop()}.cleanup-${quarantineId}`;
  t.after(() => { rmSync(root, { recursive: true, force: true }); rmSync(quarantine, { recursive: true, force: true }); });
  const { dev, ino, uid } = lstatSync(root);
  const args = { root, identity: { dev, ino, uid }, quarantineId, deadline: Date.now() + 10000 };
  assert.equal(recoverPostV74LocalRoot({ ...args, namespaceGone: false }), false);
  assert.equal(existsSync(root), true);
  renameSync(root, quarantine);
  assert.equal(recoverPostV74LocalRoot({ ...args, identity: { dev, ino: ino + 1, uid }, namespaceGone: true }), false);
  assert.equal(recoverPostV74LocalRoot({ ...args, namespaceGone: true }), true);
  assert.equal(existsSync(quarantine), false);
});
