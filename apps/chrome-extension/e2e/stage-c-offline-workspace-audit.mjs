import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { constants } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { build } from "wxt";

// Run in a loopback-only namespace. The local Runtime responses below are
// synthetic; this test never contacts the actual Runtime, page or Provider.
assert.ok(process.argv.length === 3 || process.argv.length === 4, "Use an output directory and optional explicit Chromium executable");
const interfaces = (await readFile("/proc/net/dev", "utf8")).split("\n").slice(2)
  .filter((line) => line.includes(":")).map((line) => line.split(":")[0].trim());
assert.deepEqual(interfaces, ["lo"], "A loopback-only network namespace is required");
const executablePath = process.argv[3] ? path.resolve(process.argv[3]) : chromium.executablePath();
await access(executablePath, constants.X_OK);
const browserVersion = execFileSync(executablePath, ["--version"], { encoding: "utf8", timeout: 5000 }).trim();
const output = path.resolve(process.argv[2], "headless");
await mkdir(output);
const root = fileURLToPath(new URL("../", import.meta.url));
const scratch = await mkdtemp(path.join(tmpdir(), "navia-workspace-audit-"));
const extension = path.join(scratch, "extension");
const sessionToken = randomBytes(32).toString("base64url");
const fixture = (letter, label) => {
  const taskId = `media_task_${letter.repeat(32)}`;
  const sourceIdentity = `portal:bilibili:SYNTHETIC${label}:1:1`;
  const summary = `合成样例 ${label}：本段说明主路径与交互证据。`;
  const identity = { taskId, sourceIdentity, state: "ready", revision: 4, knowledgeImportStatus: "deferred_to_v4" };
  const outline = { outlineId: `outline_${letter}`, taskId, taskRevision: 4, title: `离线示例 ${label}`, summary, contentSha256: letter.repeat(64) };
  return {
    task: { ...identity, createdAt: "2026-11-21T00:00:00Z", updatedAt: "2026-11-21T00:01:00Z",
      terminalFailureCode: null, currentOutlineId: outline.outlineId,
      projections: { schemaVersion: "v3-media-outline-taskstore/v2", task: identity, evidenceCatalog: [],
        outline: { ...outline, sections: [] }, timeline: [], mindmap: { nodes: [] }, terminalFailureCode: null } },
    projection: { schemaVersion: "v3-media-workspace-comprehension-projection/v1",
      task: { taskId, taskRevision: 4, sourceIdentity, mediaDurationMs: 90000, outlineId: outline.outlineId },
      authorization: { groundedTextCloudStatus: "disabled", providerId: null, modelId: null, outboundDerivedTextSha256: null, rawMediaUploadCount: 0 },
      evidenceCatalog: [],
      outline: { ...outline, chapters: [{ chapterId: `chapter_${letter.repeat(16)}`, parentChapterId: null, depth: 1, order: 0,
        startMs: 0, endMs: 90000, title: `第一章 ${label}`, thesis: "合成章节用于检查导航，不代表视频语义质量。",
        keyPoints: ["隔离数据", "当前任务绑定"], evidenceIds: [], representativeFrameEvidenceId: null }] },
      timeline: { projectionId: `timeline_${letter}`, outlineId: outline.outlineId, contentSha256: letter.repeat(64), chapterIds: [`chapter_${letter.repeat(16)}`], moments: [] },
      mindmap: { projectionId: `mindmap_${letter}`, outlineId: outline.outlineId, contentSha256: letter.repeat(64), nodes: [] } },
  };
};
const a = fixture("a", "A");
const b = fixture("b", "B");
const cases = [];
async function fingerprintBuild(directory) {
  const hash = createHash("sha256");
  const assets = (await readdir(directory, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)))
    .sort();
  for (const asset of assets) {
    const bytes = await readFile(path.join(directory, asset));
    hash.update(asset).update("\0").update(createHash("sha256").update(bytes).digest());
  }
  return hash.digest("hex");
}
let context;
let buildSha256;
try {
  await build({ root, outDir: extension, outDirTemplate: ".", mode: "production", browser: "chrome", manifestVersion: 3 });
  await readFile(path.join(extension, "workspace.html"));
  buildSha256 = await fingerprintBuild(extension);
  context = await chromium.launchPersistentContext(path.join(scratch, "profile"), {
    executablePath, channel: "chromium", headless: true, timeout: 16000, serviceWorkers: "allow",
    viewport: { width: 1280, height: 820 },
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, "--mute-audio"],
  });
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 12000 });
  const base = `chrome-extension://${new URL(worker.url()).host}/workspace.html`;
  let offline = false;
  const unexpected = [];
  await context.route(/https?:\/\//, async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1:17861") return route.abort();
    if (offline) return route.abort();
    const ok = (data) => route.fulfill({ json: { ok: true, data } });
    const missing = () => route.fulfill({ status: 404, json: { ok: false, error: { message: "Not in offline fixture" } } });
    if (url.pathname === "/v1/companion/sessions" && route.request().method() === "POST") {
      return ok({ schemaVersion: "navia-companion-session/v1", sessionId: `comp_session_${"a".repeat(32)}`,
        runtimeInstanceId: `runtime_${"a".repeat(32)}`, persisted: false, token: sessionToken });
    }
    if (url.pathname === "/v1/knowledge/permissions") return ok({ permissions: [] });
    for (const { task, projection } of [a, b]) {
      if (url.pathname === `/v1/media/outline-tasks/${task.taskId}`) return ok({ task });
      if (url.pathname === `/v1/media/tasks/${task.taskId}/comprehension` && url.searchParams.get("revision") === "4") return ok({ projection });
      if (url.pathname === `/v2/media/tasks/${task.taskId}/workspace`) return missing();
    }
    if (route.request().method() !== "GET") unexpected.push(url.pathname);
    return missing();
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(8000);
  const capture = async (name) => {
    await page.screenshot({ path: path.join(output, name + ".png"), animations: "disabled" });
    cases.push(name);
  };
  const outlineHeading = (item) => page.getByRole("heading", {
    level: 2, name: item.projection.outline.title, exact: true,
  });
  const open = async (item) => {
    await page.goto(`${base}#/media/tasks/${item.task.taskId}/outline`);
    await outlineHeading(item).waitFor();
    const shell = page.getByTestId("media-product-shell");
    assert.equal(await shell.getAttribute("data-task-id"), item.task.taskId);
    assert.equal(await shell.getAttribute("data-task-revision"), "4");
  };
  await open(a);
  await capture("01-outline-a");
  await open(b);
  assert.equal(await outlineHeading(a).count(), 0);
  await capture("02-outline-b");
  await page.goBack();
  await outlineHeading(a).waitFor();
  await page.reload();
  await outlineHeading(a).waitFor();
  cases.push("back-and-reload");
  await page.setViewportSize({ width: 768, height: 820 });
  const timelineLink = page.getByRole("link", { name: "时间线", exact: true });
  await timelineLink.focus();
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "章节时间线" }).waitFor();
  await capture("03-timeline-narrow");
  offline = true;
  await page.reload();
  await page.getByText(/历史任务内容已暂时隐藏/).waitFor();
  assert.equal(await page.getByTestId("media-product-shell").getAttribute("data-task-id"), "");
  await capture("04-runtime-offline");
  assert.deepEqual(unexpected, [], "unplanned Runtime request");
} finally {
  try {
    await context?.close();
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
await writeFile(path.join(output, "headless-receipt.json"), JSON.stringify({
  scope: "headless synthetic Runtime, fresh production build",
  buildSha256, browserVersion, cases, browserClosed: true, scratchRemoved: true,
}, null, 2) + "\n", { flag: "wx" });
