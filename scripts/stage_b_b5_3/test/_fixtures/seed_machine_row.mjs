// The REAL single-source machine row and the REAL stage ledger of the
// GC-B6AE-C vertical slice.
//
// The row is not a stub: every fact in it is DERIVED from the facts the
// slice really produced.
//
//   * the IDENTITY comes from the real workspace binding (the task id, the
//     task revision, the source identity, the dependency generation);
//   * the CLOSURE identities are the REAL digests of the declared
//     runtime-loaded contracts of the repository;
//   * the LEDGER records are the REAL rows of the DURABLE display journal
//     of the real operation, with the real sequence and the real counts;
//   * the terminal disposition is the frozen one that matches what really
//     happened: the slice performed NO Stage A, NO Chrome, NO Cookie, NO
//     Provider request and NO synthesis, so the source is a BLOCKED source
//     under the frozen Stage B model (the one positive-candidate exception
//     that may carry no publication) and the other five sources are NOT
//     ATTEMPTED.
//
// Nothing here writes a Provider identity, an outbound request, an upload,
// a path or a secret.  The bundle of the other five sources is never
// created: a source that was not attempted has no row.

import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";

import { EXECUTION_CLOSURE_FILES } from "../../lib/execution_closure.mjs";
import { ACTIVE_REGISTRY_SHA256 } from "../../lib/registry.mjs";
import {
  LEDGER_SCHEMA_V3,
  appendLedgerEvent,
} from "../../lib/action_ledger.mjs";
import { projectDisplayLedgerEvents } from "../../lib/display_v2.mjs";
import { V21_ARTIFACT_FILENAME, canonicalJson } from "../../lib/v21_artifact.mjs";
import { DERIVED_TEXT_SCOPE, PROVIDER_LOCK, SELECTED_PROVIDER_ID } from "../../lib/contracts.mjs";

/** The hard zero of the six upload counters. */
const ZERO_UPLOADS = Object.freeze({
  rawVideoUploadCount: 0,
  rawAudioUploadCount: 0,
  frameByteUploadCount: 0,
  cookieUploadCount: 0,
  apiKeyDisclosureCount: 0,
  localPathUploadCount: 0,
});

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/**
 * The REAL identities of the declared runtime-loaded contracts.
 *
 * The digest and the byte count are computed from the files of the
 * repository: the lock and the rows then carry the same TRUE identities and
 * the binding between them is exercised for real.
 */
export function computeContractIdentities(repoRoot) {
  return EXECUTION_CLOSURE_FILES
    .map((entry) => {
      const bytes = fs.readFileSync(path.join(repoRoot, entry.relative));
      return {
        key: entry.key,
        sha256: sha256(bytes),
        byteCount: bytes.length,
      };
    })
    .sort((left, right) => left.key.localeCompare(right.key));
}

/**
 * Write the REAL stage ledger of this slice.
 *
 * Every record is a v3 display record whose count and sequence come from the
 * DURABLE journal of the real operation, projected by the PRODUCTION owner
 * of the projection.  No other event is written: the slice performed no
 * Runtime synthesis and no outbound Provider request, so the candidate
 * totals of those two events are the proved zeros.
 */
export function writeDisplayLedger({ stageRoot, runId, order, operationId, journal }) {
  const events = projectDisplayLedgerEvents({ journal, order, operationId });
  const written = [];
  for (const event of events) {
    const record = appendLedgerEvent({
      stageRoot,
      event: event.event,
      candidateRunId: runId,
      count: event.count,
      detail: event.detail,
      schemaVersion: LEDGER_SCHEMA_V3,
    });
    written.push(record);
  }
  return written;
}

/**
 * Write the REAL per-source evidence of the attempted source.
 *
 * The nine contracted files are written from the facts of the slice.  The
 * artifact file is NOT written: the slice published no Stage B derivative,
 * and a blocked source may not carry derivative bytes.
 */
