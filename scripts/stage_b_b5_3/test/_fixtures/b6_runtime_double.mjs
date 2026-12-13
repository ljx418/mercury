// The SHARED Runtime double of the B-6 offline harness.
//
// It publishes a CONTRACT-SHAPED derivative, serves the PUBLIC workspace
// route and the AUTHENTICATED thumbnail route, and writes the derived
// evidence into the runner-owned private root exactly where the production
// materializer writes it.
//
// It is the SAME double for every case that drives the REAL runner
// (`run_one_bvid.mjs`): the lifecycle cases and the browser-scratch cleanup
// cases may never disagree about what the runner saw.
//
// No Chrome, no Provider, no download, no real Runtime media task: the
// double serves the routes and the derived evidence is synthetic.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";

import { canonicalJson, sha256Hex } from "../../lib/v21_artifact.mjs";
import { FROZEN_SIX } from "../../lib/registry.mjs";
import { buildV21Artifact, frozenReceipt } from "./contract_shaped_stub.mjs";
import { PNG_BYTES } from "./b6_bundle_fixture.mjs";
import { completeDisplayCaptureFixture } from "./complete_display_capture_fixture.mjs";

// The AUTHORED, FROZEN and COHERENT v2 capture inputs.
//
// The factory of the existing fixture module provides the valid
// derivativeBytes, the semantic projection, the binding, the manifest, the
// operation and the frames.  The double publishes EXACTLY those facts, so
// the v2 owner is entered with a valid bundle and no field is guessed.
const DISPLAY_FIXTURE = completeDisplayCaptureFixture();

// The SYNTHETIC task identity of the v1 family.  It is UNCHANGED: the v1
// path of the double keeps its historical facts.
export const TASK_ID = `media_task_${"e".repeat(32)}`;
// The AUTHORED task identity of the frozen v2 bundle.  It is DERIVED from
// the authored fixture and never guessed.
export const AUTHORED_TASK_ID = DISPLAY_FIXTURE.source.taskId;
// The SEMANTIC GENERATION of the v2 family. It is DERIVED from the authored
// binding of the frozen bundle and never guessed.
export const SEMANTIC_GENERATION_ID = DISPLAY_FIXTURE.manifest.binding.semanticGenerationId;
// The OPERATION identity of the authored bundle.  It is DERIVED from the
// authored operation and never guessed.
export const AUTHORED_OPERATION_ID = DISPLAY_FIXTURE.operation.operationId;
export const EVIDENCE = [
  { kind: "transcript", startMs: 0, text: "第一段派生字幕文本，说明视频背景与要处理的问题。" },
  { kind: "frame", startMs: 100, text: "选中画面 1280x720，内容哈希 b6a0frame00a1b2c3d4" },
  { kind: "transcript", startMs: 1000, text: "第二段派生字幕文本，说明视频结论与适用边界。" },
  { kind: "frame", startMs: 1100, text: "选中画面 1280x720，内容哈希 b6a0frame11a1b2c3d4" },
];

function normalized(text) {
  return text.split(/\s+/).filter(Boolean).join(" ");
}

/**
 * The Runtime double.
 *
 * It publishes a CONTRACT-SHAPED derivative, serves the PUBLIC workspace
 * route and the AUTHENTICATED thumbnail route, and writes the derived
 * evidence into the runner-owned private root exactly where the production
 * materializer writes it.
 */
