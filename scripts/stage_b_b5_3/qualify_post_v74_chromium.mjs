#!/usr/bin/env node
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { POST_V74_EXTENSION, POST_V74_LOCAL_PLAN_PATH, POST_V74_LOCAL_REVIEW_PATH,
  POST_V74_CORRECTED_LOCAL_PLAN_PATH, POST_V74_CORRECTED_LOCAL_REVIEW_PATH, ROUTE_A_ATTEMPT_STORE_IDENTITY,
  checkDiskReserve, createOwnedOperationRoots, readExtensionBuildFacts, removeExactOwnedRoot,
  resolveRepositoryFile, validateFreshOwnedRoot, validatePlaywrightBrowserIdentity, validateStandingMountedBuild,
  standingDualIntent, standingLocalPinsPresent, verifyOwnedBrowserProcess, BROWSER_PROCESS_IDENTITY_DETAILS,
  checkPostV105StaticAdmission, checkPostV106StaticAdmission, checkPostV107StaticAdmission,
  checkPostV108StaticAdmission,
} from "./bounded_human_preview_operation.mjs";
import { BROWSER_TRANSPORT, browserStartupCustodyClosed, browserStartupFailureFacts,
  launchOwnedBrowser, resolveBrowserLaunchPlan } from "./lib/browser_launch.mjs";
import { buildPregrantedFixture } from "./lib/extension_fixture.mjs";
import { postV74ReservationPath, postV74LocalReservation, postV74QualificationReceiptPath,
  validatePostV74QualificationReceipt } from "./lib/post_v74_qualification.mjs";
import { POST_V74_CORRECTED_APPROVAL_PATH, POST_V74_SUCCESSOR_APPROVAL_PATH } from "./lib/preview_attribution_draft.mjs";
import { claimPreviewAttempt, createPreviewPhaseTemp, sameDirectoryIdentity } from "./lib/preview_operation_custody.mjs";
import { parseStrictJson } from "./lib/strict_json.mjs";
import { claimPreviewAuthorityEnvelope, previewAuthorityClaimMatches } from "./lib/preview_authority_envelope.mjs";
import { readClosedV76PreviewBasis, validateStandingLocalExecution,
  validateStandingLocalReceipt } from "./lib/preview_local_standing_admission.mjs";
import { readClosedV78PreviewBasis, validateV78SuccessorDebit, v78SuccessorControlMatches,
  verifyV79MappingMaterial } from "./lib/preview_v78_successor.mjs";
import { readV79Successor, v79LocalPlanMatches, v79SuccessorControlMatches, verifyV79PredecessorDebit,
  claimV80LocalLineage, v80LocalLineageMatches,
  V79_PREVIOUS, V80_PREVIOUS, V81_PREVIOUS, V82_PREVIOUS, V83_PREVIOUS, V84_PREVIOUS, V85_PREVIOUS, V86_PREVIOUS, V87_PREVIOUS, V88_PREVIOUS, V89_PREVIOUS, V90_PREVIOUS, V91_PREVIOUS, V92_PREVIOUS, V93_PREVIOUS, V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS, V97_PREVIOUS, V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V101_CONTROL_KEYS, V102_PREVIOUS, V102_CONTROL_KEYS, V79_SUCCESSOR_OWNER,
  V103_PREVIOUS, V103_CONTROL_KEYS, V104_PREVIOUS, V104_CONTROL_KEYS, V105_CLOSEOUT, V105_CONTROL_KEYS,
  V106_PREVIOUS, V106_CONTROL_KEYS, V106_CLOSEOUT,
  V107_PREVIOUS, V107_CONTROL_KEYS, V107_CLOSEOUT, V107_STATIC_ADMISSION_PATH,
  V108_PREVIOUS, V108_CONTROL_KEYS, V108_CLOSEOUT, V108_STATIC_ADMISSION_PATH,
  V80_LARGE_REVIEWED_SOURCES, V84_LARGE_REVIEWED_SOURCES,
  V109_REVIEWED_TEST_SOURCE_CAPS } from "./lib/preview_v79_successor.mjs";

