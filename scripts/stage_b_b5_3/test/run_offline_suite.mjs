// Development defaults to reviewed L0/L1 files. For bounded human preview:
//
//   node scripts/stage_b_b5_3/test/run_offline_suite.mjs --phase=preview
// Use --phase=release for the retained full offline matrix; add --list for a dry plan.
//
// The EXTERNAL / VISIBLE canary is NOT part of this command:
//   `canary_bvid1.node-test.mjs` (PH0-AR-12) drives a real Chrome, a real
//   cookie and the real Runtime. It is classified here as
//   `external_not_run` and it is NOT counted as a pass. Running it needs the
//   separate real-run checkpoint.
//
// File-level execution is resource-bounded and serial. The ownership tests
// still create their explicit concurrent participants: unrelated live runners
// must never be counted or killed, and ordered transaction races remain real.
// The full suite also contains real Runtime/decoder compositions; running all
// of those simultaneously would measure host contention instead of the gates.

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadPolicy, selectTests } from "../../lib/v3_test_policy.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

/** The external canary: real Chrome, real cookie, real Runtime. NOT offline. */
const ISOLATED_FILES = Object.freeze(["integration_runtime_api.node-test.mjs"]);

function listTestFiles() {
  return fs
    .readdirSync(here)
    .filter((name) => name.endsWith(".node-test.mjs"))
    .sort();
}

function runPhase(label, files, pattern) {
  if (files.length === 0) return 0;
  console.log(`\n===== offline suite phase: ${label} (${files.join(", ")}) =====`);
  const completed = spawnSync(
    process.execPath,
    ["--test", "--test-concurrency=1", ...(pattern ? [`--test-name-pattern=${pattern}`] : []),
      ...files.map((name) => path.join(here, name))],
    pattern ? { cwd: repoRoot, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 }
      : { cwd: repoRoot, stdio: "inherit" },
  );
  if (pattern) {
    process.stdout.write(completed.stdout ?? "");
    process.stderr.write(completed.stderr ?? "");
    const selectedCase = new RegExp(pattern);
    if (!(completed.stdout ?? "").split("\n").some(line =>
      line.startsWith("# Subtest: ") && selectedCase.test(line.slice(11)))) {
      console.error(`No case matched ${label}; not a pass`);
      return 1;
    }
  }
  return completed.status === null ? 1 : completed.status;
}

const args = process.argv.slice(2);
const phaseArgs = args.filter((arg) => arg.startsWith("--phase="));
const changed = args.filter(arg => arg.startsWith("--changed=")).map(arg => arg.slice("--changed=".length));
if (phaseArgs.length > 1 || args.some((arg) => arg !== "--list" && !arg.startsWith("--phase=") && !arg.startsWith("--changed="))) {
  throw new Error("Usage: run_offline_suite.mjs [--phase=development|preview|release] [--changed=<path>] [--list]");
}
const phase = phaseArgs[0]?.slice("--phase=".length) ?? "development";
const policy = loadPolicy(repoRoot);
const prefix = "scripts/stage_b_b5_3/test/";
const files = listTestFiles().map((name) => prefix + name);
if (Object.keys(policy.previewChecks).some(file => !files.includes(file))) throw new Error("A bounded preview owner is missing");
const plan = selectTests(files, policy, phase, changed);
if (args.includes("--list")) {
  console.log(JSON.stringify(plan, null, 2));
  process.exit(0);
}
const selected = plan.selected.map((entry) => entry.file.slice(prefix.length));
if (!selected.length) throw new Error("No eligible tests selected; not a pass");
const isolated = selected.filter((name) => ISOLATED_FILES.includes(name));
const all = selected.filter((name) => !ISOLATED_FILES.includes(name));

console.log("GC-B5R offline Stage B runner suite");
console.log(`phase: ${phase}; selected files: ${selected.length}; deferred files: ${plan.deferred.length}`);
console.log("Deferred tests are NOT passed; classification does not grant resource/guard authorization.");

const started = performance.now();
let status = 0;
if (phase === "preview") {
  for (const check of plan.selected) {
    const exit = runPhase(check.owner, [check.file.slice(prefix.length)], check.pattern);
    if (exit !== 0) status = exit;
  }
  console.log(JSON.stringify({ phase, scope: plan.scope ?? "bounded_preview", elapsedMs: Math.round(performance.now() - started),
    executed: plan.selected.map(({ file, pattern }) => ({ file, pattern: pattern ?? null })),
    reused: [], deferred: plan.deferred.map(entry => entry.file), fullAcceptance: false }));
  process.exit(status);
}
const isolatedExit = runPhase("isolated real Runtime API", isolated);
if (isolatedExit !== 0) status = isolatedExit;
const mainExit = runPhase("resource-bounded serial files", all);
if (mainExit !== 0) status = mainExit;

console.log(
  status === 0
    ? (phase === "release" ? "\nOFFLINE SUITE PASSED" : "\nDEVELOPMENT L0/L1 PASSED (NOT FULL ACCEPTANCE)")
    : "\nOFFLINE SUITE FAILED",
);
process.exit(status);
