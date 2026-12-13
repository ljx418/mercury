import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const POLICY_FILE = "docs/active/project/design/v3-test-policy.json";
export const INVENTORY_FILE = "docs/active/project/design/v3-test-inventory.json";

export function loadPolicy(root = REPO_ROOT) {
  const policy = JSON.parse(fs.readFileSync(path.join(root, POLICY_FILE), "utf8"));
  if (policy.schemaVersion !== "navia-test-policy/v1"
    || JSON.stringify(policy.developmentLevels) !== "[0,1]"
    || JSON.stringify(policy.previewLevels) !== "[0,1,2]"
    || policy.defaultLevel !== 2 || !policy.overrides || !policy.previewChecks) {
    throw new Error("Invalid test policy");
  }
  for (const [file, entry] of Object.entries(policy.overrides)) {
    if (path.posix.isAbsolute(file) || file.includes("\\") || file.split("/").includes("..")
      || !Number.isInteger(entry.level) || entry.level < 0 || entry.level > 3
      || typeof entry.reason !== "string" || !entry.reason.trim()) {
      throw new Error(`Invalid classification: ${file}`);
    }
  }
  for (const [file, check] of Object.entries(policy.previewChecks)) {
    if (!file.startsWith("scripts/stage_b_b5_3/test/") || !file.endsWith(".node-test.mjs")
        || classifyTest(file, policy).level === 3 || !check.owner || !check.proof || !check.expireWhen
        || !Array.isArray(check.inputs) || !check.inputs.length || !check.inputs.every(validChangedPath)
        || (check.pattern !== undefined && (typeof check.pattern !== "string" || !check.pattern))) {
      throw new Error(`Invalid bounded preview check: ${file}`);
    }
    if (check.pattern) new RegExp(check.pattern);
  }
  return policy;
}

function validChangedPath(file) {
  return typeof file === "string" && file.length > 0 && !path.posix.isAbsolute(file)
    && !file.includes("\\") && file.split("/").every(part => part && part !== ".." && part !== ".");
}

export function classifyTest(file, policy) {
  return policy.overrides[file] ?? {
    level: policy.defaultLevel,
    reason: "Complete regression or mixed/unreviewed module; retained for preview, not deleted or counted as passed",
  };
}

export function selectTests(files, policy, phase, changed = []) {
  if (!["development", "preview", "release"].includes(phase)) throw new Error(`Unknown phase: ${phase}`);
  if (!changed.every(validChangedPath) || (changed.length && phase !== "preview")) throw new Error("Invalid preview change set");
  const entries = [...new Set(files)].sort().map((file) => ({ file, ...classifyTest(file, policy) }));
  const checks = policy.previewChecks;
  const requested = new Set(changed);
  const matches = (file, check) => requested.has(file) || check.inputs.some(input => requested.has(input));
  if (changed.some(file => !Object.entries(checks).some(([test, check]) => test === file || check.inputs.includes(file)))) {
    throw new Error("Unclassified preview change; use the complete bounded preview plan or declare its test owner");
  }
  const allowed = phase === "development" ? policy.developmentLevels : policy.previewLevels;
  const selected = phase === "preview"
    ? entries.filter(({ file }) => checks[file] && (!requested.size || matches(file, checks[file])))
      .map(entry => ({ ...entry, ...checks[entry.file] }))
    : entries.filter(entry => allowed.includes(entry.level));
  const selectedPaths = new Set(selected.map(entry => entry.file));
  return {
    phase,
    ...(requested.size ? { changeSet: [...requested].sort(), scope: "change_only_not_full_preview" } : {}),
    selected,
    deferred: entries.filter((entry) => !selectedPaths.has(entry.file)),
    fullAcceptance: false,
    executionAuthorized: false,
  };
}

export function discoverTests(root = REPO_ROOT) {
  const result = spawnSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--",
    ":(glob)**/test_*.py", ":(glob)**/*.node-test.*", ":(glob)**/*.test.*", ":(glob)**/*.spec.*"], {
    cwd: root, encoding: "utf8",
  });
  if (result.status !== 0) throw new Error("Cannot inventory repository test files");
  return [...new Set(result.stdout.split("\0"))].filter((file) => {
    if (!file || file.startsWith("docs/") || file.split("/").some((part) => part.startsWith("."))) return false;
    if (!/(?:^|\/)test_[^/]+\.py$|\.(?:node-test|test|spec)\.[cm]?[jt]sx?$/.test(file)) return false;
    const absolute = path.join(root, file);
    return fs.existsSync(absolute) && fs.lstatSync(absolute).isFile();
  }).sort();
}

export function buildInventory(files, policy) {
  const entries = [...new Set(files)].sort().map((file) => ({ file, ...classifyTest(file, policy) }));
  return {
    schemaVersion: "navia-test-inventory/v1",
    classificationUnit: "complete_test_file_not_individual_parameterized_case",
    scope: "Git-visible repository test modules; ignored artifacts, private external qualification and standalone live collector scripts are excluded",
    counts: Object.fromEntries([0, 1, 2, 3].map((level) => [level, entries.filter((entry) => entry.level === level).length])),
    entries,
  };
}

export function inventoryDefects(recorded, actual) {
  return JSON.stringify(recorded) === JSON.stringify(actual) ? [] : ["TEST_INVENTORY_DRIFT: regenerate inventory after adding/removing/reclassifying test modules"];
}