const CONTROL = "docs/active/project/design/v3-execution-control.json";
const PACKET = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json";
const ROOT = fs.realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
const ENTRY = fileURLToPath(import.meta.url);
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const iso = value => new Date(value).toISOString();
const absent = file => fs.lstatSync(file, { throwIfNoEntry: false }) === undefined;
const identityOf = stat => ({ dev: stat.dev, ino: stat.ino, uid: stat.uid });
const safeEnv = () => ({
  ...Object.fromEntries(["HOME", "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "XAUTHORITY", "NAVIA_BROWSER_EXECUTABLE"]
    .filter(key => typeof process.env[key] === "string").map(key => [key, process.env[key]])),
  PATH: "/usr/bin:/bin", LANG: "C.UTF-8", TMPDIR: "/tmp",
});

function readPinned(relative, digest) {
  const file = resolveRepositoryFile(ROOT, relative);
  assert.ok(file && fs.statSync(file).size <= 65536);
  const bytes = fs.readFileSync(file);
  assert.equal(sha(bytes), digest);
  return parseStrictJson(bytes);
}

function readPinnedBytes(ref, repositoryRoot = ROOT) {
  const file = resolveRepositoryFile(repositoryRoot, ref?.path);
  assert.ok(file && fs.statSync(file).size <= 65536);
  const bytes = fs.readFileSync(file);
  assert.equal(sha(bytes), ref.sha256);
  return bytes;
}

function readMappingMaterialBytes(ref, repositoryRoot = ROOT) {
  if (![
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py",
    "services/local-runtime/tests/test_v3_bounded_audio_timing_native.py",
  ].includes(ref?.path)) return readPinnedBytes(ref, repositoryRoot);
  const file = resolveRepositoryFile(repositoryRoot, ref.path);
  assert.ok(file && fs.statSync(file).size <= 256 * 1024);
  const bytes = fs.readFileSync(file);
  assert.equal(sha(bytes), ref.sha256);
  return bytes;
}

const V97_LARGE_REVIEWED_SOURCES = [
  "services/local-runtime/navia_runtime/app.py",
  "services/local-runtime/navia_runtime/modules/media_companion/task_store.py",
  "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py",
  "services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py",
];

// Ordinal 41 also reads the repaired Runtime owner and review-only test pins.
const V104_REVIEWED_SOURCE_CAPS = new Map([
  [V79_SUCCESSOR_OWNER, 512 * 1024],
  ["scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs", 96 * 1024],
  ["services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py", 160 * 1024],
  ["services/local-runtime/tests/test_v3_b6b_source_producer_closure.py", 320 * 1024],
  ["services/local-runtime/tests/binding_acquisition_fixture.py", 416 * 1024],
]);

// Ordinal 44 verifies the full execution freeze before local reservation.
const V107_EXECUTION_SOURCE_CAPS = new Map([
  ["apps/chrome-extension/entrypoints/sidepanel/main.tsx", 224 * 1024],
  ["scripts/stage_b_b5_3/lib/display_capture.mjs", 128 * 1024],
  ["services/local-runtime/navia_runtime/modules/media_companion/comprehension/diagnostics.py", 96 * 1024],
]);

// Ordinal 45 verifies the extended execution freeze before local reservation.
const V108_EXECUTION_SOURCE_CAPS = new Map([
  ["scripts/verify_v3_execution_control.py", 1024 * 1024],
  ["scripts/verify_v3_stage_packet.py", 192 * 1024],
  ["scripts/stage_b_b5_3/lib/preview_v79_successor.mjs", 512 * 1024],
  ["scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs", 128 * 1024],
  ["scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", 768 * 1024],
  ["scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs", 256 * 1024],
  ["scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs", 512 * 1024],
  ["scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs", 192 * 1024],
  ["scripts/test_verify_v3_execution_control.py", 512 * 1024],
  ["scripts/tests/test_verify_v3_stage_packet.py", 192 * 1024],
  // The order-6 supplement grew this source past the V104 cap; ordinal 45
  // reads the current bytes of the closed order-6 baseline, not the old size.
  ["services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py", 192 * 1024],
]);

export function readMountedStandingBytes(ref, repositoryRoot = ROOT, { ordinal } = {}) {
  const latest = [39, 40, 41, 42, 43, 44, 45].includes(ordinal);
  // Ordinal 45 verifies the extended freeze, which still contains the three
  // larger sources ordinal 44 already had to admit.
  const maximumBytes = (ordinal === 45
    ? (V108_EXECUTION_SOURCE_CAPS.get(ref?.path) ?? V107_EXECUTION_SOURCE_CAPS.get(ref?.path)) : undefined)
    ?? (ordinal === 44 ? V107_EXECUTION_SOURCE_CAPS.get(ref?.path) : undefined)
    ?? ([43, 44, 45].includes(ordinal) && ref?.path === "services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py"
    ? 80 * 1024 : undefined)
    ?? ([42, 43, 44, 45].includes(ordinal) && ref?.path === V79_SUCCESSOR_OWNER ? 512 * 1024 : undefined)
    ?? ([41, 42, 43, 44, 45].includes(ordinal) ? V104_REVIEWED_SOURCE_CAPS.get(ref?.path) : undefined)
    ?? ([42, 43, 44, 45].includes(ordinal) && ref?.path === "scripts/verify_v3_execution_control.py" ? 1024 * 1024
    : latest && ref?.path === "scripts/verify_v3_execution_control.py"
    ? 1024 * 1024
    : latest && ref?.path === "scripts/verify_v3_stage_packet.py" ? 192 * 1024
    : latest && ref?.path === V79_SUCCESSOR_OWNER ? 512 * 1024
    : [36, 37, 38, 39, 40, 41, 42, 43, 44, 45].includes(ordinal) && ref?.path === "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs"
    ? 320 * 1024
    : ref?.path === V79_SUCCESSOR_OWNER ? 512 * 1024
    : V84_LARGE_REVIEWED_SOURCES.includes(ref?.path) ? 160 * 1024
    : ref?.path === "scripts/verify_v3_execution_control.py" ? 1024 * 1024
    : ref?.path === "scripts/verify_v3_stage_packet.py" ? 192 * 1024
    : V80_LARGE_REVIEWED_SOURCES.includes(ref?.path) || V97_LARGE_REVIEWED_SOURCES.includes(ref?.path) ? 512 * 1024
    : V109_REVIEWED_TEST_SOURCE_CAPS.get(ref?.path) ?? null);
  if (maximumBytes === null) return readMappingMaterialBytes(ref, repositoryRoot);
  const file = resolveRepositoryFile(repositoryRoot, ref.path);
  assert.ok(file && fs.statSync(file).size <= maximumBytes);
  const bytes = fs.readFileSync(file);
  assert.equal(sha(bytes), ref.sha256);
  return bytes;
}

function standingLocalAdmission(control) {
  const gate = control.nextClaudeCodeGate;
  const ref = gate.standingLocalQualificationAdmission;
  const postV79 = Object.hasOwn(ref, "postV79Admission");
  const postV80 = postV79 && isDeepStrictEqual(ref.previousPlan, V80_PREVIOUS.plan);
  const postV81 = postV79 && isDeepStrictEqual(ref.previousPlan, V81_PREVIOUS.plan);
  const postV82 = postV79 && isDeepStrictEqual(ref.previousPlan, V82_PREVIOUS.plan);
  const postV83 = postV79 && isDeepStrictEqual(ref.previousPlan, V83_PREVIOUS.plan);
  const postV84 = postV79 && isDeepStrictEqual(ref.previousPlan, V84_PREVIOUS.plan);
  const postV85 = postV79 && isDeepStrictEqual(ref.previousPlan, V85_PREVIOUS.plan);
  const postV86 = postV79 && isDeepStrictEqual(ref.previousPlan, V86_PREVIOUS.plan);
  const postV87 = postV79 && isDeepStrictEqual(ref.previousPlan, V87_PREVIOUS.plan);
  const postV88 = postV79 && isDeepStrictEqual(ref.previousPlan, V88_PREVIOUS.plan);
  const postV89 = postV79 && isDeepStrictEqual(ref.previousPlan, V89_PREVIOUS.plan);
  const postV90 = postV79 && isDeepStrictEqual(ref.previousPlan, V90_PREVIOUS.plan);
  const postV91 = postV79 && isDeepStrictEqual(ref.previousPlan, V91_PREVIOUS.plan);
  const postV92 = postV79 && isDeepStrictEqual(ref.previousPlan, V92_PREVIOUS.plan);
  const postV93 = postV79 && isDeepStrictEqual(ref.previousPlan, V93_PREVIOUS.plan);
  const postV94 = postV79 && isDeepStrictEqual(ref.previousPlan, V94_PREVIOUS.plan);
  const postV95 = postV79 && isDeepStrictEqual(ref.previousPlan, V95_PREVIOUS.plan);
  const postV96 = postV79 && isDeepStrictEqual(ref.previousPlan, V96_PREVIOUS.plan);
  const postV97 = postV79 && isDeepStrictEqual(ref.previousPlan, V97_PREVIOUS.plan);
  const postV98 = postV79 && isDeepStrictEqual(ref.previousPlan, V98_PREVIOUS.plan);
  const postV99 = postV79 && isDeepStrictEqual(ref.previousPlan, V99_PREVIOUS.plan);
  const postV100 = postV79 && isDeepStrictEqual(ref.previousPlan, V100_PREVIOUS.plan);
  const postV101 = postV79 && isDeepStrictEqual(ref.previousPlan, V101_PREVIOUS.plan);
  const postV102 = postV79 && isDeepStrictEqual(ref.previousPlan, V102_PREVIOUS.plan);
  const postV103 = postV79 && isDeepStrictEqual(ref.previousPlan, V103_PREVIOUS.plan);
  const v104Basis = postV79 && isDeepStrictEqual(ref.previousPlan, V104_PREVIOUS.plan);
  const postV105 = v104Basis && Object.hasOwn(ref, "postV105StaticAdmission");
  const postV104 = v104Basis && !postV105;
  const postV106 = postV79 && isDeepStrictEqual(ref.previousPlan, V106_PREVIOUS.plan);
  const postV107 = postV79 && isDeepStrictEqual(ref.previousPlan, V107_PREVIOUS.plan);
  const postV108 = postV79 && isDeepStrictEqual(ref.previousPlan, V108_PREVIOUS.plan);
  const predecessor = postV108 ? V108_PREVIOUS : postV107 ? V107_PREVIOUS : postV106 ? V106_PREVIOUS : v104Basis ? V104_PREVIOUS : postV103 ? V103_PREVIOUS : postV102 ? V102_PREVIOUS : postV101 ? V101_PREVIOUS : postV100 ? V100_PREVIOUS : postV99 ? V99_PREVIOUS : postV98 ? V98_PREVIOUS : postV97 ? V97_PREVIOUS : postV96 ? V96_PREVIOUS : postV95 ? V95_PREVIOUS : postV94 ? V94_PREVIOUS : postV93 ? V93_PREVIOUS : postV92 ? V92_PREVIOUS : postV91 ? V91_PREVIOUS : postV90 ? V90_PREVIOUS : postV89 ? V89_PREVIOUS : postV88 ? V88_PREVIOUS : postV87 ? V87_PREVIOUS : postV86 ? V86_PREVIOUS : postV85 ? V85_PREVIOUS : postV84 ? V84_PREVIOUS : postV83 ? V83_PREVIOUS : postV82 ? V82_PREVIOUS : postV81 ? V81_PREVIOUS : postV80 ? V80_PREVIOUS : V79_PREVIOUS;
  const keys = postV79 ? ["plan", "review", "previousPlan", "postV79Admission"] : ["plan", "review", "previousPlan"];
  if (postV105) keys.push("postV105StaticAdmission");
  if (postV106) keys.push("postV106StaticAdmission");
  if (postV107) {
    keys.push("postV107StaticAdmission");
    assert.equal(ref.postV107StaticAdmission?.path, V107_STATIC_ADMISSION_PATH);
  }
  if (postV108) {
    keys.push("postV108StaticAdmission");
    assert.equal(ref.postV108StaticAdmission?.path, V108_STATIC_ADMISSION_PATH);
  }
  assert.deepEqual(Object.keys(ref).sort(), keys.sort());
  const references = control.previewStandingAuthority;
  const read = postV99 || postV100 || postV101 || postV102 || postV103 || v104Basis || postV106 || postV107 || postV108 ? pin => readMountedStandingBytes(pin, ROOT, { ordinal: postV108 ? 45 : postV107 ? 44 : postV106 ? 43 : postV105 ? 42 : postV104 ? 41 : postV103 ? 40 : postV102 ? 39 : postV101 ? 38 : postV100 ? 37 : 36 })
    : postV80 || postV81 || postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94 || postV95 || postV96 || postV97 || postV98
      ? readMountedStandingBytes : readMappingMaterialBytes;
  const readV79 = current => {
    const successor = readV79Successor({ control: current, admission: ref.postV79Admission,
      authority: references, read, postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108 });
    return successor && verifyV79PredecessorDebit({ successor, read,
      priorIntent: standingDualIntent(successor.prior, predecessor.plan.sha256),
      storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY }) ? successor : null;
  };
  const v78 = control.v78DualPreviewCloseout;
  const second = !postV79 && Boolean(v78 && ref.previousPlan?.sha256 === v78.plan?.sha256);
  const previous = second ? v78 : control.v76DualPreviewCloseout;
  const evidence = second ? { closeout: previous, previousReferences: { plan: ref.previousPlan,
    terminal: previous.previewTerminal, controller: previous.controllerReceipt }, readPinnedBytes } : null;
  const verifyBasis = () => postV79 ? readV79(control) : second ? readClosedV78PreviewBasis(evidence)
    : readClosedV76PreviewBasis({ previous, previousPlan: ref.previousPlan, readPinnedBytes });
  const basis = verifyBasis();
  assert.ok(basis);
  const prior = postV79 ? basis.prior : basis.plan?.previewOperation;
  const execution = validateStandingLocalExecution({
    planBytes: readPinnedBytes(ref.plan), reviewBytes: readPinnedBytes(ref.review),
    planSha256: ref.plan.sha256, reviewSha256: ref.review.sha256,
    authority: { references, envelopeBytes: readPinnedBytes(references.envelope),
      expectedSha256: references.envelope.sha256, approvalBytes: readPinnedBytes(references.approval),
      approvalSha256: references.approval.sha256 },
    previousCloseoutVerified: true,
    previousCloseoutSha256: postV108 ? V108_CLOSEOUT.sha256 : postV107 ? V107_CLOSEOUT.sha256 : postV106 ? V106_CLOSEOUT.sha256 : postV105 ? V105_CLOSEOUT.sha256 : postV79 ? predecessor.controller.sha256 : basis.controllerSha256,
    now: Date.now(),
  });
  assert.ok(execution && execution.plan.rootBasename !== (prior?.rootBinding?.basename ?? basis.rootBasename)
    && execution.plan.runId !== (prior?.runId ?? basis.runId));
  const local = execution.plan;
  if (postV79) {
    assert.deepEqual(ref.previousPlan, predecessor.plan);
    assert.ok(v79LocalPlanMatches(basis, local) && standingLocalPinsPresent(local.sourcePins));
  } else if (second) {
    const encoded = /^gc-b6b-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(local.runId);
    assert.ok(encoded);
    const [, year, month, day, hour, minute, secondOfMinute] = encoded;
    const prepared = `${year}-${month}-${day}T${hour}:${minute}:${secondOfMinute}.000Z`;
    const preparedAtMs = Date.parse(prepared);
    assert.equal(iso(preparedAtMs), prepared);
    assert.ok(sameDirectoryIdentity(prior.launcherBinding.attemptStoreIdentity, ROUTE_A_ATTEMPT_STORE_IDENTITY));
    assert.deepEqual(local.browserIdentity, prior.browserIdentity);
    assert.ok(v78SuccessorControlMatches(control, control, control.v79MappingMaterial)
      && verifyV79MappingMaterial(control.v79MappingMaterial, readMappingMaterialBytes));
    assert.ok(validateV78SuccessorDebit({ ...evidence, authority: execution.claim,
      priorIntent: standingDualIntent(prior, basis.planSha256), newIntent: execution.claim.intent,
      localReceiptSha256: prior.browserQualification.receipt.sha256, storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY,
      preparedAtMs, now: Date.now() }));
    assert.ok(Object.hasOwn(local.sourcePins, "scripts/stage_b_b5_3/lib/preview_v78_successor.mjs"));
  } else {
    assert.ok(local.slot === 1 && local.effectSlot === 1);
  }
  for (const rel of [path.relative(ROOT, ENTRY), "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
    "scripts/stage_b_b5_3/lib/preview_local_standing_admission.mjs",
    "scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
    "scripts/stage_b_b5_3/lib/post_v74_qualification.mjs", "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
    "scripts/stage_b_b5_3/lib/browser_launch.mjs", "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    "scripts/stage_b_b5_3/run_one_bvid.mjs",
    "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"]) {
    assert.ok(Object.hasOwn(local.sourcePins, rel));
  }
  const sourcesStillBound = () => Object.entries(local.sourcePins).every(([rel, pin]) => {
    const file = resolveRepositoryFile(ROOT, rel);
    return Boolean(file && sha(fs.readFileSync(file)) === pin);
  });
  assert.ok(sourcesStillBound());
  const packetBytes = fs.readFileSync(path.join(ROOT, PACKET));
  if (postV100 || postV101 || postV102 || postV103 || v104Basis || postV106 || postV107 || postV108) {
    const packet = parseStrictJson(packetBytes);
    if (postV105 || postV106 || postV107 || postV108) assert.deepEqual(packet.standingLocalQualificationAdmission, ref);
    for (const key of postV108 ? V108_CONTROL_KEYS : postV107 ? V107_CONTROL_KEYS : postV106 ? V106_CONTROL_KEYS : postV105 ? V105_CONTROL_KEYS : postV104 ? V104_CONTROL_KEYS : postV103 ? V103_CONTROL_KEYS : postV102 ? V102_CONTROL_KEYS : postV101 ? V101_CONTROL_KEYS : ["v100PreviewCloseout", "v99StrictQualification", "v100SnapshotPinProof"]) {
      if (v104Basis || postV106 || postV107 || postV108) assert.ok(Object.hasOwn(packet, key) && Object.hasOwn(control, key));
      assert.deepEqual(packet[key], control[key]);
    }
  }
  const packetPin = sha(packetBytes);
  const packetManifest = path.join(ROOT, path.dirname(PACKET), "PAYLOAD_MANIFEST.sha256");
  const packetManifestPin = sha(fs.readFileSync(packetManifest));
  const extension = postV79 ? { fileCount: basis.build.extensionFileCount,
    extensionManifestSha256: basis.build.extensionManifestSha256, backgroundJsSha256: basis.build.backgroundJsSha256 }
    : POST_V74_EXTENSION;
  assert.equal(local.extensionManifestSha256, extension.extensionManifestSha256);
  assert.equal(local.backgroundJsSha256, extension.backgroundJsSha256);
  const output = path.join(ROOT, "docs/active/project/evidence/v3_media_companion/v3-completion",
    `hpreview-standing-local-${local.runId}`);
  return { plan: local, planSha256: ref.plan.sha256, reviewSha256: ref.review.sha256,
    approvalSha256: references.approval.sha256, intentSha256: ref.plan.sha256,
    output, root: path.join("/tmp", local.rootBasename), expiry: Date.parse(local.deleteByUtc), execution, extension,
    postV79, postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108,
    ...(postV105 ? { staticAdmission: () => checkPostV105StaticAdmission(ROOT, ref.postV105StaticAdmission) } : {}),
    ...(postV106 ? { staticAdmission: () => checkPostV106StaticAdmission(ROOT, ref.postV106StaticAdmission) } : {}),
    ...(postV107 ? { staticAdmission: () => checkPostV107StaticAdmission(ROOT, ref.postV107StaticAdmission) } : {}),
    ...(postV108 ? { staticAdmission: () => checkPostV108StaticAdmission(ROOT, ref.postV108StaticAdmission) } : {}),
    latest: Date.parse(local.latestStartUtc), session: Date.parse(local.sessionStopUtc),
    cleanup: Date.parse(local.cleanupByUtc),
    stillBound: (before = Date.parse(local.cleanupByUtc)) => {
      try {
        const fresh = parseStrictJson(fs.readFileSync(path.join(ROOT, CONTROL)));
        return Date.now() < before && fresh.coordinate?.state === "standing_local_qualification"
          && JSON.stringify(fresh.coordinate) === JSON.stringify(control.coordinate)
          && JSON.stringify(fresh.nextClaudeCodeGate) === JSON.stringify(gate)
          && JSON.stringify(fresh.previewStandingAuthority) === JSON.stringify(references)
          && (postV79 ? v79SuccessorControlMatches(fresh, control, postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108)
            : second ? v78SuccessorControlMatches(fresh, control, control.v79MappingMaterial)
            && verifyV79MappingMaterial(control.v79MappingMaterial, readMappingMaterialBytes)
            : JSON.stringify(fresh.v76DualPreviewCloseout) === JSON.stringify(previous))
          && sha(fs.readFileSync(path.join(ROOT, PACKET))) === packetPin
          && sha(fs.readFileSync(packetManifest)) === packetManifestPin && sourcesStillBound()
          && verifyBasis() !== null
          && (!postV105 || Boolean(readPinnedBytes(ref.postV105StaticAdmission)))
          && (!postV106 || Boolean(readPinnedBytes(ref.postV106StaticAdmission)))
          && (!postV107 || Boolean(readPinnedBytes(ref.postV107StaticAdmission)))
          && (!postV108 || Boolean(readPinnedBytes(ref.postV108StaticAdmission)))
          && readPinnedBytes(ref.plan) && readPinnedBytes(ref.review)
          && Boolean(readPinnedBytes(references.envelope) && readPinnedBytes(references.approval))
          && Date.now() < before;
      } catch { return false; }
    },
  };
}

function admission() {
  const control = parseStrictJson(fs.readFileSync(path.join(ROOT, CONTROL)));
  const gate = control.nextClaudeCodeGate;
  if (gate?.status === "standing_local_qualification") {
    const a = standingLocalAdmission(control);
    if (a.postV105 || a.postV106 || a.postV107 || a.postV108) assert.ok(a.staticAdmission() && a.stillBound(a.latest));
    assert.equal(spawnSync("/usr/bin/python3", ["-B", "scripts/verify_v3_stage_packet.py"], {
      cwd: ROOT, env: safeEnv(), stdio: "ignore", timeout: 7000,
    }).status, 0);
    assert.ok(validatePlaywrightBrowserIdentity({ repositoryRoot: ROOT,
      plan: { previewOperation: { browserIdentity: a.plan.browserIdentity } }, environment: safeEnv() }).ok);
    return a;
  }
  assert.equal(gate?.status, "post_v74_local_qualification");
  const { planSha256, reviewSha256, approvalSha256, intentSha256 } = gate.postV74LocalQualificationAdmission;
  const corrected = gate.standingRunStartsUsed === 16;
  const plan = readPinned(corrected ? POST_V74_CORRECTED_LOCAL_PLAN_PATH : POST_V74_LOCAL_PLAN_PATH, planSha256);
  readPinned(corrected ? POST_V74_CORRECTED_LOCAL_REVIEW_PATH : POST_V74_LOCAL_REVIEW_PATH, reviewSha256);
  readPinned(corrected ? POST_V74_CORRECTED_APPROVAL_PATH : POST_V74_SUCCESSOR_APPROVAL_PATH, approvalSha256);
  assert.equal(plan.sharedStart ?? 16, corrected ? 17 : 16);
  assert.equal(plan.intentSha256, intentSha256);
  for (const relative of ["scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"]) {
    const file = resolveRepositoryFile(ROOT, relative);
    assert.ok(file);
    assert.equal(sha(fs.readFileSync(file)), plan.sourcePins[relative]);
  }
  assert.equal(spawnSync("/usr/bin/python3", ["-B", "scripts/verify_v3_stage_packet.py"], {
    cwd: ROOT, env: safeEnv(), stdio: "ignore", timeout: 7000,
  }).status, 0);
  const receipt = postV74QualificationReceiptPath(approvalSha256);
  assert.ok(receipt && validatePlaywrightBrowserIdentity({ repositoryRoot: ROOT,
    plan: { previewOperation: { browserIdentity: plan.browserIdentity } }, environment: safeEnv() }).ok);
  const outputParent = path.dirname(path.dirname(path.join(ROOT, receipt)));
  assert.equal(fs.realpathSync(outputParent), outputParent);
  const output = path.dirname(path.join(ROOT, receipt));
  return { plan, planSha256, reviewSha256, approvalSha256, intentSha256, output, localSharedStart: plan.sharedStart ?? 16,
    root: path.join("/tmp", plan.rootBasename), expiry: Date.parse(plan.expiresAtUtc) };
}

function reservationPath(a) {
  return a.execution ? a.output + ".reservation.json" : path.join(ROOT, postV74ReservationPath(a.plan));
}

function reservationRecord(a) {
  return a.execution ? { schemaVersion: "navia-hpreview-standing-local-reservation/v1",
    runId: a.plan.runId, authorizationId: a.plan.authorizationId, planSha256: a.planSha256,
    envelopeSha256: a.execution.claim.expectedSha256 } : postV74LocalReservation(a);
}

function save(output, filename, record) {
  const bytes = Buffer.from(JSON.stringify(record, null, 2) + "\n");
  const entry = fs.openSync(path.join(output, filename), "wx", 0o600);
  try {
    fs.writeFileSync(entry, bytes);
    fs.fsyncSync(entry);
    const directory = fs.openSync(output, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    try { fs.fsyncSync(directory); } finally { fs.closeSync(directory); }
  } finally { fs.closeSync(entry); }
  return sha(bytes);
}

export function recoverPostV74LocalRoot({ root, identity, quarantineId, deadline, namespaceGone,
  now = Date.now, remove = removeExactOwnedRoot }) {
  if (namespaceGone !== true || now() >= deadline) return false;
  if (absent(root)) {
    const tombstone = path.join(path.dirname(root), `.${path.basename(root)}.cleanup-${quarantineId}`);
    return absent(tombstone) || remove(tombstone, identity, { alreadyQuarantined: true, beforeRemoval: () => now() < deadline });
  }
  return remove(root, identity, { quarantineId, beforeRemoval: () => now() < deadline });
}

export function postV74WatchdogExitObserved(child) {
  return (Number.isInteger(child?.status) || ["SIGTERM", "SIGKILL"].includes(child?.signal))
    && (!child.error || child.error.code === "ETIMEDOUT" || child.exitObserved === true);
}

function recordedNamespaceGone(output, namespaceRecordRequired) {
  try {
    const record = path.join(output, "worker-namespace.json");
    if (absent(record)) return !namespaceRecordRequired;
    const { namespace } = parseStrictJson(fs.readFileSync(record));
    if (!/^pid:\[\d+\]$/.test(namespace) || namespace === fs.readlinkSync("/proc/self/ns/pid")) return false;
    for (const pid of fs.readdirSync("/proc").filter(name => /^\d+$/.test(name))) {
      try {
        const proc = `/proc/${pid}`;
        if (fs.statSync(proc).uid === process.getuid() && fs.readlinkSync(`${proc}/ns/pid`) === namespace) return false;
      } catch (error) {
        if (!["ENOENT", "ESRCH"].includes(error?.code)) return false;
      }
    }
    return true;
  } catch { return false; }
}

const observerCodes = new Set([...BROWSER_PROCESS_IDENTITY_DETAILS, "browser_observation_unavailable",
  "browser_proc_entry_missing", "identity_refused", "startup_not_seen", "ready_not_seen"]);

export function createLocalBrowserObserver({ runnerPid, expectedExecutableSha256, observe = verifyOwnedBrowserProcess }) {
  let main = null, terminal = null;
  return {
    sample(phase) {
      if (terminal || phase === "startup" && main) return;
      if (phase === "ready" && !main) {
        terminal = { phase, outcome: "refused", failureCode: "startup_not_seen" };
        return;
      }
      let detail;
      const sample = observe({ runnerPid, expectedExecutableSha256, expectedMain: main,
        onIdentityRefusal: code => { detail = code; } });
      if (sample.valid && sample.observed && sample.main) {
        main ??= sample.main;
        if (phase === "ready") terminal = { phase: "complete", outcome: "verified", failureCode: null };
      } else if (!sample.valid && !(phase === "startup" && sample.reason === "browser_proc_entry_missing" && !main)) {
        terminal = { phase, outcome: "refused", failureCode: detail ?? sample.reason ?? "identity_refused" };
      } else if (phase === "ready") {
        terminal = { phase, outcome: "refused", failureCode: main ? "ready_not_seen" : "startup_not_seen" };
      }
    },
    result() {
      return terminal ?? { phase: "startup", outcome: "refused", failureCode: main ? "ready_not_seen" : "startup_not_seen" };
    },
  };
}

function normalizeObserverResult(value) {
  if (value?.phase === "complete" && value.outcome === "verified" && value.failureCode === null)
    return { phase: "complete", outcome: "verified", failureCode: null };
  if (["startup", "ready"].includes(value?.phase) && value.outcome === "refused" && observerCodes.has(value.failureCode))
    return { phase: value.phase, outcome: "refused", failureCode: value.failureCode };
  return { phase: "startup", outcome: "refused", failureCode: "startup_not_seen" };
}

export async function observeLocalBrowserLaunch(launch, observer, {
  schedule = setInterval, cancel = clearInterval,
} = {}) {
  const timer = observer ? schedule(() => observer.sample("startup"), 100) : null;
  try { return await launch(); }
  finally { if (timer !== null) cancel(timer); }
}

async function runWorker(a) {
  assert.equal(process.pid, 1);
  assert.ok(Object.keys(os.networkInterfaces()).every(name => name === "lo"));
  assert.ok(!Object.keys(process.env).some(key => /COOKIE|PROVIDER/i.test(key)));
  assert.ok(fs.fstatSync(0).isFIFO() || fs.fstatSync(0).isSocket());
  const input = fs.readFileSync(0);
  assert.equal(input.length, 32);
  const rootIdentity = identityOf(fs.lstatSync(a.root));
  const dispatch = parseStrictJson(fs.readFileSync(path.join(a.output, "dispatch.json")));
  assert.deepEqual(dispatch, { planSha256: a.planSha256, approvalSha256: a.approvalSha256,
    challengeSha256: sha(input), rootIdentity });
  assert.deepEqual(parseStrictJson(fs.readFileSync(reservationPath(a))), reservationRecord(a));
  if (a.execution) {
    assert.ok(a.stillBound() && previewAuthorityClaimMatches({ ...a.execution.claim,
      storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY }));
  }
  const mountStillBound = () => validateStandingMountedBuild({ repositoryRoot: ROOT, mountBinding: a.plan.mountBinding,
    extension: a.extension ?? POST_V74_EXTENSION });
  assert.ok(mountStillBound());
  assert.ok(fs.realpathSync(a.root) === a.root && rootIdentity.uid === process.getuid());
  assert.ok(checkDiskReserve("/tmp").ok);
  save(a.output, "worker-namespace.json", { namespace: fs.readlinkSync("/proc/self/ns/pid") });
  save(a.output, "worker-attempt.json", { intentSha256: a.intentSha256, localSharedStart: a.localSharedStart });
  const deadline = Math.min(Date.now() + 49_000, (a.execution ? a.session : a.expiry) - 5000);
  const facts = { launchAttempts: 0, muted: false, localPageVerified: false, exactWorkerVerified: false,
    browserClosed: false, ownedRootRemoved: false };
  const observer = a.postV86 || a.postV87 || a.postV88 || a.postV89 || a.postV90 || a.postV91 || a.postV92 || a.postV93 || a.postV94 || a.postV95 || a.postV96 || a.postV97 || a.postV98 || a.postV99 || a.postV100 || a.postV101 || a.postV102 || a.postV103 || a.postV104 || a.postV105 || a.postV106 || a.postV107 || a.postV108 ? createLocalBrowserObserver({ runnerPid: process.pid,
    expectedExecutableSha256: a.plan.browserIdentity.executableSha256 }) : null;
  let handle;
  try {
    const phase = createPreviewPhaseTemp(path.join(a.root, "private"), "runner", iso(deadline));
    process.env.TMPDIR = phase.TMPDIR;
    const profile = fs.mkdtempSync(path.join(fs.mkdtempSync(path.join(phase.TMPDIR, "navia-b5-3-bvid5-")), "navia-t01-profile-"));
    const fixtureRoot = fs.mkdtempSync(path.join(phase.TMPDIR, "navia-b5-3-rtbvid5-"));
    assert.ok(Buffer.byteLength(path.join(phase.TMPDIR, ".org.chromium.Chromium.XXXXXX", "SingletonSocket")) <= 100);
    const fixture = buildPregrantedFixture(path.join(ROOT, POST_V74_EXTENSION.logicalRoot), fixtureRoot);
    assert.equal(sha(fs.readFileSync(path.join(fixture.fixturePath, "background.js"))), a.plan.backgroundJsSha256);
    assert.equal(parseStrictJson(fs.readFileSync(path.join(fixture.fixturePath, "manifest.json"))).key, undefined);
    const id = [...sha(fs.realpathSync(fixture.fixturePath)).slice(0, 32)]
      .map(n => String.fromCharCode(97 + Number.parseInt(n, 16))).join("");
    const require = createRequire(path.join(ROOT, "apps/chrome-extension/package.json"));
    const resolved = resolveBrowserLaunchPlan({ chromium: require("playwright").chromium, repositoryRoot: ROOT,
      profileDir: profile, extensionRoot: fixture.fixturePath, headless: false });
    assert.ok(resolved.ok && resolved.plan.transportClass === BROWSER_TRANSPORT.LINUX_PLAYWRIGHT
      && resolved.plan.argv.includes("--mute-audio") && Date.now() < deadline - 10_000);
    if (a.postV105 || a.postV106 || a.postV107 || a.postV108) assert.ok(a.staticAdmission());
    resolved.plan.launchOptions.timeout = Math.min(23_000, deadline - Date.now() - 10_000);
    if (a.postV105 || a.postV106 || a.postV107 || a.postV108) assert.ok(resolved.plan.launchOptions.timeout > 0);
    if (a.execution) assert.ok(standingQualificationBoundary({
      currentDebit: () => qualificationLineageMatches(a) && (!a.postV79
        || previewAuthorityClaimMatches({ ...a.execution.claim, storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY })),
      stillBound: a.stillBound, checkBuild: a.postV79 ? mountStillBound : null,
    })(a.latest));
    facts.launchAttempts = 1;
    handle = await observeLocalBrowserLaunch(() => launchOwnedBrowser({ plan: resolved.plan }), observer);
    const context = handle.nativeContext;
    facts.muted = true;
    await context.route("**/*", route => route.abort());
    const exactWorker = worker => worker.url() === `chrome-extension://${id}/background.js`;
    const worker = context.serviceWorkers().find(exactWorker) ?? await context.waitForEvent("serviceworker", {
      predicate: exactWorker, timeout: Math.min(5000, Math.max(1, deadline - Date.now() - 5000)),
    });
    facts.exactWorkerVerified = exactWorker(worker)
      && await worker.evaluate(requireDetail => typeof globalThis.__naviaE2EMediaCancellationInitiator === "function"
        && (!requireDetail || typeof globalThis.__naviaE2EMediaCancellationDetail === "function"), a.postV90 === true || a.postV91 === true || a.postV92 === true || a.postV93 === true || a.postV94 === true || a.postV95 === true || a.postV96 === true || a.postV97 === true || a.postV98 === true || a.postV99 === true || a.postV100 === true || a.postV101 === true || a.postV102 === true || a.postV103 === true || a.postV104 === true || a.postV105 === true || a.postV106 === true || a.postV107 === true || a.postV108 === true);
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto("about:blank", { timeout: Math.min(5000, Math.max(1, deadline - Date.now() - 5000)) });
    facts.localPageVerified = page.url() === "about:blank";
    observer?.sample("ready");
  } catch (error) {
    facts.browserClosed = facts.launchAttempts === 0 || browserStartupCustodyClosed(browserStartupFailureFacts(error));
  } finally {
    if (handle) {
      facts.browserClosed = false;
      try { facts.browserClosed = (await handle.close())?.ok === true; } catch { /* Stop not proved. */ }
    }
    process.env.TMPDIR = "/tmp";
    const removeBy = a.execution ? a.cleanup : deadline;
    if (facts.browserClosed && Date.now() < removeBy) {
      facts.ownedRootRemoved = removeExactOwnedRoot(a.root, rootIdentity, {
        beforeRemoval: () => Date.now() < removeBy,
        quarantineId: a.approvalSha256,
      });
    }
  }
  const observation = observer?.result();
  console.log(JSON.stringify({ intentSha256: a.intentSha256, ...facts, ...(observation ? { observation } : {}) }));
  return facts.launchAttempts === 1 && (!observation || observation.outcome === "verified")
    && Object.entries(facts).every(([key, value]) => key === "launchAttempts" || value === true) ? 0 : 1;
}

function ownedTimeoutIdentity(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(/\s+/);
    return Number(fields[1]) === process.pid && Number(fields[2]) === pid && /^\d+$/.test(fields[19] ?? "")
      ? fields[19] : null;
  } catch { return null; }
}

function processGroupAbsent(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false;
  try { process.kill(-pid, 0); return false; }
  catch (error) { return error?.code === "ESRCH"; }
}

export function superviseStandingLocalChild({ args, input, options, guard, session, cleanup, disposal,
  canStart = guard,
  spawnImpl = spawn, readIdentity = ownedTimeoutIdentity, killGroup = process.kill,
  now = Date.now, pollMs = 250 }) {
  return new Promise(resolve => {
    if (!canStart() || !(now() < session && session < cleanup && cleanup < disposal)) {
      resolve({ status: null, signal: null, dispatched: false, error: { code: "ENTRY_CLOSED" }, stdout: "" });
      return;
    }
    let child;
    try { child = spawnImpl("/usr/bin/timeout", args, { ...options, detached: true, stdio: ["pipe", "pipe", "ignore"] }); }
    catch { resolve({ status: null, signal: null, dispatched: false, error: { code: "SPAWN_FAILED" }, stdout: "" }); return; }
    const startIdentity = readIdentity(child.pid);
    let output = Buffer.alloc(0), stopReason = startIdentity ? null : "CUSTODY_UNKNOWN";
    let settled = false, escalated = false, exitObserved = false, poll;
    const signal = name => {
      if (exitObserved || !startIdentity || readIdentity(child.pid) !== startIdentity) return false;
      try { killGroup(-child.pid, name); return true; } catch { return false; }
    };
    const finish = result => {
      if (settled) return;
      settled = true;
      clearInterval(poll);
      resolve({ stdout: output.toString("utf8"), processGroup: startIdentity ? child.pid : null, ...result });
    };
    const requestStop = (reason = "STOPPED") => {
      if (stopReason || settled) return;
      stopReason = reason;
      signal("SIGTERM");
    };
    child.stdout.on("data", chunk => {
      if (output.length + chunk.length > 4096) { requestStop(); return; }
      output = Buffer.concat([output, chunk]);
    });
    child.on("error", () => finish({ status: null, signal: null,
      ...(child.pid === undefined ? { dispatched: false } : {}), error: { code: "SPAWN_FAILED" } }));
    child.on("exit", () => { exitObserved = true; });
    child.on("close", (status, exitSignal) => finish({ status, signal: exitSignal,
      exitObserved: Number.isInteger(status) || ["SIGTERM", "SIGKILL"].includes(exitSignal),
      ...(stopReason ? { error: { code: stopReason } } : {}) }));
    child.stdin.on("error", () => requestStop("HANDOFF_ERROR"));
    child.stdin.end(startIdentity ? input : undefined);
    poll = setInterval(() => {
      const time = now();
      if (!guard()) requestStop("REVOKED");
      else if (time >= session) requestStop("SESSION_STOP");
      if (!settled && !escalated && time >= cleanup) {
        escalated = true;
        signal("SIGKILL");
      }
      if (!settled && time >= disposal) {
        child.stdout.destroy();
        child.unref?.();
        finish({ status: null, signal: null, error: { code: "DISPOSAL_DEADLINE" } });
      }
    }, pollMs);
  });
}

export function finalizeStandingLocalCustody({ child, workerEntered, deadline, namespaceAbsent, groupAbsent,
  recover, now = Date.now, sleep = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20) }) {
  if (child?.dispatched === false) {
    const recovered = workerEntered === false && now() < deadline && namespaceAbsent() && recover() === true;
    return { namespaceGone: false, recovered };
  }
  if (!postV74WatchdogExitObserved(child) || now() >= deadline) return { namespaceGone: false, recovered: false };
  const scanDeadline = Math.min(now() + 1000, deadline);
  do {
    if (namespaceAbsent() && groupAbsent(child.processGroup) && now() < deadline) {
      return { namespaceGone: workerEntered === true, recovered: recover() === true };
    }
    if (now() < scanDeadline) sleep();
  } while (now() < scanDeadline);
  return { namespaceGone: false, recovered: false };
}