export function startDouble({
  mediaTaskRoot,
  workspaceAvailable = true,
  thumbnailAvailable = true,
  catalogHashMismatch = false,
  synthesizeFailureCode = null,
  bvid = FROZEN_SIX[0].bvid,
  sourceIdentity = `portal:bilibili:${bvid}:41828944992:p1`,
  holdWorkspaceBody = false,
  cancelAcknowledges = false,
  holdDisplayPoll = false,
  displayFamily = "v1",
}) {
  const privateRoot = path.join(mediaTaskRoot, "product-evidence");
  // The TASK identity of THIS double.  The v1 family publishes the
  // historical synthetic identity and the v2 family publishes the
  // AUTHORED identity of the frozen bundle.  The two identities are never
  // mixed and no identity is guessed.
  const authored = displayFamily === "v2";
  const taskId = authored ? AUTHORED_TASK_ID : TASK_ID;
  // The OBSERVED facts of the double: the cancellation requests it received
  // and the state of the routes that are holding a response.
  const cancellations = [];
  const state = { workspaceHeld: false, displayPollHeld: false, requests: [] };
  const catalog = [];
  // The evidence of the AUTHORED bundle: the identifiers, the digests and
  // the relative refs of the frozen fixture.
  const authoredEvidence = authored ? (DISPLAY_FIXTURE.semanticProjection?.evidenceCatalog ?? []) : [];
  for (const record of authoredEvidence) {
    const relative = record.relativeArtifactRef;
    // The AUTHORED text of the frozen record: the `excerpt` of the
    // projection is a TRUNCATED view of it and the DERIVED TEXT is the
    // real byte content of the record.  The digest of the record belongs to
    // that text and never to the projection.
    const authoredRecord = (DISPLAY_FIXTURE.evidence ?? []).find(
      (item) => item.evidenceId === record.evidenceId,
    );
    const payload = {
      text: authoredRecord?.text ?? record.excerpt ?? "",
      contentSha256: record.contentSha256,
    };
    if (record.thumbnailAvailable) {
      const evidenceId = record.evidenceId;
      const authoredThumbnail = (DISPLAY_FIXTURE.thumbnails ?? []).find(
        (item) => item.evidenceId === evidenceId,
      );
      const thumbnailRelative = `evidence/${taskId}/frames/${evidenceId}.png`;
      fs.mkdirSync(path.dirname(path.join(privateRoot, thumbnailRelative)), { recursive: true, mode: 0o700 });
      fs.writeFileSync(path.join(privateRoot, thumbnailRelative), authoredThumbnail?.bytes ?? PNG_BYTES);
      payload.thumbnailRelativeRef = thumbnailRelative;
    }
    fs.mkdirSync(path.dirname(path.join(privateRoot, relative)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      path.join(privateRoot, relative),
      JSON.stringify(payload, { ensureAscii: false, sortKeys: true, separators: (",", ":") }),
    );
    catalog.push({
      evidenceId: record.evidenceId,
      taskId,
      kind: record.kind,
      timestampStartMs: record.timestampStartMs,
      timestampEndMs: record.timestampEndMs,
      contentSha256: record.contentSha256,
      relativeArtifactRef: relative,
      thumbnailAvailable: record.thumbnailAvailable === true,
    });
  }
  if (!authored) {
    // The v1 family publishes its HISTORICAL synthetic evidence: the
    // authored bundle never replaces the v1 facts of the double.
    for (const [index, item] of EVIDENCE.entries()) {
      const evidenceId = `mtr_${String(index + 1).padStart(32, "0")}`;
      const digest = sha256Hex(Buffer.from(normalized(item.text), "utf8"));
      const relative = `evidence/${taskId}/${String(index).padStart(4, "0")}.json`;
      const payload = { text: normalized(item.text), contentSha256: digest };
      if (item.kind === "frame") {
        const thumbnailRelative = `evidence/${taskId}/frames/${evidenceId}.png`;
        fs.mkdirSync(path.dirname(path.join(privateRoot, thumbnailRelative)), { recursive: true, mode: 0o700 });
        fs.writeFileSync(path.join(privateRoot, thumbnailRelative), PNG_BYTES);
        payload.thumbnailRelativeRef = thumbnailRelative;
      }
      fs.mkdirSync(path.dirname(path.join(privateRoot, relative)), { recursive: true, mode: 0o700 });
      fs.writeFileSync(
        path.join(privateRoot, relative),
        JSON.stringify(payload, { ensure_ascii: false, sortKeys: true, separators: (",", ":") }),
      );
      catalog.push({
        evidenceId,
        taskId,
        kind: item.kind,
        timestampStartMs: item.startMs,
        timestampEndMs: item.startMs + 90,
        contentSha256: digest,
        relativeArtifactRef: relative,
        thumbnailAvailable: item.kind === "frame",
      });
    }
  }
  const ordered = [...catalog].sort((left, right) => (
    left.timestampStartMs - right.timestampStartMs
    || (left.evidenceId < right.evidenceId ? -1 : 1)
  ));
  // The v2 DISPLAY facts of the double.  They are the AUTHORED, FROZEN and
  // COHERENT ones of the existing fixture factory: the binding, the
  // manifest, the operation and the frames carry the SAME identity, so the
  // runner's own equality checks are real and the frozen validator sees a
  // valid bundle.
  const displayBinding = DISPLAY_FIXTURE.manifest.binding;
  const displayManifest = DISPLAY_FIXTURE.manifest;
  const displayOperation = DISPLAY_FIXTURE.operation;
  // The ACCEPTED operation is NOT committed: the acceptance and the
  // committed state are two different facts of the producer and the
  // initial start never reports a committed operation.
  const acceptedDisplayOperation = {
    ...displayOperation,
    state: "accepted",
    cleanupState: "pending",
  };
  // The DERIVATIVE of THIS family.  The v2 family publishes the AUTHORED
  // bytes of the frozen bundle and the v1 family publishes its historical
  // contract shaped artifact.  The two are never mixed.
  let derivativeBytes;
  if (authored) {
    derivativeBytes = DISPLAY_FIXTURE.derivativeBytes;
    if (catalogHashMismatch) {
      // The NEGATIVE seam of the v2 family: the catalog digest of the
      // published artifact drifts and the consumer refuses the bundle.
      const drifted = JSON.parse(DISPLAY_FIXTURE.derivativeBytes.toString("utf8"));
      drifted.binding.evidenceCatalogSha256 = "0".repeat(64);
      derivativeBytes = Buffer.from(canonicalJson(drifted), "utf8");
    }
  } else {
    const catalogSha256 = sha256Hex(canonicalJson(ordered.map((item) => ({
      evidenceId: item.evidenceId,
      contentSha256: item.contentSha256,
      timestampStartMs: item.timestampStartMs,
      timestampEndMs: item.timestampEndMs,
    }))));
    const derivative = buildV21Artifact({
      taskId,
      taskRevision: 7,
      sourceIdentity,
      receipt: frozenReceipt({ requestCount: 3 }),
      evidenceIds: ordered.map((item) => item.evidenceId),
      claimIds: [`claim_${"1".repeat(16)}`, `claim_${"2".repeat(16)}`],
      chapterIds: [`chapter_${"3".repeat(16)}`, `chapter_${"4".repeat(16)}`],
    });
    derivative.binding.evidenceCatalogSha256 = catalogHashMismatch ? "0".repeat(64) : catalogSha256;
    derivative.chapters[0].startMs = 0;
    derivative.chapters[0].endMs = 1000;
    derivative.chapters[1].startMs = 1000;
    derivative.chapters[1].endMs = 1200;
    derivativeBytes = Buffer.from(canonicalJson(derivative), "utf8");
  }
  const revisionRoot = path.join(privateRoot, "grounded-comprehension-v2.1", taskId, "revision-7");
  fs.mkdirSync(revisionRoot, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(revisionRoot, "comprehension.json"), derivativeBytes);

  // The DURABLE display journal of the double.
  //
  // It is the private, append-only owner of the display sequence and it is
  // written at the REAL lifecycle moments: the acceptance RESERVES the
  // operation and the committed operation PUBLISHES the decoded frames.
  // The rows carry the frozen shape of the ledger projection, the sequence
  // never restarts and an absent or a corrupt journal is never forgiven by
  // the reader.
  const journalDirectory = path.join(privateRoot, "display-journal", taskId);
  const journalRows = [];
  const servedFrames = new Set();
  let pngPublished = false;
  const appendJournalRow = (row) => {
    journalRows.push(row);
    fs.mkdirSync(journalDirectory, { recursive: true, mode: 0o700 });
    const file = path.join(journalDirectory, `${row.operationId}.jsonl`);
    const body = `${journalRows.map((entry) => JSON.stringify(entry)).join("\n")}\n`;
    fs.writeFileSync(file, body, { mode: 0o600 });
  };
  const reserveDisplayOperation = () => {
    if (journalRows.length > 0) return;
    appendJournalRow({
      sequence: 1,
      event: "displayOperation",
      count: 1,
      stage: "display_operation_reserved",
      operationId: displayOperation.operationId,
    });
  };
  // The DECODE ATTEMPT of ONE served frame: the charge follows the ACTUAL
  // synthetic lifecycle and it is never a fixed number written at the
  // reservation.
  const recordDecodeAttempt = () => {
    appendJournalRow({
      sequence: journalRows.length + 1,
      event: "decodeAttempt",
      count: 1,
      stage: "display_decode_attempted",
      operationId: displayOperation.operationId,
    });
  };
  // The PUBLICATION of the frames: it happens when the last frame of the
  // generation was really served.
  const publishDisplayGeneration = () => {
    if (pngPublished) return;
    pngPublished = true;
    appendJournalRow({
      sequence: journalRows.length + 1,
      event: "pngPublished",
      count: servedFrames.size,
      stage: "display_png_published",
      operationId: displayOperation.operationId,
    });
  };

  const server = http.createServer((request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    const url = request.url ?? "";
    // The OBSERVED request sequence of the double: a test proves that no
    // request follows an administrative stop.
    state.requests.push(`${request.method} ${url}`);
    // The CANCELLATION route of an ACCEPTED display operation.  It is the
    // EXISTING DELETE route of the product: the double answers it, it
    // never invents an endpoint.  The answer is NOT an acknowledgement
    // unless the double is told to acknowledge it.
    if (request.method === "DELETE" && url.includes("/display-operations/")) {
      const operationId = decodeURIComponent(url.split("/display-operations/")[1].split("?")[0]);
      const operation = {
        operationId,
        state: cancelAcknowledges ? "cancelled" : "committed",
        failureCode: null,
      };
      cancellations.push({
        operationId,
        method: "DELETE",
        acknowledged: cancelAcknowledges === true,
      });
      send(200, { ok: true, data: { operation }, error: null });
      return;
    }
    if (url.startsWith("/v1/health")) {
      send(200, { ok: true, data: { status: "ok" }, error: null });
      return;
    }
    // ---- the v2 DISPLAY routes of the double ----
    if (url.startsWith("/v2/media/tasks/") && url.includes("/workspace")) {
      send(200, {
        ok: true,
        data: {
          workspace: {
            schemaVersion: "navia-display-workspace/v1",
            binding: displayBinding,
            semanticState: "current",
            // The AUTHORED semantic projection of the frozen bundle: the
            // same task, the same catalog and the same semantic identity
            // as the authored derivative.
            semanticProjection: DISPLAY_FIXTURE.semanticProjection,
            display: {
              state: "committed",
              generationId: displayOperation.displayGenerationId,
              operationId: displayOperation.operationId,
              manifestSha256: displayOperation.manifestSha256,
            },
          },
        },
        error: null,
      });
      return;
    }
    if (url.startsWith("/v2/media/tasks/") && url.includes("/display-representations")) {
      // The ACCEPTANCE is a NONTERMINAL operation: the producer owns the
      // identity before it owns the committed generation.  The ACCEPTANCE
      // is the RESERVATION of the operation and it is the FIRST durable
      // row of its private journal.
      reserveDisplayOperation();
      send(201, { ok: true, data: { operation: acceptedDisplayOperation }, error: null });
      return;
    }
    if (url.startsWith("/v2/media/tasks/") && url.includes("/semantic-generations/") && url.endsWith("/derivative")) {
      // The SEMANTIC DERIVATIVE of the v2 family: the contract shaped
      // derivative of the seeded generation.
      response.writeHead(200, { "content-type": "application/json" });
      response.end(derivativeBytes);
      return;
    }
    if (url.startsWith("/v2/media/tasks/") && url.includes("/display-operations/")) {
      if (holdDisplayPoll) {
        // The PENDING DISPLAY POLL: the headers are answered and the body
        // is NEVER completed.  The runner waits inside the poll and only the
        // cancellation of the request can end it.
        response.writeHead(200, { "content-type": "application/json" });
        response.write(JSON.stringify({ ok: true, data: { operation: displayOperation }, error: null }).slice(0, 32));
        state.displayPollHeld = true;
        return;
      }
      send(200, { ok: true, data: { operation: displayOperation }, error: null });
      return;
    }
    if (url.startsWith("/v2/media/tasks/") && url.includes("/display-generations/") && url.includes("/frames/")) {
      // The AUTHORED frame bytes of the frozen bundle: the frame id in
      // the route selects the authored frame.
      const frameId = decodeURIComponent(url.split("/frames/")[1].split("?")[0]);
      const authoredFrame = (DISPLAY_FIXTURE.frames ?? []).find((frame) => frame.frameId === frameId);
      // The DECODE ATTEMPT of this frame and the PUBLICATION of the
      // generation when its last frame was really served.
      recordDecodeAttempt();
      servedFrames.add(frameId);
      if (servedFrames.size >= (displayManifest.frames ?? []).length) publishDisplayGeneration();
      response.writeHead(200, { "content-type": "image/png" });
      response.end(authoredFrame ? authoredFrame.bytes : PNG_BYTES);
      return;
    }
    if (url.startsWith("/v2/media/tasks/") && url.includes("/display-generations/")) {
      send(200, { ok: true, data: { manifest: displayManifest }, error: null });
      return;
    }
    if (url.startsWith("/v1/companion/sessions")) {
      send(201, { ok: true, data: { token: "offline-test-token" }, error: null });
      return;
    }
    if (url.startsWith("/v1/media/dependencies")) {
      send(200, {
        ok: true,
        data: { overallState: "ready", generation: `depgen_${"a".repeat(64)}`, dependencies: [] },
        error: null,
      });
      return;
    }
    if (url.startsWith("/v1/media/transcripts/")) {
      send(200, { ok: true, data: { task: { route: "credentialed_media_asr" } }, error: null });
      return;
    }
    if (url.startsWith("/v1/media/outline-tasks/") && request.method === "GET") {
      // The AUTHENTICATED task state route: the ORDER-2 diagnostic canary
      // reads the terminal state and the terminal failure code here.
      send(200, {
        ok: true,
        data: {
          task: {
            taskId,
            state: "ready",
            revision: 7,
            terminalFailureCode: null,
          },
        },
        error: null,
      });
      return;
    }
    if (url.startsWith("/v1/media/outline-tasks")) {
      send(201, { ok: true, data: { task: { task_id: taskId, revision: 7 } }, error: null });
      return;
    }
    if (url.includes("/evidence/") && url.endsWith("/thumbnail")) {
      if (!thumbnailAvailable) {
        send(404, { ok: false, data: null, error: { code: "V351_THUMBNAIL_NOT_FOUND", message: "" } });
        return;
      }
      // The AUTHORED thumbnail bytes of the frozen bundle.  The v1 family
      // keeps its historical synthetic PNG bytes.
      const evidenceId = decodeURIComponent(url.split("/evidence/")[1].split("/")[0] ?? "");
      const authoredThumbnail = authored
        ? (DISPLAY_FIXTURE.thumbnails ?? []).find((item) => item.evidenceId === evidenceId)
        : null;
      response.writeHead(200, { "content-type": "image/png" });
      response.end(authoredThumbnail ? authoredThumbnail.bytes : PNG_BYTES);
      return;
    }
    if (url.includes("/comprehension") && !url.includes("synthesize")) {
      if (!workspaceAvailable) {
        send(404, { ok: false, data: null, error: { code: "NOT_FOUND", message: "" } });
        return;
      }
      const projection = {
        schemaVersion: "v3-media-workspace-comprehension-projection/v2",
        task: {
          taskId,
          taskRevision: 7,
          sourceIdentity,
          mediaDurationMs: 1200,
          outlineId: `outline_${"c".repeat(26)}`,
        },
        evidenceCatalog: ordered.map((item) => ({
          ...item,
          excerpt: item.evidenceId,
        })),
      };
      if (holdWorkspaceBody) {
        // The PENDING RESPONSE BODY: the headers are answered and the body
        // is NEVER completed.  The client waits for the body and only the
        // cancellation of the request can end it.
        response.writeHead(200, { "content-type": "application/json" });
        response.write(JSON.stringify({ ok: true, data: { projection }, error: null }).slice(0, 32));
        state.workspaceHeld = true;
        return;
      }
      send(200, {
        ok: true,
        data: { projection },
        error: null,
      });
      return;
    }
    if (url.includes("/comprehension/synthesize")) {
      // GC-B6Q-R: the DURABLE attempt journal of the task. The production
      // Runtime creates it before the first send and commits one record per
      // outbound attempt, so the double does exactly the same.
      const journalDirectory = path.join(mediaTaskRoot, "product-evidence", "diagnostics", taskId);
      fs.mkdirSync(journalDirectory, { recursive: true, mode: 0o700 });
      const journalRecords = [];
      for (let sequence = 1; sequence <= 3; sequence += 1) {
        journalRecords.push(JSON.stringify({
          schemaVersion: "v3-media-provider-attempt-journal/v1",
          taskId,
          sequence,
        }));
      }
      fs.writeFileSync(
        path.join(journalDirectory, "provider-attempt-journal.jsonl"),
        journalRecords.map((line) => `${line}\n`).join(""),
      );
      if (synthesizeFailureCode) {
        send(422, { ok: false, data: null, error: { code: synthesizeFailureCode, message: "" } });
        return;
      }
      send(200, {
        ok: true,
        data: { projection: { schemaVersion: "v3-media-grounded-comprehension/v2.1" } },
        error: null,
      });
      return;
    }
    send(404, { ok: false, data: null, error: { code: "NOT_FOUND", message: "" } });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}`, cancellations, state });
    });
  });
}

// Shared synthetic process boundary; production preflight still owns spawn and terminal.
export const BENIGN_RUNTIME_CHILD_PROGRAM = String.raw`
const http = require("node:http");
const fs = require("node:fs");
const mode = process.env.BENIGN_RUNTIME_MODE || "healthy";
// The MODE SET of the owned child.  Every mode is INDEPENDENT and the
// combination is EXPLICIT: a held answer and an ignored signal are two
// different facts of the SAME child.
const modes = new Set(String(mode).split(",").map((value) => value.trim()).filter(Boolean));
const counterPath = process.env.BENIGN_RUNTIME_COUNTER || "";
const pidPath = process.env.BENIGN_RUNTIME_PID_FILE || "";
const counters = {};
if (pidPath) {
  // The IDENTITY of the owned child: the test-owned finalizer cleans THIS
  // process and never a group and never an unrelated one.
  try {
    fs.writeFileSync(pidPath, String(process.pid) + "\n", { mode: 0o600 });
  } catch (error) {
    // The private scope refused the record.
  }
}
const record = (route) => {
  counters[route] = (counters[route] || 0) + 1;
  if (!counterPath) return;
  try {
    fs.writeFileSync(counterPath, JSON.stringify(counters));
  } catch (error) {
    // The private scope refused the record.
  }
};
const send = (response, status, body) => {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
};
const holdBody = (response, body) => {
  // The response HEADERS are written and the BODY is never completed: the
  // owner waits INSIDE the body and only the cancellation of the request can
  // end it.
  response.writeHead(200, { "content-type": "application/json" });
  response.write(JSON.stringify(body));
};
const server = http.createServer((request, response) => {
  const url = String(request.url || "");
  record(url.split("?")[0]);
  if (url.indexOf("/v1/health") === 0) {
    if (modes.has("held_headers")) {
      // The response HEADERS are never written: the owner waits inside the
      // request and only the cancellation can end it.
      return;
    }
    if (modes.has("held_body")) {
      // The response BODY is never completed: the owner waits inside the
      // body and only the cancellation can end it.  The marker is published
      // AFTER the headers were written, so the barrier of the case is the
      // PENDING BODY and never the arrival of the request.
      holdBody(response, { ok: true, data: { status: "ok" }, error: null });
      record("/v1/health#body-held");
      return;
    }
    send(response, 200, { ok: true, data: { status: "ok" }, error: null });
    return;
  }
  if (url.indexOf("/v1/companion/sessions") === 0) {
    send(response, 201, { ok: true, data: { token: "synthetic-offline-token" }, error: null });
    return;
  }
  if (url.indexOf("/v1/media/dependencies") === 0) {
    // The EXACT product shape of the dependency status: the identity of a
    // dependency is its dependencyId and the four frozen identities of the
    // product catalog are the ones the preflight resolves its tools with.
    const verifiedAt = new Date().toISOString();
    const dependency = (dependencyId, kind, installMode, storageScope, version, digest) => ({
      dependencyId, required: true, kind, installMode, storageScope,
      state: "ready", version, expectedSha256: digest, observedSha256: digest,
      verifiedAt, failureCode: null,
    });
    const status = {
      schemaVersion: "v3-media-dependency-status/v1",
      overallState: "ready",
      generation: "depgen_" + "a".repeat(64),
      verifiedAt,
      routeReadiness: { credentialedMediaAsr: "ready" },
      dependencies: [
        dependency("yt-dlp", "managed_tool", "managed_download", "windows_persistent",
          "2026.08.19", "1fa6733c37ea6fb51c99ad8fe785e7b7e5f3246c9b980230329d4fb72ed8d4d6"),
        dependency("ffmpeg", "system_tool", "system_verified", "runtime_system",
          "6.1.1-3ubuntu5", "ed16af623947494a72e284b6eb8ff225f2da22b38b5d5069c2fd4b4ba3384e41"),
        dependency("ffprobe", "system_tool", "system_verified", "runtime_system",
          null, "272f6ebc634a63d9c8b4ca68e964119d980f25154e5aa2c35e5487da48e9a58f"),
        dependency("sensevoice", "asr_model", "delegated_manager", "asr_managed",
          null, null),
      ],
    };
    if (modes.has("held_dependencies")) {
      // The DEPENDENCY answer is never completed: the owner waits inside
      // its body and the request that FOLLOWS it is never issued.
      holdBody(response, status);
      record("/v1/media/dependencies#body-held");
      return;
    }
    send(response, 200, { ok: true, data: status, error: null });
    return;
  }
  if (url.indexOf("/v1/vision/providers") === 0) {
    send(response, 200, { ok: true, data: {
      // The PRODUCTION field of the Provider metadata is adapterKind.
      providers: [{ id: "minimax-cn-openai-vision", adapterKind: "minimax_chat_completions" }],
      selectedProviderId: "minimax-cn-openai-vision",
    }, error: null });
    return;
  }
  send(response, 404, { ok: false, data: null, error: { code: "SYNTHETIC_ROUTE_ABSENT" } });
});
server.listen(Number(process.env.NAVIA_B5_TEST_RUNTIME_PORT || 17861), "127.0.0.1");
process.on("SIGINT", () => {
  if (modes.has("ignore_sigint")) return;
  process.exit(0);
});
setInterval(() => {}, 1000);
`;

/**
 * Run the REAL runner in its own process.
 */
export function runRunner(args, env, {
  runnerPath, repoRoot, onChild = null, timeoutMs = 120_000, observationMs = 5000, signal = null,
} = {}) {
  return new Promise((resolve) => {
    const child = spawn("node", [runnerPath, ...args], {
      cwd: repoRoot,
      env: { ...process.env, ...env },
    });
    // The OWNED CHILD handle of the run: a test may signal the runner
    // itself and observe the terminal it really reached.
    if (typeof onChild === "function") {
      try { onChild(child); } catch { /* the test keeps no child handle */ }
    }
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    // The DEFAULT wait of the existing consumers is unchanged.  A focused
    // case may shorten it, and it never exceeds the default.
    // The BOUNDED observation of the terminal: the wait after the
    // escalation never outlives the wall of the caller and the negative
    // outcome is reported instead of waiting forever.
    let settled = false;
    let killTimer = null;
    let observeTimer = null;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      if (killTimer) clearTimeout(killTimer);
      if (observeTimer) clearTimeout(observeTimer);
      if (signal && typeof signal.removeEventListener === "function") {
        signal.removeEventListener("abort", onAbort);
      }
      resolve(value);
    };
    const escalate = () => {
      try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
    };
    // The BOUNDED observation of the terminal after the escalation: the
    // wait shares the wall of the caller and the negative outcome is
    // reported instead of waiting forever.
    const observeBounded = () => {
      if (observeTimer) return;
      observeTimer = setTimeout(() => {
        finish({ status: null, signal: null, stdout, stderr, killed: true, terminalObserved: false });
      }, observationMs);
    };
    // The CANCELLATION of the case reaches the owned child: it is killed
    // and its terminal is observed inside the SAME window.  The observation
    // is BOUNDED: an aborted case never waits for an exit that never
    // arrives.
    const onAbort = () => { escalate(); observeBounded(); };
    killTimer = setTimeout(() => {
      escalate();
      observeBounded();
    }, timeoutMs);
    if (signal) {
      if (signal.aborted) onAbort();
      else signal.addEventListener("abort", onAbort, { once: true });
    }
    child.on("exit", (code, exitSignal) => {
      finish({ status: code, signal: exitSignal, stdout, stderr, killed: false, terminalObserved: true });
    });
  });
}
