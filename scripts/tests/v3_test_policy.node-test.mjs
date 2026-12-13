import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { buildInventory, classifyTest, discoverTests, inventoryDefects, loadPolicy, selectTests, REPO_ROOT } from "../lib/v3_test_policy.mjs";

const policy = loadPolicy();
const task = "scripts/stage_b_b5_3/test/task_id.node-test.mjs";
const identity = "scripts/stage_b_b5_3/test/machine_identity.node-test.mjs";
const integration = "scripts/stage_b_b5_3/test/integration_runtime_api.node-test.mjs";
const live = "scripts/stage_b_b5_3/test/canary_bvid1.node-test.mjs";

test("development selects only L0/L1 complete files, never heavy or visible cases", () => {
  const plan = selectTests([task, identity, integration, live], policy, "development");
  assert.deepEqual(plan.selected.map((entry) => entry.file).sort(), [task, identity].sort());
  assert.deepEqual(plan.deferred.map((entry) => entry.file).sort(), [integration, live].sort());
  assert.equal(plan.fullAcceptance, false);
  assert.equal(plan.executionAuthorized, false);
});

test("formal release retains all offline levels but cannot silently authorize a live canary", () => {
  const plan = selectTests([task, identity, integration, live], policy, "release");
  assert.equal(plan.selected.length, 3);
  assert.deepEqual(plan.deferred.map((entry) => entry.file), [live]);
  assert.equal(plan.fullAcceptance, false);
  const legacyLive = ["bilibili_learning/test_llm_providers.py", "bilibili_learning/test_video_outline.py"];
  const legacyPlan = selectTests(legacyLive, policy, "release");
  assert.equal(legacyPlan.selected.length, 0);
  assert.ok(legacyPlan.deferred.every((entry) => entry.level === 3));
});

test("new and mixed modules default to L2, not silent development inclusion", () => {
  assert.equal(classifyTest("new.test.ts", policy).level, 2);
  assert.equal(selectTests(["new.test.ts"], policy, "development").selected.length, 0);
  assert.throws(() => selectTests([], policy, "dev-all"), /Unknown phase/);
});

test("reviewed preview core fixtures are L1 while native readiness stays L2", () => {
  const files = ["native_sidepanel_gesture.node-test.mjs", "native_entry_control.node-test.mjs",
    "chat_provider_metadata.node-test.mjs", "webpage_environment.node-test.mjs",
    "webpage_preview.node-test.mjs", "test_web_preview_runtime.py", "webpage_readiness.node-test.mjs"]
    .map(file => "scripts/stage_b_b5_3/test/" + file);
  const plan = selectTests(files, policy, "development");
  assert.equal(plan.selected.length, 6);
  assert.deepEqual(plan.deferred.map(entry => entry.file), ["scripts/stage_b_b5_3/test/webpage_readiness.node-test.mjs"]);
  assert.equal(plan.deferred[0].level, 2);
  assert.equal(plan.executionAuthorized, false);
});

test("inventory is deterministic, complete-file based and detects deletion and classification drift", () => {
  const first = buildInventory([identity, task, identity], policy);
  assert.equal(first.entries.length, 2);
  assert.deepEqual(first, buildInventory([task, identity], policy));
  assert.deepEqual(inventoryDefects(first, first), []);
  assert.equal(inventoryDefects(first, buildInventory([task], policy)).length, 1);
  const changed = structuredClone(first);
  changed.entries[0].level = 2;
  assert.equal(inventoryDefects(first, changed).length, 1);
});

test("actual repository modules contain every explicit classification", () => {
  const files = discoverTests();
  for (const file of Object.keys(policy.overrides)) assert.ok(files.includes(file), file);
  assert.ok(files.includes(integration));
  assert.ok(files.includes("services/local-runtime/tests/test_v3_asr_srt_normalizer.py"));
});

test("Stage B dry plan uses development by default and retains the explicit full offline entry", () => {
  const defaultPlan = spawnSync(process.execPath, ["scripts/stage_b_b5_3/test/run_offline_suite.mjs", "--list"], {
    cwd: REPO_ROOT, encoding: "utf8", timeout: 10000,
  });
  assert.equal(defaultPlan.status, 0, defaultPlan.stderr);
  assert.equal(JSON.parse(defaultPlan.stdout).phase, "development");
  for (const phase of ["development", "preview", "release"]) {
    const result = spawnSync(process.execPath, ["scripts/stage_b_b5_3/test/run_offline_suite.mjs", `--phase=${phase}`, "--list"], {
      cwd: REPO_ROOT, encoding: "utf8", timeout: 10000,
    });
    assert.equal(result.status, 0, result.stderr);
    const plan = JSON.parse(result.stdout);
    assert.equal(plan.phase, phase);
    assert.equal(plan.selected.some((entry) => entry.file === integration), phase === "release");
    assert.ok(plan.selected.every((entry) => entry.level <= (phase === "development" ? 1 : 2)));
    assert.ok(!plan.selected.some((entry) => entry.file === live));
  }
  const invalid = spawnSync(process.execPath, ["scripts/stage_b_b5_3/test/run_offline_suite.mjs", "--phase=typo"], {
    cwd: REPO_ROOT, encoding: "utf8", timeout: 10000,
  });
  assert.notEqual(invalid.status, 0);
});

test("Stage B inventory and phase selection do not remove existing regression files", () => {
  const directory = `${REPO_ROOT}/scripts/stage_b_b5_3/test`;
  const files = fs.readdirSync(directory).filter((file) => file.endsWith(".node-test.mjs"));
  const paths = files.map((file) => `scripts/stage_b_b5_3/test/${file}`);
  const plan = selectTests(paths, policy, "release");
  assert.equal(plan.selected.length + plan.deferred.length, files.length);
  assert.equal(plan.deferred.length, 1);
});

test("actual preview entry selects only desktop for a report change and retains authority/cleanup checks for their inputs", () => {
  const inspect = (...extra) => spawnSync(process.execPath, ["scripts/stage_b_b5_3/test/run_offline_suite.mjs",
    "--phase=preview", "--list", ...extra], { cwd: REPO_ROOT, encoding: "utf8", timeout: 10000 });
  const report = inspect("--changed=scripts/stage_b_b5_3/lib/preview_desktop_delivery.mjs");
  assert.equal(report.status, 0, report.stderr);
  const plan = JSON.parse(report.stdout);
  assert.deepEqual(plan.selected.map(entry => entry.owner), ["desktop-delivery"]);
  assert.equal(plan.scope, "change_only_not_full_preview");
  const authority = inspect("--changed=scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
    "--changed=scripts/stage_b_b5_3/lib/preview_operation_custody.mjs");
  assert.equal(authority.status, 0, authority.stderr);
  assert.deepEqual(new Set(JSON.parse(authority.stdout).selected.map(entry => entry.owner)),
    new Set(["standing-authority", "real-operation", "local-qualification", "bridge"]));
  assert.notEqual(inspect("--changed=unclassified.mjs").status, 0);
});