async function supervise(a) {
  const source = process.env.NAVIA_POST_V74_BUILD_DIR;
  assert.ok(source && path.isAbsolute(source) && fs.realpathSync(source) === source);
  const stat = fs.lstatSync(source);
  assert.ok(stat.isDirectory() && (stat.mode & 0o777) === 0o700 && sameDirectoryIdentity(stat, a.plan.mountBinding.directoryIdentity));
  const logical = POST_V74_EXTENSION.logicalRoot;
  const target = path.join(ROOT, logical);
  const extension = a.extension ?? POST_V74_EXTENSION;
  const sourceStillBound = () => {
    try {
      const build = readExtensionBuildFacts(ROOT, logical, fs, source);
      return fs.realpathSync(source) === source
        && sameDirectoryIdentity(fs.lstatSync(source), a.plan.mountBinding.directoryIdentity)
        && build.fileCount === extension.fileCount && build.manifestSha256 === extension.extensionManifestSha256
        && build.backgroundJsSha256 === extension.backgroundJsSha256;
    } catch { return false; }
  };
  assert.ok(sourceStillBound());
  const host = () => {
    const field = target.replace(/[\t\n \\]/g, char => `\\${char.charCodeAt(0).toString(8).padStart(3, "0")}`);
    assert.ok(!fs.readFileSync("/proc/self/mountinfo", "utf8").split("\n").some(line => line.split(" ")[4] === field));
    return readExtensionBuildFacts(ROOT, logical);
  };
  const hostBefore = host();
  assert.ok(validateFreshOwnedRoot({ ownedRoot: a.root, repositoryRoot: ROOT }) && checkDiskReserve("/tmp").ok);
  const startedAt = Date.now();
  const budget = Math.min(55_000, (a.execution ? a.session : a.expiry - 4000) - startedAt);
  assert.ok(budget >= 52_000);
  const reservation = reservationPath(a);
  assert.ok(absent(reservation) && absent(a.output));
  const slot = `hpreview-post-v74-local-shared-start-${a.localSharedStart}`;
  if (a.execution) {
    let reserved = false;
    let lineageClaimed = false;
    assert.ok(claimPreviewAuthorityEnvelope({ ...a.execution.claim,
      storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY,
      onReserved: () => { reserved = true; },
      canStart: () => {
        if (((a.postV105 || a.postV106 || a.postV107 || a.postV108) && !a.staticAdmission()) || !a.stillBound(a.latest)
            || (a.postV79 && !sourceStillBound())) return false;
        if (!(a.postV80 || a.postV81 || a.postV82 || a.postV83 || a.postV84 || a.postV85 || a.postV86 || a.postV87 || a.postV88 || a.postV89 || a.postV90 || a.postV91 || a.postV92 || a.postV93 || a.postV94 || a.postV95 || a.postV96 || a.postV97 || a.postV98 || a.postV99 || a.postV100 || a.postV101 || a.postV102 || a.postV103 || a.postV104 || a.postV105 || a.postV106 || a.postV107 || a.postV108) || !reserved) return true;
        lineageClaimed ||= claimV80LocalLineage({ storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY,
          intent: a.execution.claim.intent, postV81: a.postV81, postV82: a.postV82, postV83: a.postV83, postV84: a.postV84, postV85: a.postV85, postV86: a.postV86, postV87: a.postV87, postV88: a.postV88, postV89: a.postV89, postV90: a.postV90, postV91: a.postV91, postV92: a.postV92, postV93: a.postV93, postV94: a.postV94, postV95: a.postV95, postV96: a.postV96, postV97: a.postV97, postV98: a.postV98, postV99: a.postV99, postV100: a.postV100, postV101: a.postV101, postV102: a.postV102, postV103: a.postV103, postV104: a.postV104, postV105: a.postV105, postV106: a.postV106, postV107: a.postV107, postV108: a.postV108 });
        return lineageClaimed && Date.now() < a.latest;
      } }).ok);
  } else {
    assert.ok(claimPreviewAttempt({ storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY, runId: slot,
      authorizationId: slot, planSha256: a.planSha256, deleteByUtc: a.plan.expiresAtUtc }));
  }
  const reservationSha256 = save(path.dirname(reservation), path.basename(reservation), reservationRecord(a));
  fs.mkdirSync(a.output, { mode: 0o700 });
  const challenge = randomBytes(32);
  const owned = createOwnedOperationRoots(a.root, { beforeRemoval: () => Date.now() < a.expiry });
  assert.ok(owned.ok);
  let child;
  let namespaceGone = false;
  try {
    save(a.output, "dispatch.json", { planSha256: a.planSha256, approvalSha256: a.approvalSha256,
      challengeSha256: sha(challenge), rootIdentity: owned.rootIdentity });
    const args = ["--kill-after=3s", `${budget / 1000}s`, "/usr/bin/unshare",
    "--user", "--map-current-user", "--keep-caps", "--mount", "--net", "--pid", "--fork", "--kill-child",
    "--mount-proc", "--propagation", "private", "/bin/sh", "-eu", "-c",
    '/usr/bin/mount --bind "$1" "$2"; /usr/bin/mount -o remount,bind,ro "$2"; shift 2; exec /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- "$@"',
    "post-v74-isolation", source, target, process.execPath, ENTRY, "--worker"];
    const options = { cwd: ROOT, env: safeEnv() };
    const currentDebit = () => qualificationLineageMatches(a) && (!a.postV79
      || previewAuthorityClaimMatches({ ...a.execution.claim, now: startedAt, storeIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY }));
    const qualificationStillBound = standingQualificationBoundary({
      currentDebit, stillBound: a.stillBound, checkBuild: a.postV79 ? sourceStillBound : null,
    });
    child = a.execution ? await superviseStandingLocalChild({ args, input: challenge, options,
      canStart: () => qualificationStillBound(a.latest), guard: qualificationStillBound,
      session: a.session, cleanup: a.cleanup, disposal: a.expiry })
      : spawnSync("/usr/bin/timeout", args,
        { ...options, input: challenge, encoding: "utf8", maxBuffer: 4096, timeout: budget + 3500 });
  } finally {
    const workerEntered = !absent(path.join(a.output, "worker-attempt.json"));
    const watchdogExited = postV74WatchdogExitObserved(child);
    // Missing cleanupBy is a no-go, not permission to leave owned residue.
    const removeBy = a.expiry;
    const namespaceAbsent = () => recordedNamespaceGone(a.output, workerEntered);
    const recover = () => recoverPostV74LocalRoot({ root: a.root, identity: owned.rootIdentity,
      quarantineId: a.approvalSha256, deadline: removeBy, namespaceGone: true });
    if (!child) recover();
    else if (a.execution) {
      ({ namespaceGone } = finalizeStandingLocalCustody({ child, workerEntered, deadline: removeBy,
        namespaceAbsent, groupAbsent: processGroupAbsent, recover }));
    } else {
      const scanDeadline = Math.min(Date.now() + 1000, removeBy);
      let gone = watchdogExited && namespaceAbsent();
      while (watchdogExited && !gone && Date.now() < scanDeadline) {
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
        gone = namespaceAbsent();
      }
      namespaceGone = gone && workerEntered;
      if (gone) recover();
    }
  }
  let facts;
  try { facts = parseStrictJson(child.stdout?.trim()); } catch { /* Unknown child result is not a pass. */ }
  const closed = child.status === 0 && child.signal === null && !child.error;
  const bound = facts?.intentSha256 === a.intentSha256;
  let exactRootAbsent = false;
  let hostBuildUnchanged = false;
  try { exactRootAbsent = absent(a.root) && absent(path.join("/tmp", `.${a.plan.rootBasename}.cleanup-${a.approvalSha256}`)); }
  catch { /* Inaccessible custody cannot establish cleanup. */ }
  try { hostBuildUnchanged = JSON.stringify(hostBefore) === JSON.stringify(host()); }
  catch { /* Missing host evidence is a no-go. */ }
  const finishedAt = Date.now();
  if (a.execution) {
    const record = {
      schemaVersion: "navia-hpreview-standing-local-receipt/v1", runId: a.plan.runId,
      planSha256: a.planSha256, envelopeSha256: a.execution.claim.expectedSha256,
      previousCloseoutSha256: a.execution.claim.previousCloseoutSha256,
      browserExecutableSha256: a.plan.browserIdentity.executableSha256,
      extensionManifestSha256: a.plan.extensionManifestSha256, backgroundJsSha256: a.plan.backgroundJsSha256,
      startedAtUtc: iso(startedAt), finishedAtUtc: iso(finishedAt), exitCode: child.status,
      launchAttempts: bound ? facts.launchAttempts : null, namespaceExited: closed && namespaceGone,
      exitObserved: postV74WatchdogExitObserved(child), browserClosed: bound && facts.browserClosed === true,
      scratchRemoved: bound && facts.ownedRootRemoved === true && exactRootAbsent, ownedRootRemoved: exactRootAbsent,
      hostBuildUnchanged, muted: bound && facts.muted === true, localPageVerified: bound && facts.localPageVerified === true,
      exactWorkerVerified: bound && facts.exactWorkerVerified === true,
    };
    if (a.postV86 || a.postV87 || a.postV88 || a.postV89 || a.postV90 || a.postV91 || a.postV92 || a.postV93 || a.postV94 || a.postV95 || a.postV96 || a.postV97 || a.postV98 || a.postV99 || a.postV100 || a.postV101 || a.postV102 || a.postV103 || a.postV104 || a.postV105 || a.postV106 || a.postV107 || a.postV108) {
      const observation = normalizeObserverResult(bound ? facts.observation : null);
      const observerDigest = save(a.output, "browser-observer.json", {
        schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: a.plan.runId,
        planSha256: a.planSha256, ...observation, rootAbsent: exactRootAbsent, exitObserved: record.exitObserved,
      });
      fs.writeFileSync(path.join(a.output, "BROWSER_OBSERVER.sha256"),
        `${observerDigest}  browser-observer.json\n`, { flag: "wx", mode: 0o600 });
    }
    const receiptBytes = Buffer.from(JSON.stringify(record, null, 2) + "\n");
    const receiptSha256 = sha(receiptBytes);
    const manifestBytes = Buffer.from(`${receiptSha256}  qualification.json\n`);
    if (!standingQualificationReceiptAdmitted({ admission: a, sourceStillBound, receiptBytes, manifestBytes,
      receiptSha256, finishedAt })) {
      save(a.output, "qualification-no-go.json", { ...record, schemaVersion: "navia-hpreview-standing-local-no-go/v1" });
      return 1;
    }
    assert.equal(save(a.output, "qualification.json", record), receiptSha256);
    fs.writeFileSync(path.join(a.output, "PAYLOAD_MANIFEST.sha256"), manifestBytes, { flag: "wx", mode: 0o600 });
    return 0;
  }
  const record = { schemaVersion: "navia-hpreview-post-v74-qualification/v1", intentSha256: a.intentSha256,
    planSha256: a.planSha256, reviewSha256: a.reviewSha256, approvalSha256: a.approvalSha256,
    browserExecutableSha256: a.plan.browserIdentity.executableSha256, extensionManifestSha256: a.plan.extensionManifestSha256,
    backgroundJsSha256: a.plan.backgroundJsSha256, startedAtUtc: iso(startedAt), finishedAtUtc: iso(finishedAt),
    localSharedStart: a.localSharedStart, reservationSha256, exitCode: child.status,
    exitObserved: Number.isInteger(child.status) && !child.error, namespaceExited: closed,
    browserClosed: bound && facts.browserClosed === true, scratchRemoved: bound && facts.ownedRootRemoved === true && exactRootAbsent,
    ownedRootRemoved: exactRootAbsent, hostBuildUnchanged,
    diagnostic: { launchAttempts: bound ? facts.launchAttempts : null, muted: bound && facts.muted === true,
      localPageVerified: bound && facts.localPageVerified === true, exactWorkerVerified: bound && facts.exactWorkerVerified === true } };
  if (!validatePostV74QualificationReceipt(record, { plan: a.plan, planSha256: a.planSha256,
    reviewSha256: a.reviewSha256, nowMs: finishedAt })) {
    save(a.output, "qualification-no-go.json", { ...record, schemaVersion: "navia-hpreview-post-v74-qualification-no-go/v1" });
    return 1;
  }
  const digest = save(a.output, "qualification.json", record);
  fs.writeFileSync(path.join(a.output, "PAYLOAD_MANIFEST.sha256"), `${digest}  qualification.json\n`, { flag: "wx", mode: 0o600 });
  return 0;
}

