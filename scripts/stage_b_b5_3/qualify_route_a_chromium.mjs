import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { BROWSER_TRANSPORT, browserStartupCustodyClosed, browserStartupFailureFacts,
  launchOwnedBrowser, resolveBrowserLaunchPlan } from "./lib/browser_launch.mjs";
import { buildPregrantedFixture } from "./lib/extension_fixture.mjs";
import { createPreviewPhaseTemp, privateDirectoryIdentity } from "./lib/preview_operation_custody.mjs";
import { checkDiskReserve, createOwnedOperationRoots, removeExactOwnedRoot, validateFreshOwnedRoot,
  resolveRepositoryFile, ROUTE_A_V66_EXTENSION, V66_PRODUCT_SOURCE_PINS, validateV66MountedBuild,
  validatePlaywrightBrowserIdentity } from "./bounded_human_preview_operation.mjs";

const repositoryRoot = fs.realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const design = "docs/active/project/design";
const v66 = ["--v66-supervisor", "--v66-worker"].includes(process.argv[2]);
const shortRoot = v66 || ["--short-root-supervisor", "--short-root-worker"].includes(process.argv[2]);
const approvalRelative = `${design}/${v66 ? "stage-c-route-a-v66-chromium-approval"
  : shortRoot ? "stage-c-route-a-v60-short-root-approval" : "stage-c-route-a-v59-followup-approval"}.json`;
const proposalRelative = `${design}/${v66 ? "stage-c-route-a-v66-build-custody-offline-scope.json"
  : shortRoot ? "stage-c-route-a-v60-launch-parity.md" : "stage-c-route-a-v59-followup-admission.md"}`;
const v66TempRoot = "/tmp";
const sha = relative => digest(fs.readFileSync(path.join(repositoryRoot, relative)));
const readJson = relative => JSON.parse(fs.readFileSync(path.join(repositoryRoot, relative), "utf8"));

function extensionManifest(relative, physicalRoot = path.join(repositoryRoot, relative)) {
  const entries = [];
  function walk(logical, physical) {
    for (const name of fs.readdirSync(physical)) {
      const file = `${logical}/${name}`, disk = path.join(physical, name);
      const stat = fs.lstatSync(disk);
      if (stat.isDirectory()) walk(file, disk);
      else {
        assert.ok(stat.isFile());
        entries.push([file, `${file}\t${digest(fs.readFileSync(disk))}\t${stat.size}`]);
      }
    }
  }
  walk(relative, physicalRoot);
  entries.sort(([a], [b]) => a.localeCompare(b));
  return digest(entries.map(([, line]) => line).join("\n"));
}

function v66HostBuildUnchanged() {
  const target = path.join(repositoryRoot, ROUTE_A_V66_EXTENSION.logicalRoot);
  const mountField = target.replace(/[\t\n \\]/g, char => `\\${char.charCodeAt(0).toString(8).padStart(3, "0")}`);
  return !fs.readFileSync("/proc/self/mountinfo", "utf8").split("\n")
    .some(line => line.split(" ")[4] === mountField)
    && extensionManifest(ROUTE_A_V66_EXTENSION.logicalRoot) === "50fdbdd3d89f9730ed184995e139650d9b0adba4d22598f129860a8c0f6e6f4c";
}

function v66PhysicalBuild(plan) {
  const source = process.env.NAVIA_V66_BUILD_DIR;
  assert.ok(typeof source === "string" && path.isAbsolute(source) && fs.realpathSync(source) === source);
  const stat = fs.lstatSync(source);
  assert.ok(stat.isDirectory() && (stat.mode & 0o777) === 0o700 && stat.uid === process.getuid());
  assert.deepEqual({ dev: stat.dev, ino: stat.ino, uid: stat.uid }, plan.mountBinding.directoryIdentity);
  assert.equal(extensionManifest(ROUTE_A_V66_EXTENSION.logicalRoot, source), plan.extensionManifestSha256);
  return source;
}