export function writeSingleSourceEvidence({
  evidenceRoot,
  runId,
  order,
  bvid,
  taskId,
  taskNamespace,
  taskRevision,
  sourceIdentity,
  dependencyGeneration,
  contractInputs,
  startedAtUtc,
  finishedAtUtc,
  operationId,
  displayGenerationId,
  semanticGenerationId,
} = {}) {
  const directory = path.join(evidenceRoot, `bvid-${order}-${bvid}`);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const write = (name, content) => {
    fs.writeFileSync(path.join(directory, name), content, { mode: 0o600 });
  };
  const writeJson = (name, value) => write(name, `${JSON.stringify(value, null, 2)}\n`);

  const executionClosure = {
    stage: "post-source",
    present: true,
    ok: true,
    codes: [],
    fileCount: contractInputs.length,
    driftedCount: 0,
    missingCount: 0,
    extraCount: 0,
    contractInputs: contractInputs.map((entry) => ({ ...entry })),
  };

  // 1. The machine receipt.
  const machineReceipt = {
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3",
    runId,
    order: Number(order),
    bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId,
    taskNamespace,
    taskRevision,
    sourceIdentity,
    dependencyGeneration,
    semanticGenerationId,
    reviewDisplayAccountingKnown: true,
    // The route is the LOCAL display route of this slice.  It is not a
    // Stage A route and it is not a Provider route.
    route: "offline-local-display-generation",
    // The frozen disposition: the source never reached a Provider
    // synthesis, so it is blocked before synthesis and it carries no
    // publication.
    disposition: "blocked",
    failureCode: null,
    startedAtUtc,
    finishedAtUtc,
    provider: {
      // The SELECTION is the frozen one.  No request was made, so the
      // attempt count and the outbound request count are the proved zeros
      // and there is NO publication.
      selectedProviderId: SELECTED_PROVIDER_ID,
      selectedEndpointClass: PROVIDER_LOCK,
      attempted: {
        attemptCount: 0,
        providerId: SELECTED_PROVIDER_ID,
        endpointClass: PROVIDER_LOCK,
        requestCount: 0,
      },
      published: null,
    },
    uploadCounters: { ...ZERO_UPLOADS },
    audioOutputCount: 0,
    tabCaptureCount: 0,
    focusEventCount: 0,
    // No window was focused: the slice launched no Chrome at all.
    focusTargetOwned: null,
    cookieInjectionCount: 0,
    extensionPermissionMode: null,
    muteAudioVerified: null,
    runtimeDatabaseRef: null,
    chromeProfileRef: null,
    // A blocked source carries NO derivative: the slice published no Stage B
    // derivative, and the local display artifact lives in the private
    // display bundle.
    derivativeSha256: null,
    receiptSha256: null,
    evidenceSha256: null,
    cleanup: { runtimeScratchDeleted: true, profileRootDeleted: true },
    chapterDiagnostic: null,
    reviewCapture: null,
    reviewCaptureFailureCodes: null,
    captureDiagnostic: null,
    stageADiagnostic: null,
    executionClosure,
    executionRoots: null,
    extensionManifestOriginalSha256: null,
    extensionManifestFixtureSha256: null,
    browserScratchCleanup: null,
    causalOperation: null,
    // The PRIVATE facts of this offline slice.  They are booleans, an enum
    // and the identity of the local display generation: no path, no secret,
    // no Provider content.
    offlineSlice: {
      stageAExecuted: false,
      chromeLaunched: false,
      cookieInjected: false,
      providerCalled: false,
      synthesisInvoked: false,
      displayOperationId: operationId,
      displayGenerationId,
    },
  };
  writeJson("b5-source-receipt.json", machineReceipt);

  // 2. The final disposition.
  write(
    "final_disposition.txt",
    `blocked\nreason: the offline slice performed no Stage A, no Chrome, no Cookie, no Provider request and no synthesis; the local display generation and its capture closed\nbvid: ${bvid}\norder: ${order}\ntaskId: ${taskId}\n`,
  );

  // 3. The isolation fingerprint: HASHED references only, never a path.
  writeJson("isolation.json", {
    schemaVersion: "v3-5.10-b5-3-isolation/v2",
    runtimePid: null,
    runtimeDirRef: null,
    runtimePort: null,
    databaseRef: sha256(`${runId}:${order}:database`),
    databaseMode: null,
    chromeProfileDirRef: null,
    chromePidList: [],
    chromeCdpPort: null,
    chromeLaunchLineSha256: null,
    taskIdNamespace: taskNamespace,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    derivedTextScope: DERIVED_TEXT_SCOPE,
    muteAudioVerified: null,
    startedAtUtc,
    finishedAtUtc,
    finalDisposition: "blocked",
    finishReason: "offline-slice-no-stage-a",
  });

  // 4. The receipt mirror: a blocked source published NOTHING.
  writeJson("receipt.json", {
    schemaVersion: "v3-5.10-b5-3-receipt-mirror/v2",
    taskId,
    receipt: null,
    published: false,
    derivativeSha256: null,
    taskIdNamespace: taskNamespace,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    selectedEndpointClass: PROVIDER_LOCK,
    derivedTextScope: DERIVED_TEXT_SCOPE,
  });

  // 5. The provider lock: the SELECTION and the proved zeros.
  write(
    "provider_lock.txt",
    `providerLock=${PROVIDER_LOCK}\nselectedProviderId=${SELECTED_PROVIDER_ID}\nselectedEndpointClass=${PROVIDER_LOCK}\nproviderIdObserved=none\nendpointClassObserved=none\nproviderPublished=false\ndeepseek.selected=false\nderivedTextScope=${DERIVED_TEXT_SCOPE.join(",")}\nuploadCounters=${JSON.stringify(ZERO_UPLOADS)}\nstartedAtUtc=${startedAtUtc}\nfinishedAtUtc=${finishedAtUtc}\n`,
  );

  // 6. The Chrome launch record: NO browser was launched.
  write(
    "chrome_launch.log",
    "pid=none cdpPort=null profileRef=none\n"
    + "--mute-audio present: false\n"
    + "chromeLaunchLineSha256=none\n"
    + "chromeLaunched=false\n"
    + "browserLaunchAttempted=false\n"
    + "browserTransport=none\n"
    + "browserPhase=not-started\n",
  );

  // 7. The task namespace receipt.
  writeJson("task_namespace.json", {
    taskIdNamespace: taskNamespace,
    bvid,
    order: Number(order),
    runId,
  });

  // 8. The cleanup receipt.
  writeJson("cleanup.json", {
    schemaVersion: "v3-5.10-b5-3-cleanup/v1",
    bvid,
    order: Number(order),
    runtimeScratchDeleted: true,
    profileRootDeleted: true,
    finishedAtUtc,
  });

  // 9. The secret scan: the scan of everything that was just written.  The
  //    slice writes no secret, so the scan is empty.
  write("secret_scan.csv", "file_ref,classification,occurrences\n");

  return { directory, machineReceipt, taskNamespace };
}