function qualificationLineageMatches(admission, store, storeIdentity = ROUTE_A_ATTEMPT_STORE_IDENTITY) {
  return !(admission.postV80 || admission.postV81 || admission.postV82 || admission.postV83 || admission.postV84 || admission.postV85 || admission.postV86 || admission.postV87 || admission.postV88 || admission.postV89 || admission.postV90 || admission.postV91 || admission.postV92 || admission.postV93 || admission.postV94 || admission.postV95 || admission.postV96 || admission.postV97 || admission.postV98 || admission.postV99 || admission.postV100 || admission.postV101 || admission.postV102 || admission.postV103 || admission.postV104 || admission.postV105 || admission.postV106 || admission.postV107 || admission.postV108)
    || v80LocalLineageMatches({ store, storeIdentity, planSha256: admission.planSha256, deleteByUtc: admission.plan.deleteByUtc,
      postV81: admission.postV81, postV82: admission.postV82, postV83: admission.postV83, postV84: admission.postV84, postV85: admission.postV85, postV86: admission.postV86, postV87: admission.postV87, postV88: admission.postV88, postV89: admission.postV89, postV90: admission.postV90, postV91: admission.postV91, postV92: admission.postV92, postV93: admission.postV93, postV94: admission.postV94, postV95: admission.postV95, postV96: admission.postV96, postV97: admission.postV97, postV98: admission.postV98, postV99: admission.postV99, postV100: admission.postV100, postV101: admission.postV101, postV102: admission.postV102, postV103: admission.postV103, postV104: admission.postV104, postV105: admission.postV105, postV106: admission.postV106, postV107: admission.postV107, postV108: admission.postV108 });
}

