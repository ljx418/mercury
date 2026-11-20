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
import { buildV21Artifact, frozenReceipt } from "./contract_shaped_stub.mjs";
import { PNG_BYTES } from "./b6_bundle_fixture.mjs";

export const TASK_ID = `media_task_${"e".repeat(32)}`;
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
  bvid = BVID,
  sourceIdentity = SOURCE_IDENTITY,
}) {
  const privateRoot = path.join(mediaTaskRoot, "product-evidence");
  const catalog = [];
  for (const [index, item] of EVIDENCE.entries()) {
    const evidenceId = `mtr_${String(index + 1).padStart(32, "0")}`;
    const digest = sha256Hex(Buffer.from(normalized(item.text), "utf8"));
    const relative = `evidence/${TASK_ID}/${String(index).padStart(4, "0")}.json`;
    const payload = { text: normalized(item.text), contentSha256: digest };
    if (item.kind === "frame") {
      const thumbnailRelative = `evidence/${TASK_ID}/frames/${evidenceId}.png`;
      fs.mkdirSync(path.dirname(path.join(privateRoot, thumbnailRelative)), { recursive: true, mode: 0o700 });
      fs.writeFileSync(path.join(privateRoot, thumbnailRelative), PNG_BYTES);
      payload.thumbnailRelativeRef = thumbnailRelative;
    }
    fs.mkdirSync(path.dirname(path.join(privateRoot, relative)), { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      path.join(privateRoot, relative),
      JSON.stringify(payload, { ensureAscii: false, sortKeys: true, separators: (",", ":") }),
    );
    catalog.push({
      evidenceId,
      taskId: TASK_ID,
      kind: item.kind,
      timestampStartMs: item.startMs,
      timestampEndMs: item.startMs + 90,
      contentSha256: digest,
      relativeArtifactRef: relative,
      thumbnailAvailable: item.kind === "frame",
    });
  }
  const ordered = [...catalog].sort((left, right) => (
    left.timestampStartMs - right.timestampStartMs
    || (left.evidenceId < right.evidenceId ? -1 : 1)
  ));
  const catalogSha256 = sha256Hex(canonicalJson(ordered.map((item) => ({
    evidenceId: item.evidenceId,
    contentSha256: item.contentSha256,
    timestampStartMs: item.timestampStartMs,
    timestampEndMs: item.timestampEndMs,
  }))));
  const derivative = buildV21Artifact({
    taskId: TASK_ID,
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
  const derivativeBytes = Buffer.from(canonicalJson(derivative), "utf8");
  const revisionRoot = path.join(privateRoot, "grounded-comprehension-v2.1", TASK_ID, "revision-7");
  fs.mkdirSync(revisionRoot, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(revisionRoot, "comprehension.json"), derivativeBytes);

  const server = http.createServer((request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    const url = request.url ?? "";
    if (url.startsWith("/v1/health")) {
      send(200, { ok: true, data: { status: "ok" }, error: null });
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
            taskId: TASK_ID,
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
      send(201, { ok: true, data: { task: { task_id: TASK_ID, revision: 7 } }, error: null });
      return;
    }
    if (url.includes("/evidence/") && url.endsWith("/thumbnail")) {
      if (!thumbnailAvailable) {
        send(404, { ok: false, data: null, error: { code: "V351_THUMBNAIL_NOT_FOUND", message: "" } });
        return;
      }
      response.writeHead(200, { "content-type": "image/png" });
      response.end(PNG_BYTES);
      return;
    }
    if (url.includes("/comprehension") && !url.includes("synthesize")) {
      if (!workspaceAvailable) {
        send(404, { ok: false, data: null, error: { code: "NOT_FOUND", message: "" } });
        return;
      }
      send(200, {
        ok: true,
        data: {
          projection: {
            schemaVersion: "v3-media-workspace-comprehension-projection/v2",
            task: {
              taskId: TASK_ID,
              taskRevision: 7,
              sourceIdentity,
              mediaDurationMs: 1200,
              outlineId: `outline_${"c".repeat(26)}`,
            },
            evidenceCatalog: ordered.map((item) => ({
              ...item,
              excerpt: item.evidenceId,
            })),
          },
        },
        error: null,
      });
      return;
    }
    if (url.includes("/comprehension/synthesize")) {
      // GC-B6Q-R: the DURABLE attempt journal of the task. The production
      // Runtime creates it before the first send and commits one record per
      // outbound attempt, so the double does exactly the same.
      const journalDirectory = path.join(mediaTaskRoot, "product-evidence", "diagnostics", TASK_ID);
      fs.mkdirSync(journalDirectory, { recursive: true, mode: 0o700 });
      const journalRecords = [];
      for (let sequence = 1; sequence <= 3; sequence += 1) {
        journalRecords.push(JSON.stringify({
          schemaVersion: "v3-media-provider-attempt-journal/v1",
          taskId: TASK_ID,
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
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

/**
 * Run the REAL runner in its own process.
 */
export function runRunner(args, env, { runnerPath, repoRoot } = {}) {
  return new Promise((resolve) => {
    const child = spawn("node", [runnerPath, ...args], {
      cwd: repoRoot,
      env: { ...process.env, ...env },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill("SIGKILL"), 120_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr });
    });
  });
}