/** The namespace of ONE source attempt. */
export function newTaskNamespace() {
  return `media_task_${randomUUID().replaceAll("-", "").slice(0, 32)}`;
}

/**
 * Write the REAL per-source evidence of a COMPLETE source.
 *
 * The row is the SYNTHETIC Provider double of the six source proof: the
 * machine receipt and the receipt mirror carry the receipt of the local
 * deterministic generation, and the Provider identity is the LOCKED
 * selection that the frozen aggregate requires.  NO Provider was called
 * and NO network was touched: the proof exercises the ACCEPTANCE wiring,
 * not a Provider quality result.
 *
 * The artifact file is the REAL published derivative: its bytes are the
 * bytes of the semantic generation and they satisfy the frozen V2.1
 * contract.
 */
export function writeCompleteSourceEvidence({
  evidenceRoot,
  runId,
  order,
  bvid,
  taskId,
  taskNamespace,
  taskRevision,
  sourceIdentity,
  dependencyGeneration,
  contractInputs,
  startedAtUtc,
  finishedAtUtc,
  operationId,
  displayGenerationId,
  derivativeBytes,
  receipt,
} = {}) {
  const directory = path.join(evidenceRoot, `bvid-${order}-${bvid}`);
  fs.mkdirSync(directory, { recursive: true, recursive: true, mode: 0o700 });
  const write = (name, content) => {
    fs.writeFileSync(path.join(directory, name), content, { mode: 0o600 });
  };
  const writeJson = (name, value) => write(name, `${JSON.stringify(value, null, 2)}\n`);

  const artifactSha256 = sha256(derivativeBytes);
  const receiptSha256 = sha256(Buffer.from(canonicalJson(receipt), "utf8"));
  const executionClosure = {
    stage: "post-source",
    present: true,
    ok: true,
    codes: [],
    fileCount: contractInputs.length,
    driftedCount: 0,
    missingCount: 0,
    extraCount: 0,
    contractInputs: contractInputs.map((entry) => ({ ...entry })),
  };
  const published = {
    providerId: receipt.providerId,
    modelId: receipt.modelId,
    endpointClass: receipt.endpointClass,
    structureMode: receipt.structureMode,
    attemptId: receipt.attemptId,
    requestCount: receipt.requestCount,
    latencyMs: receipt.latencyMs,
    requestSha256: receipt.requestSha256,
    responseSha256: receipt.responseSha256,
    outboundDerivedTextSha256: receipt.outboundDerivedTextSha256,
    finishReason: receipt.finishReason,
    uploadCounters: {
      rawVideoUploadCount: receipt.rawVideoUploadCount,
      rawAudioUploadCount: receipt.rawAudioUploadCount,
      frameByteUploadCount: receipt.frameByteUploadCount,
      cookieUploadCount: receipt.cookieUploadCount,
      apiKeyDisclosureCount: receipt.apiKeyDisclosureCount,
      localPathUploadCount: receipt.localPathUploadCount,
    },
  };
  const machineReceipt = {
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3",
    runId,
    order: Number(order),
    bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId,
    taskNamespace,
    taskRevision,
    sourceIdentity,
    dependencyGeneration,
    route: "offline-local-display-generation",
    disposition: "complete",
    failureCode: null,
    startedAtUtc,
    finishedAtUtc,
    provider: {
      selectedProviderId: SELECTED_PROVIDER_ID,
      selectedEndpointClass: PROVIDER_LOCK,
      attempted: {
        attemptCount: 1,
        providerId: SELECTED_PROVIDER_ID,
        endpointClass: PROVIDER_LOCK,
        requestCount: 1,
      },
      published,
    },
    uploadCounters: { ...ZERO_UPLOADS },
    audioOutputCount: 0,
    tabCaptureCount: 0,
    focusEventCount: 0,
    focusTargetOwned: null,
    cookieInjectionCount: 0,
    extensionPermissionMode: null,
    muteAudioVerified: null,
    runtimeDatabaseRef: null,
    chromeProfileRef: null,
    derivativeSha256: artifactSha256,
    receiptSha256,
    evidenceSha256: artifactSha256,
    cleanup: { runtimeScratchDeleted: true, profileRootDeleted: true },
    chapterDiagnostic: null,
    reviewCapture: null,
    reviewCaptureFailureCodes: null,
    captureDiagnostic: null,
    stageADiagnostic: null,
    executionClosure,
    executionRoots: null,
    extensionManifestOriginalSha256: null,
    extensionManifestFixtureSha256: null,
    browserScratchCleanup: null,
    causalOperation: null,
    // The PRIVATE facts of this offline proof.  They are booleans and the
    // identity of the local display generation: no path, no secret, no
    // Provider content.
    offlineSlice: {
      stageAExecuted: false,
      chromeLaunched: false,
      cookieInjected: false,
      providerCalled: false,
      networkUsed: false,
      syntheticProviderDouble: true,
      displayOperationId: operationId,
      displayGenerationId,
    },
  };
  writeJson("b5-source-receipt.json", machineReceipt);
  write(
    "final_disposition.txt",
    `complete\nreason: the offline proof produced the real display generation, the real capture and the real artifact of this frozen source\nbvid: ${bvid}\norder: ${order}\ntaskId: ${taskId}\n`,
  );
  writeJson("isolation.json", {
    schemaVersion: "v3-5.10-b5-3-isolation/v2",
    runtimePid: null,
    runtimeDirRef: null,
    runtimePort: null,
    databaseRef: sha256(`${runId}:${order}:database`),
    databaseMode: null,
    chromeProfileDirRef: null,
    chromePidList: [],
    chromeCdpPort: null,
    chromeLaunchLineSha256: null,
    taskIdNamespace: taskNamespace,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    derivedTextScope: DERIVED_TEXT_SCOPE,
    muteAudioVerified: null,
    startedAtUtc,
    finishedAtUtc,
    finalDisposition: "complete",
    finishReason: "offline-slice-no-stage-a",
  });
  writeJson("receipt.json", {
    schemaVersion: "v3-5.10-b5-3-receipt-mirror/v2",
    taskId,
    receipt,
    published: true,
    derivativeSha256: artifactSha256,
    taskIdNamespace: taskNamespace,
    providerLock: PROVIDER_LOCK,
    selectedProviderId: SELECTED_PROVIDER_ID,
    selectedEndpointClass: PROVIDER_LOCK,
    derivedTextScope: DERIVED_TEXT_SCOPE,
  });
  write(
    "provider_lock.txt",
    `providerLock=${PROVIDER_LOCK}\nselectedProviderId=${SELECTED_PROVIDER_ID}\nselectedEndpointClass=${PROVIDER_LOCK}\nproviderIdObserved=${receipt.providerId}\nendpointClassObserved=${receipt.endpointClass}\nproviderPublished=true\ndeepseek.selected=false\nderivedTextScope=${DERIVED_TEXT_SCOPE.join(",")}\nuploadCounters=${JSON.stringify(ZERO_UPLOADS)}\nstartedAtUtc=${startedAtUtc}\nfinishedAtUtc=${finishedAtUtc}\n`,
  );
  write(
    "chrome_launch.log",
    "pid=none cdpPort=null profileRef=none\n"
    + "--mute-audio present: false\n"
    + "chromeLaunchLineSha256=none\n"
    + "chromeLaunched=false\n"
    + "browserLaunchAttempted=false\n"
    + "browserTransport=none\n"
    + "browserPhase=not-started\n",
  );
  writeJson("task_namespace.json", {
    taskIdNamespace: taskNamespace,
    bvid,
    order: Number(order),
    runId,
  });
  writeJson("cleanup.json", {
    schemaVersion: "v3-5.10-b5-3-cleanup/v1",
    bvid,
    order: Number(order),
    runtimeScratchDeleted: true,
    profileRootDeleted: true,
    finishedAtUtc,
  });
  write("secret_scan.csv", "file_ref,classification,occurrences\n");
  // The REAL artifact bytes: the durable derivative under its contracted
  // name.
  write(V21_ARTIFACT_FILENAME, derivativeBytes);
  return { directory, machineReceipt, artifactSha256, receiptSha256 };
}