export function standingQualificationReceiptAdmitted({ admission, sourceStillBound, receiptBytes, manifestBytes,
  receiptSha256, finishedAt, store, storeIdentity = ROUTE_A_ATTEMPT_STORE_IDENTITY, clock = Date.now }) {
  return admission.stillBound() && (!admission.postV79 || sourceStillBound())
    && validateStandingLocalReceipt({ receiptBytes, manifestBytes, receiptSha256,
      execution: admission.execution, store, storeIdentity, now: finishedAt })
    && qualificationLineageMatches(admission, store, storeIdentity) && clock() < admission.cleanup;
}

export function standingQualificationBoundary({ currentDebit, stillBound, checkBuild = null, clock = Date.now }) {
  return (deadline) => currentDebit() && stillBound(deadline) && (checkBuild === null || checkBuild())
    && (deadline === undefined || clock() < deadline);
}

if (process.argv[1] && path.resolve(process.argv[1]) === ENTRY) {
  try {
    const mode = process.argv[2];
    assert.ok(process.argv.length === 3 && ["--validate", "--supervisor", "--worker"].includes(mode));
    const a = admission();
    if (mode === "--validate") {
      const ready = absent(a.output) && absent(reservationPath(a));
      console.log(JSON.stringify({ ready, launched: false, intentSha256: a.intentSha256 }));
      process.exitCode = ready ? 0 : 2;
    }
    else process.exitCode = mode === "--supervisor" ? await supervise(a) : await runWorker(a);
  } catch {
    console.log(JSON.stringify({ ready: false, failureCode: "POST_V74_LOCAL_QUALIFICATION_REFUSED" }));
    process.exitCode = 2;
  }
}