function admission() {
  const basename = v66 ? "stage-c-route-a-v66-chromium-qualification"
    : shortRoot ? "stage-c-route-a-short-root-qualification" : "stage-c-route-a-chromium-qualification";
  const planRelative = `${design}/${basename}-plan.json`;
  const reviewRelative = `${design}/${basename}-review.json`;
  const control = readJson(`${design}/v3-execution-control.json`);
  const packet = readJson("docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json");
  const gate = control.nextClaudeCodeGate;
  const planSha256 = sha(planRelative);
  const approvalSha256 = sha(approvalRelative);
  assert.equal(gate?.visibleActionAllowed, false);
  assert.equal(control.currentAuthorization?.consumed, true);
  assert.deepEqual(gate.browserQualificationAdmission, {
    status: "qualified_for_one_local_attempt", planSha256, approvalSha256,
    reviewSha256: sha(reviewRelative), maximumAttempts: 1, dualVideoAllowed: false,
  });
  assert.deepEqual(packet.browserQualificationAdmission, gate.browserQualificationAdmission);
  assert.deepEqual(packet.coordinate, control.coordinate);
  const review = readJson(reviewRelative);
  assert.equal(review?.planSha256, planSha256);
  assert.equal(review?.result, "READY");
  assert.equal(review?.independentNoncontributor, true);
  const plan = readJson(planRelative);
  assert.equal(approvalSha256, plan.approvalSha256);
  assert.equal(sha(proposalRelative), plan.proposalSha256);
  for (const [relative, expected] of Object.entries(plan.sourcePins)) assert.equal(sha(relative), expected);
  if (v66) {
    const approval = readJson(approvalRelative);
    const now = Date.now();
    assert.equal(plan.schemaVersion, "navia-route-a-v66-chromium-qualification-plan/v1");
    assert.equal(control.currentAuthorization.runId, "gc-b6b-20261206T150309Z");
    assert.equal(gate.standingRunStartsUsed, 4);
    assert.equal(plan.proposalSha256, "6feb3a6ce8397931c2dc7bee06832a34bbcfafefd00d6f539d857dc207d88234");
    assert.deepEqual(approval, {
      schemaVersion: "navia-route-a-v66-chromium-approval/v1", proposalSha256: plan.proposalSha256,
      startsAtUtc: "2026-12-06T12:20:12Z", endsAtUtc: "2026-12-07T00:20:12Z",
      expiresAtUtc: plan.expiresAtUtc, maximumAttempts: 1, standingStartsBefore: 4,
      cookieReads: 0, providerRequests: 0, runtimeStarts: 0, realSiteVisits: 0, mediaTasks: 0,
    });
    const expiry = Date.parse(plan.expiresAtUtc);
    assert.equal(new Date(expiry).toISOString(), plan.expiresAtUtc);
    assert.ok(now >= Date.parse(approval.startsAtUtc) && now + 60_000 <= expiry
      && expiry <= Date.parse(approval.endsAtUtc));
    assert.equal(plan.freshDualVideoActivation, false);
    assert.equal(plan.rootPlatform, "posix_tmp");
    assert.equal(fs.realpathSync(v66TempRoot), v66TempRoot);
    assert.deepEqual(Object.keys(plan.sourcePins).sort(), [
      "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
      "scripts/stage_b_b5_3/lib/browser_launch.mjs", "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
      "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
      "scripts/stage_b_b5_3/qualify_route_a_chromium.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs",
    ]);
    assert.ok(Object.keys(plan.sourcePins).every(relative => resolveRepositoryFile(repositoryRoot, relative)));
    assert.deepEqual(plan.productSourcePins, V66_PRODUCT_SOURCE_PINS);
    for (const [relative, expected] of Object.entries(V66_PRODUCT_SOURCE_PINS)) {
      assert.ok(resolveRepositoryFile(repositoryRoot, relative));
      assert.equal(sha(relative), expected);
    }
    assert.equal(plan.extensionManifestSha256, ROUTE_A_V66_EXTENSION.extensionManifestSha256);
    assert.ok(v66 && process.argv[2] === "--v66-worker"
      ? validateV66MountedBuild({ repositoryRoot, mountBinding: plan.mountBinding }) : v66HostBuildUnchanged());
  }
  return { plan, planSha256, approvalSha256 };
}

function evidenceParent() {
  const dir = path.join(repositoryRoot, "docs/active/project/evidence/v3_media_companion/v3-completion");
  assert.equal(fs.realpathSync(dir), dir);
  return dir;
}

function supervisorDirectory(approvalSha256) {
  return path.join(evidenceParent(), `hpreview-chromium-supervisor-${approvalSha256}`);
}

