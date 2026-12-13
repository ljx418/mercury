import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";
import { projectPreviewMachine } from "../lib/preview_closeout.mjs";
import { SOURCE_PRODUCER_STAGES } from "../lib/source_producer_stages.mjs";
import { ACTIVE_REGISTRY_SHA256 } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { detectSecretHits } from "../lib/contracts.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";

const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const patch = JSON.parse(fs.readFileSync(new URL("../../../docs/active/project/design/gc-stage-c-visual-workspace/242-primary-diagnostic-forward-patch.json", import.meta.url)));
const successor = JSON.parse(fs.readFileSync(new URL("../../../docs/active/project/design/gc-stage-c-visual-workspace/242-primary-diagnostic-forward-successor-media-v3.json", import.meta.url)));
// The HISTORICAL forward patch keeps its OWN bytes.  The successor only
// CROSS-REFERENCES it and never refreshes or rewrites it.
assert.equal(successor.historicalPatch.file,
  "docs/active/project/design/gc-stage-c-visual-workspace/242-primary-diagnostic-forward-patch.json");
assert.equal(sha(fs.readFileSync(new URL("../../../" + successor.historicalPatch.file, import.meta.url))), successor.historicalPatch.sha256);
// The successor binds the historical owner pin of that patch exactly.
assert.equal(successor.historicalOwnerSha256, patch.owner.sha256);
assert.equal(successor.status, "OFFLINE_COMPATIBILITY_CANDIDATE");
assert.equal(successor.independentReviewPending, true);
assert.equal(successor.liveActionAllowed, false);
assert.equal(successor.stagePass, false);
// The CURRENT owner is measured against the successor binding and NEVER
// against the historical owner pin.
assert.notEqual(successor.currentOwner.sha256, successor.historicalOwnerSha256);
assert.equal(sha(fs.readFileSync(new URL("../../../" + successor.currentOwner.file, import.meta.url))), successor.currentOwner.sha256);
// The ORIGINAL baseline, controller and replacements stay byte-exact.
const bytes = fs.readFileSync(new URL("../../../" + patch.baselineFile, import.meta.url));
assert.equal(sha(bytes), patch.baselineFileSha256);
let source = JSON.parse(bytes).controllers.find(row => row.name === "launch").source;
assert.equal(sha(source), patch.baselineControllerSha256);
for (const replacement of patch.replacements) {
  assert.equal(source.split(replacement.old).length, 2); source = source.replace(replacement.old, replacement.new);
}
assert.equal(sha(source), patch.projectedControllerSha256);
const ast = ts.createSourceFile("future.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
let initializer;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "report") initializer = node.initializer.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast); assert.ok(initializer);
const init = new Function("op", "root", "crypto", "readyReported", "twoReadyReported", "state", "code", "signal",
  "timedOut", "initializationFailure", "sightings", "remaining", "machine", "providerTransport", "receiptCloseout", "return " + initializer);
const section = (a, b) => source.slice(source.indexOf(a), source.indexOf(b) + b.length);
const writer = section("// ATTRIBUTION_PERSISTENCE_BEGIN", "// ATTRIBUTION_PERSISTENCE_END");
const terminal = section("// TERMINAL_CAPTURE_AND_DISPOSAL_BEGIN", "// TERMINAL_CAPTURE_AND_DISPOSAL_END");
const runId = "synthetic-primary-attribution";
function machine() {
  return projectPreviewMachine({ schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5,
    bvid: "BV1HTbi6LERi", registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId: "media_task_" + "5".repeat(32), sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1",
    disposition: "failed", failureCode: "B6_DISPLAY_SOURCE_UNAVAILABLE", provider: { attempted: { attemptCount: 0, requestCount: null } },
    sourceProducerDiagnostic: { schemaVersion: "navia-media-source-producer-diagnostic/v6",
      binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
      stages: { ...Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "unreached", refusal: "none" }])),
        pending_proof: { outcome: "refused", refusal: "pending_proof_observation_absent" } },
      observation: { descriptorState: "ready", lastObservationPhase: "video_observation", exceptionFamily: "os",
        causeClass: "untagged", enteredCount: 1, completedCount: 0,
        transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } },
      rawException: "Bearer synthetic-private /synthetic/private" } }, { runId });
}

for (const mode of ["normal", "write_failure", "privacy_failure"]) {
  test(`actual primary report includes closed attribution before disposal: ${mode}`, async () => {
    const base = makeTempRoot("navia-primary-attribution-"), root = path.join(base, "owned");
    fs.mkdirSync(root, { mode: 0o700 });
    const output = path.join(base, "attribution.json"), projected = machine();
    const op = { runId, deleteByUtc: "2099-01-01T00:00:00Z" };
    const state = { diagnosticAvailability: { machine: "valid", preview: "missing" }, finishedAtUtc: "2000-01-01T00:00:00Z" };
    const report = init(op, root, crypto, false, false, state, 1, null, false, false, [], [], projected, null, { projectionFailed: true });
    assert.equal(report.schemaVersion, "navia-core-preview-terminal/v3");
    assert.equal(report.primarySourceObservationAvailability, "valid");
    assert.equal(report.disposition, "failed"); assert.equal(report.stagePass, false);
    assert.equal(JSON.stringify(report).includes("synthetic-private"), false);
    const events = [], io = { ...fs,
      writeFileSync: (file, ...args) => {
        if (typeof file === "number" && mode === "write_failure") throw new Error("controlled");
        return fs.writeFileSync(file, ...args);
      },
      rmSync: (file, ...args) => {
        assert.equal(file, root);
        if (mode === "normal") {
          const retained = JSON.parse(fs.readFileSync(output));
          assert.equal(retained.schemaVersion, "navia-core-preview-attribution/v2");
          assert.deepEqual(retained.primarySourceDiagnostic, projected.sourceProducerDiagnostic);
          assert.equal(retained.primarySourceDiagnostic.observation.exceptionFamily, "os");
          assert.equal(retained.cleanupPending, true); events.push("persisted");
        }
        events.push("dispose"); return fs.rmSync(file, ...args);
      } };
    try {
      const execute = new Function("fs", "crypto", "detectSecretHits", "detectAbsolutePaths", "root", "op", "remaining", "state", "report",
        "persist", "readAccounting", "projectSequentialResults", "machine", "primaryProof", "providerTransport", "twoReadyReported", "attributionOutput",
        `return(async()=>{${writer}\n${terminal}\n})()`);
      await execute(io, crypto, mode === "privacy_failure" ? () => ["controlled"] : detectSecretHits, detectAbsolutePaths,
        root, op, [], state, report, () => {}, async () => ({ totals: { integrityOk: true } }),
        () => ({ countsKnown: false }), projected, null, null, false, output);
      assert.equal(fs.existsSync(root), false); assert.equal(report.cleanup.removed, true);
      assert.deepEqual(events, mode === "normal" ? ["persisted", "dispose"] : ["dispose"]);
      assert.equal(report.attributionPersisted, mode === "normal");
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  });
}
