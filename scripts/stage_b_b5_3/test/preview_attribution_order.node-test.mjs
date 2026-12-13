import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import test from "node:test";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { detectSecretHits } from "../lib/contracts.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";
import { secondaryQualification } from "../lib/secondary_qualification.mjs";
import { readPreviewCloseout } from "../lib/preview_closeout.mjs";
import { SOURCE_PRODUCER_STAGES } from "../lib/source_producer_stages.mjs";

const plan = JSON.parse(fs.readFileSync(new URL(
  "../../../docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v28-reviewed.json", import.meta.url)));
const source = plan.controllers.find(row => row.name === "launch").source;
const between = (a, b) => source.slice(source.indexOf(a), source.indexOf(b) + b.length);
const writer = between("// ATTRIBUTION_PERSISTENCE_BEGIN", "// ATTRIBUTION_PERSISTENCE_END");
const terminal = between("// TERMINAL_CAPTURE_AND_DISPOSAL_BEGIN", "// TERMINAL_CAPTURE_AND_DISPOSAL_END");

for (const mode of ["normal", "write_failure", "privacy_failure"]) {
  test(`actual terminal persists attribution before disposal: ${mode}`, async () => {
    const base = makeTempRoot("navia-attribution-order-"), root = path.join(base, "disposable");
    fs.mkdirSync(root, { mode: 0o700 });
    fs.mkdirSync(path.join(root, "private"), { mode: 0o700 });
    const diagnostic = { schemaVersion: "navia-media-source-producer-diagnostic/v6",
      binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
      stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "unreached", refusal: "none" }])),
      observation: { descriptorState: "ready", lastObservationPhase: "video_observation", exceptionFamily: "os",
        causeClass: "untagged", enteredCount: 1, completedCount: 0,
        transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } } };
    diagnostic.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_observation_absent" };
    const receipt = secondaryQualification({ runId: "synthetic-current", taskId: "media_task_" + "6".repeat(32), diagnostic });
    fs.writeFileSync(path.join(root, "private/secondary-source-qualification.json"), JSON.stringify(receipt));
    const closeout = readPreviewCloseout({ root, runId: "synthetic-current" });
    assert.deepEqual(closeout.secondaryQualification, receipt);
    const output = path.join(base, "attribution.json"), events = [];
    const report = { runId: "synthetic-current", projectionFailed: false,
      cleanup: { removed: false }, accounting: null, secondaryQualification: closeout.secondaryQualification };
    const io = { ...fs,
      writeFileSync: (file, ...args) => {
        if (typeof file === "number") {
          events.push("attribution_write");
          if (mode === "write_failure") throw new Error("controlled write refusal");
        }
        return fs.writeFileSync(file, ...args);
      },
      rmSync: (file, ...args) => {
        if (file === root) {
          events.push("dispose");
          if (mode === "normal") {
            assert.equal(JSON.parse(fs.readFileSync(output)).cleanupPending, true);
            assert.equal(report.attributionPersisted, true);
            assert.deepEqual(JSON.parse(fs.readFileSync(output)).secondaryQualification, receipt);
            assert.equal(JSON.parse(fs.readFileSync(output)).secondaryQualification.diagnostic.observation.exceptionFamily, "os");
          }
        }
        return fs.rmSync(file, ...args);
      } };
    const run = new Function("fs", "crypto", "detectSecretHits", "detectAbsolutePaths", "root", "op", "remaining",
      "state", "report", "persist", "readAccounting", "projectSequentialResults", "machine", "primaryProof",
      "providerTransport", "twoReadyReported", "attributionOutput", `return(async()=>{${writer}\n${terminal}\n})()`);
    try {
      await run(io, crypto, mode === "privacy_failure" ? () => ["controlled_refusal"] : detectSecretHits,
        detectAbsolutePaths, root, { runId: "synthetic-current", deleteByUtc: "2099-01-01T00:00:00Z" }, [], {}, report,
        () => {}, async () => ({ totals: { integrityOk: true } }), () => ({ countsKnown: false }), null, null, null, false, output);
      assert.equal(fs.existsSync(root), false);
      assert.equal(report.cleanup.removed, true);
      if (mode === "normal") assert.deepEqual(events, ["attribution_write", "dispose"]);
      else {
        assert.equal(report.attributionPersisted, false);
        assert.equal(report.projectionFailed, true);
        assert.equal(events.at(-1), "dispose");
      }
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  });
}