async function qualify() {
  const started = Date.now();
  const { plan, planSha256, approvalSha256 } = admission();
  const deadline = Math.min(started + 52_000, v66 ? Date.parse(plan.expiresAtUtc) - 4000 : Infinity);
  assert.equal(process.pid, 1);
  assert.ok(Object.keys(os.networkInterfaces()).every(name => name === "lo"));
  assert.ok(!Object.keys(process.env).some(key => /COOKIE|PROVIDER/i.test(key)));
  assert.ok(fs.fstatSync(0).isFIFO() || fs.fstatSync(0).isSocket());
  const challenge = fs.readFileSync(0);
  assert.equal(challenge.length, 32);
  const owner = JSON.parse(fs.readFileSync(path.join(supervisorDirectory(approvalSha256), "dispatch.json")));
  assert.deepEqual(owner, { planSha256, approvalSha256, challengeSha256: digest(challenge) });
  const extension = "apps/chrome-extension/chrome-mv3-unpacked";
  assert.equal(extensionManifest(extension), plan.extensionManifestSha256);
  assert.equal(validatePlaywrightBrowserIdentity({ repositoryRoot, plan }).ok, true);
  const require = createRequire(path.join(repositoryRoot, "apps/chrome-extension/package.json"));
  const { chromium } = require("playwright");
  // Exclusive directory creation consumes only this approval's qualification slot.
  // No historic claim store is opened, and interruption cannot make the slot reusable.
  const claim = path.join(evidenceParent(), `hpreview-chromium-qualification-${approvalSha256}`);
  fs.mkdirSync(claim, { mode: 0o700 });

  const root = shortRoot ? path.join(v66 ? v66TempRoot : os.tmpdir(), plan.rootBasename)
    : fs.mkdtempSync(path.join(os.tmpdir(), "navia-route-a-chromium-"));
  if (shortRoot) {
    assert.match(plan.rootBasename, /^nhp-[a-f0-9]{16}$/);
    assert.ok(validateFreshOwnedRoot({ ownedRoot: root, repositoryRoot }));
  }
  const roots = shortRoot ? createOwnedOperationRoots(root) : null;
  if (shortRoot) assert.equal(roots.ok, true);
  const identity = shortRoot ? roots.rootIdentity : privateDirectoryIdentity(root);
  const originalTmpdir = process.env.TMPDIR;
  const receipt = { schemaVersion: "navia-route-a-chromium-qualification/v1",
    approvalSha256, planSha256, attemptClaimed: true,
    launchAttempts: 0, browserContextReady: false, localPageVerified: false,
    browserClosed: false, ownedRootRemoved: false, failureCode: null, passed: false };
  if (v66) receipt.extensionWorkerVerified = false;
  let handle;
  try {
    let fixtureParent = root;
    let profileDir = path.join(root, "profile");
    if (shortRoot) {
      const phase = createPreviewPhaseTemp(roots.privateRoot, "runner", new Date(deadline).toISOString());
      const phaseRoot = phase.TMPDIR;
      const profileParent = fs.mkdtempSync(path.join(phaseRoot, "navia-b5-3-bvid5-"));
      profileDir = fs.mkdtempSync(path.join(profileParent, "navia-t01-profile-"));
      fixtureParent = fs.mkdtempSync(path.join(phaseRoot, "navia-b5-3-rtbvid5-"));
      assert.ok(Buffer.byteLength(path.join(phaseRoot, ".org.chromium.Chromium.XXXXXX", "SingletonSocket")) <= 100);
      process.env.TMPDIR = phaseRoot;
    }
    const fixture = buildPregrantedFixture(path.join(repositoryRoot, extension), fixtureParent);
    let expectedWorkerUrl;
    if (v66) {
      assert.equal(digest(fs.readFileSync(path.join(fixture.fixturePath, "background.js"))), ROUTE_A_V66_EXTENSION.backgroundJsSha256);
      const manifest = JSON.parse(fs.readFileSync(path.join(fixture.fixturePath, "manifest.json"), "utf8"));
      assert.equal(manifest.key, undefined);
      // Chromium's unpacked, unkeyed POSIX extension ID derives from the canonical path.
      const id = [...digest(fs.realpathSync(fixture.fixturePath)).slice(0, 32)]
        .map(nibble => String.fromCharCode(97 + Number.parseInt(nibble, 16))).join("");
      expectedWorkerUrl = `chrome-extension://${id}/background.js`;
    }
    const resolved = resolveBrowserLaunchPlan({ chromium, repositoryRoot, profileDir,
      extensionRoot: fixture.fixturePath, headless: false });
    assert.ok(resolved.ok && resolved.plan.transportClass === BROWSER_TRANSPORT.LINUX_PLAYWRIGHT
      && resolved.plan.argv.includes("--mute-audio"));
    assert.ok(Date.now() < deadline - 10_000);
    if (v66) assert.ok(checkDiskReserve(v66TempRoot).ok);
    resolved.plan.launchOptions.timeout = Math.min(25_000, deadline - Date.now() - 10_000);
    receipt.launchAttempts++;
    handle = await launchOwnedBrowser({ plan: resolved.plan });
    receipt.browserContextReady = true;
    const context = handle.nativeContext;
    await context.route("**/*", route => route.abort());
    if (v66) {
      const isBackgroundWorker = worker => worker.url() === expectedWorkerUrl;
      const worker = context.serviceWorkers().find(isBackgroundWorker) ?? await context.waitForEvent("serviceworker", {
        predicate: isBackgroundWorker, timeout: Math.max(1, Math.min(5000, deadline - Date.now() - 6000)),
      });
      receipt.extensionWorkerVerified = isBackgroundWorker(worker);
      assert.ok(receipt.extensionWorkerVerified);
    }
    const page = context.pages()[0] ?? await context.newPage();
    await page.goto("about:blank", { timeout: Math.max(1, Math.min(5000, deadline - Date.now())) });
    assert.equal(page.url(), "about:blank");
    receipt.localPageVerified = true;
  } catch (error) {
    const failure = browserStartupFailureFacts(error);
    receipt.failureCode = failure?.code ?? "QUALIFICATION_LOCAL_PREREQUISITE_FAILED";
    receipt.browserClosed = receipt.launchAttempts === 0 || browserStartupCustodyClosed(failure);
  } finally {
    if (handle) {
      try { receipt.browserClosed = (await handle.close())?.ok === true; }
      catch { receipt.browserClosed = false; }
    }
    if (originalTmpdir === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = originalTmpdir;
    if (receipt.browserClosed && Date.now() < deadline) {
      receipt.ownedRootRemoved = removeExactOwnedRoot(root, identity, { beforeRemoval: () => Date.now() < deadline });
    }
  }
  receipt.passed = receipt.launchAttempts === 1 && receipt.browserContextReady && receipt.localPageVerified
    && (!v66 || receipt.extensionWorkerVerified)
    && receipt.browserClosed && receipt.ownedRootRemoved && receipt.failureCode === null && Date.now() < deadline;
  if (!receipt.passed && receipt.failureCode === null) receipt.failureCode = "QUALIFICATION_CLEANUP_UNPROVED";
  console.log(JSON.stringify(receipt));
  process.exitCode = receipt.passed ? 0 : 1;
}

function supervise() {
  const { plan, planSha256, approvalSha256 } = admission();
  const source = v66 ? v66PhysicalBuild(plan) : null;
  const target = v66 ? path.join(repositoryRoot, ROUTE_A_V66_EXTENSION.logicalRoot) : null;
  const expiresAt = v66 ? Date.parse(plan.expiresAtUtc) : Infinity;
  if (v66) {
    assert.ok(checkDiskReserve(v66TempRoot).ok && /^nhp-[a-f0-9]{16}$/.test(plan.rootBasename));
    assert.equal(fs.lstatSync(path.join(v66TempRoot, plan.rootBasename), { throwIfNoEntry: false }), undefined);
    assert.ok(validatePlaywrightBrowserIdentity({ repositoryRoot, plan }).ok);
  }
  assert.equal(fs.existsSync(path.join(evidenceParent(), `hpreview-chromium-qualification-${approvalSha256}`)), false);
  // Reserve the only dispatch before spawning. Survives an interrupted supervisor.
  const output = supervisorDirectory(approvalSha256);
  fs.mkdirSync(output, { mode: 0o700 });
  const challenge = randomBytes(32);
  fs.writeFileSync(path.join(output, "dispatch.json"),
    JSON.stringify({ planSha256, approvalSha256, challengeSha256: digest(challenge) }),
  { flag: "wx", mode: 0o600 });
  const env = Object.fromEntries(["HOME", "PATH", "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR",
    "XAUTHORITY", "NAVIA_BROWSER_EXECUTABLE"].filter(key => typeof process.env[key] === "string")
    .map(key => [key, process.env[key]]));
  if (v66) env.TMPDIR = v66TempRoot;
  const isolation = v66 ? ["--user", "--map-current-user", "--keep-caps", "--mount", "--net", "--pid",
    "--fork", "--kill-child", "--mount-proc", "--propagation", "private", "/bin/sh", "-eu", "-c",
    'mount --bind "$1" "$2"; mount -o remount,bind,ro "$2"; shift 2; exec /usr/bin/setpriv --bounding-set=-all --inh-caps=-all --ambient-caps=-all -- "$@"',
    "v66-isolation", source, target] : ["-Urnp", "--fork", "--kill-child", "--mount-proc"];
  const childBudgetMs = Math.min(57_000, expiresAt - Date.now() - 3000);
  assert.ok(childBudgetMs >= 54_000);
  const child = spawnSync("/usr/bin/timeout", ["--kill-after=3s", `${childBudgetMs / 1000}s`, "/usr/bin/unshare",
    ...isolation, process.execPath, fileURLToPath(import.meta.url),
    ...(v66 ? ["--v66-worker"] : shortRoot ? ["--short-root-worker"] : [])],
  { cwd: repositoryRoot, env, input: challenge, encoding: "utf8", maxBuffer: 4096 });
  let diagnostic = null;
  try {
    const r = JSON.parse(child.stdout.trim());
    const flags = ["attemptClaimed", "browserContextReady", "localPageVerified", "browserClosed", "ownedRootRemoved", "passed"];
    if (v66) flags.push("extensionWorkerVerified");
    const codes = [null, "B6_BROWSER_STARTUP_FAILED", "B6_BROWSER_CONTEXT_SHAPE_INVALID",
      "QUALIFICATION_LOCAL_PREREQUISITE_FAILED", "QUALIFICATION_CLEANUP_UNPROVED"];
    if (r.schemaVersion === "navia-route-a-chromium-qualification/v1" && r.planSha256 === planSha256
        && r.approvalSha256 === approvalSha256 && flags.every(key => typeof r[key] === "boolean")
        && [0, 1].includes(r.launchAttempts) && codes.includes(r.failureCode)) {
      diagnostic = Object.fromEntries([...flags, "launchAttempts", "failureCode"].map(key => [key, r[key]]));
    }
  } catch { /* No structured observation is a no-go, never inferred success. */ }
  const namespaceExited = v66 && child.status === 0 && child.signal === null && !child.error && diagnostic !== null;
  let hostBuildUnchanged = false, ownedRootAbsent = false;
  if (v66) {
    try { hostBuildUnchanged = v66HostBuildUnchanged(); } catch { /* Missing host proof remains false. */ }
    try { ownedRootAbsent = !fs.lstatSync(path.join(v66TempRoot, plan.rootBasename), { throwIfNoEntry: false }); }
    catch { /* Inaccessible root is not absent. */ }
  }
  const finishedAt = Date.now();
  const passed = child.status === 0 && child.signal === null && diagnostic?.launchAttempts === 1
    && diagnostic.attemptClaimed && diagnostic.browserContextReady && diagnostic.localPageVerified
    && (!v66 || (diagnostic.extensionWorkerVerified && namespaceExited && hostBuildUnchanged
      && ownedRootAbsent && finishedAt <= expiresAt))
    && diagnostic.browserClosed && diagnostic.ownedRootRemoved && diagnostic.passed && diagnostic.failureCode === null;
  const receipt = { schemaVersion: v66 ? "navia-route-a-v66-chromium-supervisor/v1" : "navia-route-a-chromium-supervisor/v1",
    approvalSha256, planSha256,
    observedExitCode: child.status, signal: child.signal,
    outcome: passed ? "qualified" : child.status === 124 ? "timeout" : "no_go",
    diagnostic, passed: Boolean(passed) };
  if (v66) Object.assign(receipt, {
    extensionManifestSha256: plan.extensionManifestSha256,
    mountBindingSha256: digest(JSON.stringify(plan.mountBinding)),
    namespaceExited, hostBuildUnchanged, ownedRootAbsent,
    standingStartsBefore: 4,
    // An unobserved child cannot earn another launch slot.
    standingStartsReserved: diagnostic?.launchAttempts === 0 ? 0 : 1,
    finishedAtUtc: new Date(finishedAt).toISOString(),
  });
  const bytes = JSON.stringify(receipt, null, 2) + "\n";
  fs.writeFileSync(path.join(output, "qualification.json"), bytes, { flag: "wx", mode: 0o600 });
  fs.writeFileSync(path.join(output, "PAYLOAD_MANIFEST.sha256"),
    `${digest(bytes)}  qualification.json\n`, { flag: "wx", mode: 0o600 });
  console.log(JSON.stringify(receipt));
  process.exitCode = passed ? 0 : 1;
}

try {
  if (process.argv.length === 3 && ["--supervisor", "--short-root-supervisor", "--v66-supervisor"].includes(process.argv[2])) supervise();
  else if (process.argv.length === 2 || (process.argv.length === 3 && ["--short-root-worker", "--v66-worker"].includes(process.argv[2]))) await qualify();
  else throw new Error("unexpected argument");
}
catch { console.log(JSON.stringify({ passed: false, failureCode: "QUALIFICATION_ADMISSION_REFUSED" })); process.exitCode = 2; }
