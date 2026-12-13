// A bounded NONCANDIDATE view of the existing owned runner, not a resource owner.
import fs from "node:fs";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { performance } from "node:perf_hooks";
import { activateStageAControl } from "./stage_a_activation.mjs";
import { STAGE_A_BUDGETS } from "./stage_a_diagnostics.mjs";
import { PROVIDER_LOCK, SELECTED_PROVIDER_ID } from "./contracts.mjs";
import { PREVIEW_RENEWED_WINDOW, PREVIEW_STANDING_WINDOW } from "./preview_standing_window.mjs";
import { POST_V74_SUCCESSOR_PROFILE, V76_STANDING_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PROFILE, CANCELLATION_SUCCESSOR_PROFILE, CONTROLLER_SUCCESSOR_PROFILE,
  MAPPING_SUCCESSOR_PROFILE, PREFLIGHT_SUCCESSOR_PROFILE } from "./preview_attribution_draft.mjs";

export const HUMAN_PREVIEW_MAX_MS = 7_200_000;
// The explicit INTERNAL profile of the complete human window: the PRIMARY
// source runs the FULL flow (its own one-shot graph and a REAL layout
// change) and the SECONDARY source runs the ordinary CORE flow in the SAME
// browser, sequentially, with two bound views and the A-B-A switching.
//
// The existing "core" and "full" defaults and the historical v2 record keep
// their exact meaning: the combination owns its OWN private v3 record with
// SEPARATED readiness predicates.
export const HUMAN_PREVIEW_COMBINATION_MODE = "full_primary_core_secondary";
export const HUMAN_PREVIEW_FAILURE = Object.freeze({
  PRIMARY_WORKSPACE_UNAVAILABLE: "B6_PREVIEW_PRIMARY_WORKSPACE_UNAVAILABLE",
  PRIMARY_SEEK_INTERACTION_FAILED: "B6_PREVIEW_PRIMARY_SEEK_INTERACTION_FAILED",
  CONCEPT_ENTRY_REFUSED: "B6_PREVIEW_CONCEPT_ENTRY_REFUSED",
  CONCEPT_CONFIRM_PREPARATION_FAILED: "B6_PREVIEW_CONCEPT_CONFIRM_PREPARATION_FAILED",
  SEEK_FALLBACK: "B6_PREVIEW_SEEK_FALLBACK",
  SEEK_BLOCKED: "B6_PREVIEW_SEEK_BLOCKED",
  SEEK_BLOCKED_SOURCE: "B6_PREVIEW_SEEK_BLOCKED_SOURCE",
  SEEK_BLOCKED_TARGET: "B6_PREVIEW_SEEK_BLOCKED_TARGET",
  SEEK_BLOCKED_PLAYBACK: "B6_PREVIEW_SEEK_BLOCKED_PLAYBACK",
  SEEK_BLOCKED_COMMAND: "B6_PREVIEW_SEEK_BLOCKED_COMMAND",
  SEEK_BLOCKED_OBSERVATION: "B6_PREVIEW_SEEK_BLOCKED_OBSERVATION",
  SEEK_ALERT: "B6_PREVIEW_SEEK_ALERT",
  SEEK_RECEIPT_TIMEOUT: "B6_PREVIEW_SEEK_RECEIPT_TIMEOUT",
  SEEK_RECEIPT_INVALID: "B6_PREVIEW_SEEK_RECEIPT_INVALID",
  PRODUCT_CONFIRMATION_INVALID: "B6_PREVIEW_PRODUCT_CONFIRMATION_INVALID",
  PRODUCT_CONFIRMATION_REQUIRED: "B6_PREVIEW_PRODUCT_CONFIRMATION_REQUIRED",
  PRODUCT_CONFIRMATION_INTERRUPTED: "B6_PREVIEW_PRODUCT_CONFIRMATION_INTERRUPTED",
  LAYOUT_SAVE_UNPROVED: "B6_PREVIEW_LAYOUT_SAVE_UNPROVED",
  LAYOUT_READBACK_UNPROVED: "B6_PREVIEW_LAYOUT_READBACK_UNPROVED",
  LAYOUT_RENDER_UNPROVED: "B6_PREVIEW_LAYOUT_RENDER_UNPROVED",
});
export const HUMAN_PREVIEW_FAILURE_CODES = Object.freeze(Object.values(HUMAN_PREVIEW_FAILURE));
function primaryPreviewFailure(error, fallbackCode) {
  if (HUMAN_PREVIEW_FAILURE_CODES.includes(error?.code)) return error;
  return Object.assign(new Error(fallbackCode), { code: fallbackCode });
}

export function readHumanPreviewGraphCleanupKnown(privateRoot) {
  try {
    const preview = JSON.parse(fs.readFileSync(path.join(privateRoot, "human-preview.json"), "utf8"));
    return preview?.graphCleanupKnown === true;
  } catch {
    // Missing or unreadable cleanup is negative evidence, not a new exception.
    return false;
  }
}

const BLOCKED_SEEK_CODES = new Map([
  ["V3_MEDIA_PAGE_IDENTITY_INCOMPLETE", HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_SOURCE],
  ["V3_MEDIA_PORTAL_UNSUPPORTED", HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_SOURCE],
  ["V3_MEDIA_PORTAL_AMBIGUOUS", HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_SOURCE],
  ["V3_MEDIA_SEEK_INVALID", HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_TARGET],
  ["V3_MEDIA_PLAYBACK_UNAVAILABLE", HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_PLAYBACK],
]);
const HUMAN_PREVIEW_MODES = ["core", "full", HUMAN_PREVIEW_COMBINATION_MODE];
const HUMAN_PREVIEW_RECORD_SCHEMA = {
  core: "navia-human-preview/v2",
  full: "navia-human-preview/v2",
  [HUMAN_PREVIEW_COMBINATION_MODE]: "navia-human-preview/v3",
};

const GRAPH_EXPECTED_INPUT_KEYS = Object.freeze([
  "taskId", "taskRevision", "sourceIdentity", "semanticGenerationId",
  "evidenceCatalogSha256", "derivativeSha256",
]);
const GRAPH_RECIPIENT_KEYS = Object.freeze([
  "providerId", "modelId", "endpointClass", "structureMode", "endpointOrigin", "providerConfigSha256",
]);
const PREVIEW_RUN_BINDING_KEYS = Object.freeze([
  "schemaVersion", "runId", "registrySha256", "order", "bvid", "taskId", "sourceIdentity",
  "taskRevision", "derivativeSha256", "disposition", "displayCaptured", "displayAccountingKnown",
  "attemptCount", "requestCount",
]);

function exactKeys(value, keys) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join("\n") === [...keys].sort().join("\n"));
}

const CAPTURE_CASES = new Set(["c0-return", "c1-order5", "c1-order6", "c1-evidence5", "c1-evidence6", "c2-order5",
  "c2-order6", "c2-timeline", "c3-layout", "c3-reopened", "c4-narrow", "c4-restored", "failure"]);
const CAPTURE_CLIPS = new Set(["c2-order5", "c2-order6", "c3-layout"]);
const CAPTURE_MAX_BYTES = 100663296;
const CAPTURE_FRAME_MAX = 1048576;
const CONSENT_SELECTOR = '[data-testid="media-concept-confirm"],[role="dialog"],dialog[open]';
const CAPTURE_SURFACE = "main.media-product-main";

function visiblyFocusedWithin(surface, timeout) {
  return surface.evaluate(node => {
    const focus = node.ownerDocument.activeElement;
    if (!focus || focus === node || !node.contains(focus) || !focus.matches(":focus-visible")) return false;
    const item = focus.getBoundingClientRect(), main = node.getBoundingClientRect();
    const { innerWidth, innerHeight } = node.ownerDocument.defaultView;
    return Math.min(item.right, main.right, innerWidth) > Math.max(item.left, main.left, 0)
      && Math.min(item.bottom, main.bottom, innerHeight) > Math.max(item.top, main.top, 0);
  }, undefined, { timeout });
}

async function boundWorkspaceShell({ page, context, extensionId, taskId, revision, timeout, expectedHash = null,
  consentMayBeVisible = false }) {
  const url = new URL(page.url());
  if (page.context() !== context || url.protocol !== "chrome-extension:"
      || url.hostname !== extensionId || url.pathname !== "/workspace.html"
      || !url.hash.startsWith(`#/media/tasks/${encodeURIComponent(taskId)}/`)
      || (expectedHash !== null && url.hash !== expectedHash)
      || !Number.isSafeInteger(revision) || revision < 1) return null;
  const shell = page.getByTestId("media-product-shell");
  if (await shell.getAttribute("data-task-id", { timeout }) !== taskId
      || await shell.getAttribute("data-task-revision", { timeout }) !== String(revision)
      || (!consentMayBeVisible && await page.locator(CONSENT_SELECTOR).count() !== 0)
      || page.url() !== url.href) return null;
  return shell;
}

export function createWorkspaceEvidence({ context, extensionId, privateRoot, runId, signal, deadline,
  now = () => performance.now(), sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) }) {
  const root = path.join(privateRoot, "async-workspace-capture");
  let owned = false, bytes = 0, stills = 0;
  const entries = new Map();
  function publish() {
    if (!owned) return;
    try {
      fs.writeFileSync(path.join(root, "manifest.pending"), JSON.stringify({
        schemaVersion: "navia-hpreview-private-workspace-capture/v1", runId,
        cases: [...entries.values()],
      }) + "\n", { mode: 0o600, flag: "wx" });
      fs.renameSync(path.join(root, "manifest.pending"), path.join(root, "manifest.json"));
    } catch { /* No valid manifest means no evidence handoff. */ }
  }
  function entry(id) {
    if (!CAPTURE_CASES.has(id) || entries.has(id)) return null;
    const row = { id, status: "not_verified", reason: "capture_unavailable", frames: [] };
    entries.set(id, row);
    if (!owned && entries.size === 1) {
      try { fs.mkdirSync(root, { mode: 0o700 }); owned = true; } catch { /* Existing roots are not owned. */ }
    }
    return row;
  }
  async function frame(row, page, taskId, revision, stop, start, expectedHash = null) {
    if (!owned || signal?.aborted || now() >= stop) return "capture_stopped";
    try {
      const bound = () => boundWorkspaceShell({ page, context, extensionId, taskId, revision, expectedHash,
        timeout: Math.max(1, Math.min(400, Math.floor(stop - now()))) });
      const shell = await bound();
      if (!shell) return "capture_unbound_or_consent_visible";
      if (signal?.aborted || now() >= stop) return "capture_stopped";
      const surface = shell.locator(CAPTURE_SURFACE);
      const timeout = () => Math.max(1, Math.min(400, Math.floor(stop - now())));
      const focusBound = () => row.id !== "c4-narrow" || visiblyFocusedWithin(surface, timeout());
      const mask = page.locator(`${CONSENT_SELECTOR},.media-runtime-details,.media-evidence-view dl code,[data-evidence-return-id],video,audio,iframe`);
      let navigated = false, guard;
      const onNavigation = target => { if (target === page.mainFrame()) navigated = true; };
      page.on("framenavigated", onNavigation);
      let pixels;
      try {
        guard = await shell.evaluateHandle((node, consentSelector) => {
          let changed = false;
          const inspect = records => {
            for (const change of records) {
              if (change.target === node && change.type === "attributes") changed = true;
              for (const child of [...change.removedNodes, ...change.addedNodes]) {
                if (child === node || child.contains(node)
                    || child.nodeType === 1 && (child.matches(consentSelector) || child.querySelector(consentSelector))) changed = true;
              }
            }
          };
          const observer = new MutationObserver(inspect);
          observer.observe(node.ownerDocument, { subtree: true, childList: true, attributes: true,
            attributeFilter: ["data-task-id", "data-task-revision"] });
          return { finish() {
            inspect(observer.takeRecords());
            observer.disconnect();
            return !changed && node.isConnected && !node.ownerDocument.querySelector(consentSelector);
          } };
        }, CONSENT_SELECTOR, { timeout: Math.max(1, Math.min(400, Math.floor(stop - now()))) });
        if (navigated || signal?.aborted || now() >= stop || !await bound()) return "capture_unbound_or_consent_visible";
        if (!await focusBound()) return "capture_keyboard_focus_unproved";
        pixels = await surface.screenshot({ type: "png", mask, scale: "css", timeout: timeout() });
        if (!await bound() || !await guard.evaluate(value => value.finish()) || navigated) {
          return "capture_unbound_or_consent_visible";
        }
        if (!await focusBound()) return "capture_keyboard_focus_unproved";
      } finally {
        page.off("framenavigated", onNavigation);
        await guard?.evaluate(value => value.finish()).catch(() => {});
        await guard?.dispose().catch(() => {});
      }
      if (navigated) return "capture_unbound_or_consent_visible";
      if (signal?.aborted || now() >= stop) return "capture_stopped";
      if (!Buffer.isBuffer(pixels) || pixels.length < 8 || pixels.length > CAPTURE_FRAME_MAX
          || pixels.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
          || bytes + pixels.length > CAPTURE_MAX_BYTES) return "capture_bytes_refused";
      const file = `${row.id}-${String(row.frames.length).padStart(2, "0")}.png`;
      fs.writeFileSync(path.join(root, file), pixels, { flag: "wx", mode: 0o600 });
      bytes += pixels.length;
      row.frames.push({ file, elapsedMs: Math.floor(now() - start), bytes: pixels.length,
        sha256: createHash("sha256").update(pixels).digest("hex") });
      return null;
    } catch { return "capture_unavailable"; }
  }
  return {
    async still(id, page, taskId, revision, expectedHash = null) {
      if (CAPTURE_CLIPS.has(id) || stills >= 8) return;
      const row = entry(id);
      if (!row) return;
      stills++;
      const start = now();
      row.reason = await frame(row, page, taskId, revision, Math.min(deadline, start + 800), start, expectedHash);
      if (row.reason === null) row.status = "captured";
      publish();
    },
    async during(id, page, taskId, revision, action) {
      if (!CAPTURE_CLIPS.has(id)) return action();
      const row = entry(id);
      if (!row) return action();
      const start = now(), stop = Math.min(deadline, start + 8000);
      let ended = false, actionOk = false, sampledDuringAction = false;
      row.reason = await frame(row, page, taskId, revision, stop, start);
      const sampling = (async () => {
        while (!row.reason && !ended && row.frames.length < 23 && now() < stop && !signal?.aborted) {
          const reason = await frame(row, page, taskId, revision, stop, start);
          if (reason === "capture_unavailable" || reason === "capture_unbound_or_consent_visible") {
            // A reload can transiently remove the bound view. Never retain
            // those pixels; the final frame must independently bind again.
          } else if (reason) row.reason = reason;
          else if (!ended) sampledDuringAction = true;
          if (!ended) await sleep(250);
        }
      })().catch(() => { row.reason = "capture_unavailable"; });
      try {
        const result = await action();
        actionOk = true;
        return result;
      } finally {
        ended = true;
        await sampling;
        if (!row.reason && actionOk) row.reason = await frame(row, page, taskId, revision, stop, start);
        if (!actionOk) row.reason = "action_not_proved";
        if (!row.reason && sampledDuringAction && row.frames.length >= 3) row.status = "captured";
        else row.reason ??= "capture_incomplete";
        publish();
      }
    },
  };
}

function canonicalValue(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalValue).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonicalValue(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function previewRunBindingDigest(receipt) {
  return createHash("sha256").update(canonicalValue(receipt)).digest("hex");
}

export function validatePreviewRunBinding(receipt, { runId, registrySha256, taskId, bvid,
  sourceIdentity, taskRevision, derivativeSha256 } = {}) {
  if (!exactKeys(receipt, PREVIEW_RUN_BINDING_KEYS)
      || receipt.schemaVersion !== "navia-hpreview-run-source-binding/v1"
      || receipt.runId !== runId || !/^[A-Za-z0-9][A-Za-z0-9._-]{1,127}$/.test(runId ?? "")
      || receipt.registrySha256 !== registrySha256 || !/^[a-f0-9]{64}$/.test(registrySha256 ?? "")
      || receipt.order !== 5 || receipt.bvid !== bvid || bvid !== "BV1HTbi6LERi"
      || receipt.taskId !== taskId || !/^media_task_[0-9a-f]{32}$/.test(taskId ?? "")
      || receipt.sourceIdentity !== sourceIdentity || !isCanonicalPreviewSourceIdentity(sourceIdentity, bvid)
      || receipt.taskRevision !== taskRevision || !Number.isSafeInteger(taskRevision) || taskRevision < 1
      || receipt.derivativeSha256 !== derivativeSha256 || !/^[a-f0-9]{64}$/.test(derivativeSha256 ?? "")
      || receipt.disposition !== "complete" || receipt.displayCaptured !== true
      || receipt.displayAccountingKnown !== true || !Number.isSafeInteger(receipt.attemptCount)
      || receipt.attemptCount < 1 || receipt.attemptCount > 8
      || !Number.isSafeInteger(receipt.requestCount) || receipt.requestCount < 1 || receipt.requestCount > 8) return null;
  return Object.freeze({ receipt: structuredClone(receipt), sha256: previewRunBindingDigest(receipt) });
}

export function bindPreviewGraphStatusInput(status, { taskId, bvid, sourceIdentity, taskRevision,
  runBindingReceipt, runId, registrySha256, derivativeSha256 } = {}) {
  const expected = status?.expectedInput;
  const recipient = status?.recipient;
  const runBinding = validatePreviewRunBinding(runBindingReceipt, { runId, registrySha256, taskId, bvid,
    sourceIdentity, taskRevision, derivativeSha256 });
  if (!runBinding || status?.schemaVersion !== "navia-concept-status/v1" || status.taskId !== taskId
      || status.policyId !== "concept-graph-grounded-v1" || status.state !== "absent"
      || !exactKeys(expected, GRAPH_EXPECTED_INPUT_KEYS) || expected.taskId !== taskId
      || expected.taskRevision !== taskRevision || !Number.isSafeInteger(taskRevision) || taskRevision < 1
      || expected.sourceIdentity !== sourceIdentity || !isCanonicalPreviewSourceIdentity(sourceIdentity, bvid)
      || !/^[0-9a-f]{64}$/.test(expected.evidenceCatalogSha256 ?? "")
      || expected.derivativeSha256 !== derivativeSha256
      || !/^[0-9a-f]{64}$/.test(expected.derivativeSha256 ?? "")
      || !/^[0-9a-f-]{36}$/.test(expected.semanticGenerationId ?? "")
      || !exactKeys(recipient, GRAPH_RECIPIENT_KEYS)
      || ![recipient.providerId, recipient.modelId, recipient.endpointClass, recipient.structureMode,
        recipient.endpointOrigin].every(value => typeof value === "string" && value.length > 0)
      || !/^[0-9a-f]{64}$/.test(recipient.providerConfigSha256 ?? "")) return null;
  return Object.freeze({ expected: structuredClone(expected), runBindingSha256: runBinding.sha256,
    recipientConfigSha256: recipient.providerConfigSha256 });
}

export function bindProductGraphConfirmation(status, scope) {
  const input = bindPreviewGraphStatusInput(status, scope);
  if (!input || status.availability?.canGenerate !== true || status.availability.failureCode !== null
      || !/^[0-9a-f]{64}$/.test(status.confirmationInputSha256 ?? "")) return null;
  return Object.freeze({ ...input, inputSha256: status.confirmationInputSha256 });
}

export function productGraphRequestMatchesConfirmation(body, binding, taskId) {
  return Boolean(binding && exactKeys(body, ["schemaVersion", "idempotencyKey", "expected", "policyId", "consent", "confirmation"])
    && body.schemaVersion === "navia-concept-request/v1"
    && typeof body.idempotencyKey === "string"
    && /^([0-9a-f]{8})-([0-9a-f]{4})-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(body.idempotencyKey)
    && body.policyId === "concept-graph-grounded-v1" && body.consent === true
    && canonicalValue(body.expected) === canonicalValue(binding.expected)
    && exactKeys(body.confirmation, ["purposeId", "inputSha256", "recipientConfigSha256"])
    && body.confirmation.purposeId === "concept-graph-grounded-v1"
    && body.confirmation.inputSha256 === binding.inputSha256
    && body.confirmation.recipientConfigSha256 === binding.recipientConfigSha256
    && binding.expected.taskId === taskId);
}

export const ROUTE_A_GRAPH_APPROVAL = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-once-admission-decision.json",
  sha256: "bf87ca331576d5923ee120218fb60d3497e7847b72f6da22e57199c353989761",
  profile: "codex_delegated_route_a_once_v1",
});

export const ROUTE_A_FOLLOWUP_GRAPH_APPROVAL = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v59-followup-approval.json",
  sha256: "2e3e18e3b080c2e7863f17fab827ec418a13c6aa19be1a037c5824dcd2c5feee",
  profile: "codex_delegated_route_a_followup_once_v1",
});
export const ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-v60-short-root-approval.json",
  sha256: "b770a9470271a3ed95be522daab036ef39552bd16a6347b6b44245317b5f60f3",
  profile: "codex_delegated_route_a_short_root_once_v1",
});

export function strictGraphRecipientMatches(authority, recipient) {
  const approved = authority?.strictRecipient;
  return exactKeys(approved, GRAPH_RECIPIENT_KEYS)
    && approved.providerId === "hpreview-deepseek-graph"
    && approved.modelId === "deepseek-flash"
    && approved.endpointClass === "deepseek_strict_tool"
    && approved.endpointOrigin === "https://api.deepseek.com"
    && approved.structureMode === "deepseek_beta_strict_tool_v1"
    && typeof approved.providerConfigSha256 === "string"
    && /^[0-9a-f]{64}$/.test(approved.providerConfigSha256)
    && approved.providerConfigSha256 === authority.recipientConfigSha256
    && exactKeys(recipient, GRAPH_RECIPIENT_KEYS)
    && GRAPH_RECIPIENT_KEYS.every(key => recipient[key] === approved[key]);
}

export function delegatedGraphConfirmationAllowed({ authority, runId, binding, combination, signal,
  now = Date.now, recipient }) {
  const authorityKeys = ["profile", "runId", "approvalSha256", "recipientConfigSha256", "stopAtMs"];
  const strict = Boolean(authority && (Object.hasOwn(authority, "strictRecipient")
    || Object.hasOwn(authority, "credentialPath")));
  return combination === true && !signal?.aborted
    && exactKeys(authority, strict ? [...authorityKeys, "strictRecipient", "synthesisRecipientConfigSha256"] : authorityKeys)
    && authority.runId === runId
    && ([ROUTE_A_GRAPH_APPROVAL, ROUTE_A_FOLLOWUP_GRAPH_APPROVAL, ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL, PREVIEW_STANDING_WINDOW, PREVIEW_RENEWED_WINDOW, PREFLIGHT_SUCCESSOR_PROFILE, CONTROLLER_SUCCESSOR_PROFILE, MAPPING_SUCCESSOR_PROFILE, CANCELLATION_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PROFILE, POST_V74_SUCCESSOR_PROFILE, V76_STANDING_SUCCESSOR_PROFILE].some(approval =>
      authority.profile === approval.profile && authority.approvalSha256 === approval.sha256)
      || authority.profile === "codex_delegated_292_once" && /^[a-f0-9]{64}$/.test(authority.approvalSha256))
    && Number.isSafeInteger(authority.stopAtMs) && now() < authority.stopAtMs
    && (authority.profile !== PREVIEW_STANDING_WINDOW.profile || authority.stopAtMs <= Date.parse(PREVIEW_STANDING_WINDOW.endUtc))
    && (authority.profile !== PREVIEW_RENEWED_WINDOW.profile || (runId === PREVIEW_RENEWED_WINDOW.runId
      && authority.stopAtMs <= Date.parse(PREVIEW_RENEWED_WINDOW.endUtc)))
    && (strict ? /^[a-f0-9]{64}$/.test(authority.synthesisRecipientConfigSha256 ?? "")
      && authority.synthesisRecipientConfigSha256 !== authority.recipientConfigSha256
      && strictGraphRecipientMatches(authority, recipient)
      : recipient?.providerId === SELECTED_PROVIDER_ID && recipient.endpointClass === PROVIDER_LOCK)
    && /^[a-f0-9]{64}$/.test(binding?.recipientConfigSha256 ?? "")
    && binding.recipientConfigSha256 === authority.recipientConfigSha256
    && binding.recipientConfigSha256 === recipient.providerConfigSha256;
}

export async function waitForTrustedProductConfirmation({ context, page, signal, timeoutMs, onTrusted = () => {} }) {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1) return false;
  const bindingName = `__naviaTrustedConfirm_${randomUUID().replaceAll("-", "")}`;
  const token = randomUUID();
  const worldName = `navia-c3-confirm-${randomUUID()}`;
  const session = await context.newCDPSession(page);
  let timer;
  let abortHandler;
  let resolveClick;
  const click = new Promise(resolve => { resolveClick = resolve; });
  const expire = new Promise(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); });
  const aborted = new Promise(resolve => {
    if (!signal) return;
    abortHandler = () => resolve(false);
    if (signal.aborted) resolve(false);
    else signal.addEventListener("abort", abortHandler, { once: true });
  });
  let executionContextId = null;
  const onBinding = event => {
    if (event?.name === bindingName && event?.executionContextId === executionContextId
        && event?.payload === token) {
      onTrusted();
      resolveClick(true);
    }
  };
  try {
    await session.send("Page.enable");
    await session.send("Runtime.enable");
    const tree = await session.send("Page.getFrameTree");
    const frameId = tree?.frameTree?.frame?.id;
    if (typeof frameId !== "string" || !frameId) throw new Error("the preview main frame was not observable");
    const isolated = await session.send("Page.createIsolatedWorld", {
      frameId, worldName, grantUniveralAccess: false,
    });
    executionContextId = isolated?.executionContextId;
    if (!Number.isSafeInteger(executionContextId) || executionContextId < 1) {
      throw new Error("the isolated confirmation context was not created");
    }
    await session.send("Runtime.addBinding", { name: bindingName, executionContextName: worldName });
    session.on("Runtime.bindingCalled", onBinding);
    const source = `(() => { document.addEventListener("click", event => { if (!event.isTrusted) return; const target = event.target instanceof Element ? event.target.closest('[data-testid="media-concept-confirm-send"]') : null; if (target) globalThis[${JSON.stringify(bindingName)}](${JSON.stringify(token)}); }, true); })()`;
    const installed = await session.send("Runtime.evaluate", { expression: source, contextId: executionContextId });
    if (installed?.exceptionDetails) throw new Error("the isolated confirmation observer could not be installed");
    return await Promise.race([click, expire, aborted]);
  } finally {
    if (timer) clearTimeout(timer);
    if (abortHandler) signal?.removeEventListener("abort", abortHandler);
    session.off?.("Runtime.bindingCalled", onBinding);
    try { await session.detach(); } catch { /* the browser owner retains cleanup authority */ }
  }
}

/** Click one evidence seek exactly once and require its own fresh located receipt. */
export async function clickAndRequireLocatedSeek({ workspace, button, deadline = Infinity,
  remaining = () => 30_000, now = () => performance.now(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), check = () => {} }) {
  const failureCode = {
    fallback: HUMAN_PREVIEW_FAILURE.SEEK_FALLBACK,
    blocked: HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED,
    alert: HUMAN_PREVIEW_FAILURE.SEEK_ALERT,
    timeout: HUMAN_PREVIEW_FAILURE.SEEK_RECEIPT_TIMEOUT,
    invalid: HUMAN_PREVIEW_FAILURE.SEEK_RECEIPT_INVALID,
  };
  const requestedMs = Number(await button.getAttribute("data-seek-ms"));
  if (!Number.isSafeInteger(requestedMs) || requestedMs <= 0) {
    const error = new Error("the preview evidence seek control is unknown");
    error.code = failureCode.invalid;
    throw error;
  }
  const control = workspace.locator(".media-seek-control").filter({ has: button }).first();
  const receipt = control.locator("small[data-seek-outcome]").first();
  const alert = control.locator("small[role=\"alert\"]").first();
  const previousObservedAt = (await receipt.count()) > 0
    ? await receipt.getAttribute("data-seek-observed-at") : null;
  await button.click({ timeout: remaining() });
  const until = Math.min(typeof deadline === "number" ? deadline : Infinity, now() + 30_000);
  for (;;) {
    check();
    const present = await receipt.count();
    const observedAt = present > 0 ? await receipt.getAttribute("data-seek-observed-at") : null;
    const requested = present > 0 ? Number(await receipt.getAttribute("data-seek-requested-ms")) : null;
    const outcome = present > 0 ? await receipt.getAttribute("data-seek-outcome") : null;
    check();
    if (now() >= until) {
      const error = new Error("the preview evidence seek receipt was not observed");
      error.code = failureCode.timeout;
      throw error;
    }
    if (observedAt !== null && observedAt !== previousObservedAt && requested === requestedMs) {
      if (outcome === "located") return { requestedMs, observedAt, outcome };
      const error = new Error("the preview evidence seek was not located");
      let cause;
      if (outcome === "blocked") {
        const budget = Math.min(1000, until - now());
        const detail = budget >= 1 ? await receipt.evaluate(node => ({
          at: node.getAttribute("data-seek-observed-at"), target: Number(node.getAttribute("data-seek-requested-ms")),
          outcome: node.getAttribute("data-seek-outcome"), code: node.getAttribute("data-seek-failure-code"),
          phase: node.getAttribute("data-seek-failure-phase"),
        }), null, { timeout: Math.floor(budget) }).catch(() => null) : null;
        if (detail?.at === observedAt && detail.target === requestedMs && detail.outcome === outcome) {
          cause = BLOCKED_SEEK_CODES.get(detail.code);
          if (cause === HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_PLAYBACK) {
            if (detail.phase === "command") cause = HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_COMMAND;
            if (detail.phase === "observation") cause = HUMAN_PREVIEW_FAILURE.SEEK_BLOCKED_OBSERVATION;
          }
        }
      }
      error.code = outcome === "fallback" ? failureCode.fallback
        : outcome === "blocked" ? cause ?? failureCode.blocked : failureCode.invalid;
      throw error;
    }
    if ((await alert.count()) > 0) {
      const error = new Error("the preview evidence seek failed");
      error.code = failureCode.alert;
      throw error;
    }
    await sleep(100);
  }
}

export const CONCEPT_OPERATION_FAILURE_CODES = Object.freeze(JSON.parse(fs.readFileSync(new URL(
  "../../../docs/active/project/contracts/gc-c3-concept-graph/error.schema.json", import.meta.url), "utf8")).$defs.FailureCode.enum);
const conceptFailureCodes = new Set(CONCEPT_OPERATION_FAILURE_CODES);
const operationSchema = JSON.parse(fs.readFileSync(new URL(
  "../../../docs/active/project/contracts/gc-c3-concept-graph/operation.schema.json", import.meta.url), "utf8"));
const scopedWireBytes = fs.readFileSync(new URL(
  "../../../docs/active/project/contracts/gc-c3-concept-graph-scoped-v4/transport.schema.json", import.meta.url));
const scopedWireSchema = createHash("sha256").update(scopedWireBytes).digest("hex")
  === "f9e30b61af4bd827b88783aa5abebfe57bda006d372ca94273f87ef3431e21a0"
  ? JSON.parse(scopedWireBytes) : null;
export const CONCEPT_FAILURE_CLASSES = Object.freeze([
  "envelope_json", "envelope_type", "choice_count", "choice_type", "finish_absent", "finish_incomplete",
  "message_type", "tool_count", "tool_name", "tool_arguments_type", "tool_arguments_json", "unexpected_tool",
  "content_absent", "content_json", "content_type", "candidate_type", "candidate_schema", "node_key_duplicate",
  "node_reference", "node_seek", "node_identity_duplicate", "edge_endpoint", "edge_self", "edge_relation",
  "edge_reference", "edge_witness", "edge_identity_duplicate", "graph_size", "unknown",
]);
const diagnosticFields = new Set(["schemaVersion", "status", "assertions", "nodes", "edges", "candidateKey", "label", "kind",
  "evidenceIds", "seekMs", "sourceKey", "targetKey", "relation", "item", "unknown"]);
const diagnosticKeywords = new Set(["type", "const", "enum", "required", "additionalProperties", "minLength",
  "maxLength", "pattern", "minItems", "maxItems", "uniqueItems", "minimum", "maximum", "oneOf", "anyOf", "allOf", "unknown"]);
const conceptValidationStages = new Set(["response_unpack", "wire_validation", "scope_expansion",
  "final_candidate", "publication_validation", "unknown"]);
const CONCEPT_FAILURE_SCHEMA_V1 = "navia-private-concept-failure/v1";
const CONCEPT_FAILURE_SCHEMA_V2 = "navia-private-concept-failure/v2";
const conceptFinishCategories = new Set(["output_limit", "filtered", "provider_capacity", "aborted", "unknown"]);

export function validConceptFailureClassification({ validationStage, failureClass } = {}) {
  return conceptValidationStages.has(validationStage) && CONCEPT_FAILURE_CLASSES.includes(failureClass);
}

export function validConceptFinishDiagnostic({ validationStage, failureClass, finishCategory } = {}) {
  return validationStage === "response_unpack" && failureClass === "finish_incomplete"
    && conceptFinishCategories.has(finishCategory);
}

export function validConceptWireViolations(value) {
  const validLocation = location => {
    if (!scopedWireSchema || !Array.isArray(location) || location.length > 8) return false;
    let schema = scopedWireSchema;
    for (const part of location) {
      if (part === "item" && schema.type === "array") schema = schema.items;
      else if (typeof part === "string" && schema.properties && Object.hasOwn(schema.properties, part)) {
        schema = schema.properties[part];
      } else return false;
    }
    return true;
  };
  return Array.isArray(value) && value.length <= 8 && value.every(entry =>
    entry !== null && typeof entry === "object" && !Array.isArray(entry)
    && isExactKeySet(entry, ["keyword", "location"]) && diagnosticKeywords.has(entry.keyword)
    && validLocation(entry.location));
}

// The CLOSED vocabulary of the private Provider transport of ONE stage.
// The families are the existing runtime vocabulary: a status is never
// inferred and a family is never invented.
const PREVIEW_PROVIDER_TRANSPORT_FAMILIES = new Set([
  "none", "http_error", "timeout", "transport_error", "response_invalid", "unknown",
]);
const PREVIEW_PROVIDER_TRANSPORT_SCHEMA = "navia-private-provider-transport/v1";
const PREVIEW_PROVIDER_TRANSPORT_KEYS = ["schemaVersion", "attemptCountKnown", "attempts"];
const PREVIEW_PROVIDER_TRANSPORT_ATTEMPT_KEYS = ["upstreamHttpStatus", "errorFamily"];
const PREVIEW_PROVIDER_TRANSPORT_MAX_ATTEMPTS = 8;
export const SYNTHESIS_REFUSAL_ADAPTER_CODES = Object.freeze({
  V3510B_PROVIDER_AUTHORIZATION_DENIED: "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH",
  V3510B_PROVIDER_UNAVAILABLE: "V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
  V3510B_PROVIDER_RESPONSE_INVALID: "V352_SYNTHESIS_RESPONSE_INVALID",
  V3510B_PROVIDER_TIMEOUT: "V352_SYNTHESIS_TIMEOUT",
});

export function isPreviewProviderTransportAttempt(attempt) {
  if (!attempt || typeof attempt !== "object" || Array.isArray(attempt)
      || !isExactKeySet(attempt, PREVIEW_PROVIDER_TRANSPORT_ATTEMPT_KEYS)) return false;
  const { upstreamHttpStatus: status, errorFamily } = attempt;
  return (status === null || (Number.isInteger(status) && status >= 100 && status <= 599))
    && PREVIEW_PROVIDER_TRANSPORT_FAMILIES.has(errorFamily)
    && !(errorFamily === "none" && status === null);
}
// The CURRENT machine receipt of the runner and the CURRENT projected
// chapter diagnostic set. An older profile is never upgraded.
const PREVIEW_MACHINE_RECEIPT_SCHEMA = "v3-5.10-b5-3-source-receipt/v3";
const PREVIEW_CHAPTER_SET_SCHEMA = "v3-media-grounded-chapter-diagnostic-set/v2";
// The CANONICAL identity of an owned task and of an active registry.
const PREVIEW_TASK_ID_PATTERN = /^media_task_[0-9a-f]{32}$/;
const PREVIEW_REGISTRY_SHA256_PATTERN = /^[0-9a-f]{64}$/;

export function projectConceptOperation(operation) {
  const state = operationSchema.properties.state.enum.includes(operation?.state) ? operation.state : "unknown";
  return { graphState: state, graphTerminal: ["published", "failed", "cancelled"].includes(state) ? state : null,
    graphFailureCode: operation?.failureCode == null ? null : conceptFailureCodes.has(operation.failureCode) ? operation.failureCode : "unknown",
    graphCleanupState: operationSchema.properties.cleanupState.enum.includes(operation?.cleanupState) ? operation.cleanupState : "unknown" };
}

export function provePreviewGraphOutbound({ operation, primarySynthesisRequests, primaryTotalRequests }) {
  const { counters } = operation ?? {};
  if (operation?.state !== "published" || operation.cleanupState !== "complete"
      || !Number.isSafeInteger(primarySynthesisRequests) || primarySynthesisRequests < 1
      || !Number.isSafeInteger(primaryTotalRequests) || primaryTotalRequests > 8
      || counters?.httpAttempts !== 1 || counters.durableAdmissions !== 1
      || counters.taskAdmissions !== primaryTotalRequests
      || primaryTotalRequests !== primarySynthesisRequests + counters.httpAttempts) {
    throw new Error("primary preview graph outbound accounting differs from durable state");
  }
  return counters.httpAttempts;
}

export function projectConceptFailureDiagnostic(value, { taskId, operationId }) {
  if (value?.taskId !== taskId || value?.operationId !== operationId
      || !value?.failure || typeof value.failure !== "object") return null;
  const facts = value.failure;
  if (value.schemaVersion === CONCEPT_FAILURE_SCHEMA_V2) {
    if (!isExactKeySet(value, ["schemaVersion", "taskId", "operationId", "failure"])
        || typeof taskId !== "string" || !taskId || typeof operationId !== "string" || !operationId
        || !isExactKeySet(facts, ["validationStage", "failureClass", "finishCategory", "nodeCount", "edgeCount", "violations"])
        || !validConceptFinishDiagnostic(facts) || facts.nodeCount !== null || facts.edgeCount !== null
        || !Array.isArray(facts.violations) || facts.violations.length !== 0) return null;
    return { ...facts, violations: [] };
  }
  if (value.schemaVersion !== CONCEPT_FAILURE_SCHEMA_V1 || Object.hasOwn(facts, "finishCategory")) return null;
  if (facts.validationStage !== undefined && !conceptValidationStages.has(facts.validationStage)) return null;
  if (!CONCEPT_FAILURE_CLASSES.includes(facts.failureClass) || !Array.isArray(facts.violations)
      || facts.violations.length > 8) return null;
  const count = v => v === null || Number.isSafeInteger(v) && v >= 0 && v <= 1_000_000;
  if (!count(facts.nodeCount) || !count(facts.edgeCount)) return null;
  const violations = [];
  for (const entry of facts.violations) {
    if (!diagnosticKeywords.has(entry?.keyword) || !Array.isArray(entry?.location) || entry.location.length > 8
        || entry.location.some(word => !diagnosticFields.has(word))) return null;
    violations.push({ keyword: entry.keyword, location: [...entry.location] });
  }
  return { failureClass: facts.failureClass, nodeCount: facts.nodeCount, edgeCount: facts.edgeCount, violations,
    ...(facts.validationStage === undefined ? {} : { validationStage: facts.validationStage }) };
}

export function projectRecordedConceptFailureDiagnostic(record, identity) {
  const hasVersion = Object.hasOwn(record, "graphFailureDiagnosticSchemaVersion");
  const schemaVersion = hasVersion ? record.graphFailureDiagnosticSchemaVersion : CONCEPT_FAILURE_SCHEMA_V1;
  if (hasVersion && schemaVersion !== CONCEPT_FAILURE_SCHEMA_V2) return null;
  return projectConceptFailureDiagnostic({
    schemaVersion, taskId: record.graphFailureBinding?.taskId, operationId: record.graphFailureBinding?.operationId,
    failure: record.graphFailureDiagnostic,
  }, identity);
}

export function writePreviewGraphRefusalAuthority(privateRoot, { runId, operation, admission }) {
  if (!admission.matches(operation) || operation.state !== "failed"
      || operation.failureCode !== "CONCEPT_GRAPH_INVALID") return false;
  try {
    fs.writeFileSync(path.join(privateRoot, "human-preview-graph-refusal-authority.json"), JSON.stringify({
      schemaVersion: "navia-private-preview-graph-refusal-authority/v1", runId,
      taskId: operation.taskId, operationId: operation.operationId, idempotencyKey: operation.idempotencyKey,
      failureCode: operation.failureCode,
    }) + "\n", { mode: 0o600, flag: "wx" });
    return true;
  } catch { return false; }
}

/**
 * Project the typed Provider transport of the TERMINAL stage of ONE
 * machine receipt.
 *
 * The machine receipt is read BEFORE the owned root is disposed and it
 * carries the only typed upstream status and error family of the run.
 * The projection is PURE: it reads nothing, writes nothing, sends
 * nothing and it never guesses a value.
 *
 * The identity is INDEPENDENT: the expected run, order, bvid and
 * registry come from the caller and they are never taken from the
 * supplied record.  A missing, a foreign and a mismatched identity is
 * refused.
 *
 * Only the LAST stage is the terminal stage: an earlier KNOWN status is
 * never a substitute for an UNKNOWN terminal one and the counts of the
 * earlier stages are never summed.
 *
 * Every missing, malformed, foreign or disagreeing shape is NULL: it is
 * never an exception and never a partial projection.
 */
export function projectPreviewProviderTransport(machine, expected) {
  if (!machine || typeof machine !== "object" || Array.isArray(machine)) return null;
  if (machine.schemaVersion !== PREVIEW_MACHINE_RECEIPT_SCHEMA) return null;
  if (!expected || typeof expected !== "object" || Array.isArray(expected)) return null;
  const { runId, order, bvid, registrySha256 } = expected;
  if (typeof runId !== "string" || !runId) return null;
  if (typeof bvid !== "string" || !bvid) return null;
  if (typeof registrySha256 !== "string" || !PREVIEW_REGISTRY_SHA256_PATTERN.test(registrySha256)) return null;
  if (typeof order !== "string" && !Number.isInteger(order)) return null;
  // The identity of the record MUST agree with the INDEPENDENT
  // expectation: a record never supplies its own expectation.
  if (machine.runId !== runId) return null;
  if (String(machine.order) !== String(order)) return null;
  if (machine.bvid !== bvid) return null;
  if (machine.registrySha256 !== registrySha256) return null;
  // The OWNED task identity of the record must be CANONICAL.
  if (typeof machine.taskId !== "string" || !PREVIEW_TASK_ID_PATTERN.test(machine.taskId)) return null;
  if (!isCanonicalPreviewSourceIdentity(machine.sourceIdentity, bvid)) return null;
  const diagnostic = machine.chapterDiagnostic;
  if (!diagnostic || typeof diagnostic !== "object" || Array.isArray(diagnostic)) return null;
  if (diagnostic.schemaVersion !== PREVIEW_CHAPTER_SET_SCHEMA) return null;
  if (!Array.isArray(diagnostic.stages) || diagnostic.stages.length === 0) return null;
  const stage = diagnostic.stages[diagnostic.stages.length - 1];
  if (!stage || typeof stage !== "object" || Array.isArray(stage)) return null;
  if (Object.hasOwn(SYNTHESIS_REFUSAL_ADAPTER_CODES, machine.failureCode)
      && (stage.stage !== "provider_attempt"
        || stage.failureCode !== SYNTHESIS_REFUSAL_ADAPTER_CODES[machine.failureCode])) return null;
  const transport = stage.providerTransport;
  if (!transport || typeof transport !== "object" || Array.isArray(transport)) return null;
  if (!isExactKeySet(transport, PREVIEW_PROVIDER_TRANSPORT_KEYS)) return null;
  if (transport.schemaVersion !== PREVIEW_PROVIDER_TRANSPORT_SCHEMA) return null;
  if (typeof transport.attemptCountKnown !== "boolean") return null;
  if (!Array.isArray(transport.attempts)) return null;
  if (transport.attempts.length > PREVIEW_PROVIDER_TRANSPORT_MAX_ATTEMPTS) return null;
  // An UNKNOWN count carries no attempt and it never claims one.
  if (transport.attemptCountKnown === false && transport.attempts.length !== 0) return null;
  const rawCount = stage.providerOutboundHttpAttempts;
  if (rawCount !== null && (typeof rawCount !== "number" || !Number.isInteger(rawCount) || rawCount < 0)) return null;
  // An UNKNOWN count with a POSITIVE raw count is a contradiction: the
  // stage claims attempts that it cannot describe.
  if (transport.attemptCountKnown === false && typeof rawCount === "number" && rawCount > 0) return null;
  const attempts = [];
  for (const attempt of transport.attempts) {
    if (!isPreviewProviderTransportAttempt(attempt)) return null;
    attempts.push({ upstreamHttpStatus: attempt.upstreamHttpStatus, errorFamily: attempt.errorFamily });
  }
  if (transport.attemptCountKnown === true) {
    // The KNOWN count IS the ACTUAL number of attempts of the terminal
    // stage: it agrees with the raw count of the stage and with the
    // machine receipt.  A disagreement is a refusal, never a zero and
    // never a sum of the earlier stages.
    if (attempts.length !== rawCount) return null;
    const attempted = machine.provider?.attempted;
    if (!attempted || typeof attempted !== "object" || Array.isArray(attempted)) return null;
    const requestCount = attempted.requestCount;
    if (!Number.isInteger(requestCount) || requestCount < 0) return null;
    if (attempts.length !== requestCount) return null;
  }
  // The projection is a FRESH copy of the existing transport object: it
  // carries the status and the family only and it never carries a text,
  // an id, a Provider, a model, an endpoint, a path or a stage key.
  return {
    schemaVersion: transport.schemaVersion,
    attemptCountKnown: transport.attemptCountKnown,
    attempts,
  };
}

/** The EXACT key set of ONE bounded object. */
function isExactKeySet(value, expected) {
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length) return false;
  return actual.every((key, index) => key === wanted[index]);
}

/** The CANONICAL source identity of an owned source. */
function isCanonicalPreviewSourceIdentity(value, bvid) {
  if (typeof value !== "string") return false;
  const parts = value.split(":");
  if (parts.length !== 5) return false;
  return parts[0] === "portal" && parts[1] === "bilibili" && parts[2] === bvid
    && typeof parts[3] === "string" && parts[3].length > 0
    && typeof parts[4] === "string" && parts[4].length > 0;
}

/** Only structural discovery facts cross into the private preview receipt. */
export function projectConceptEntry(status, httpStatus, failureCode = null) {
  const code = failureCode ?? status?.availability?.failureCode;
  return {
    httpStatus: Number.isInteger(httpStatus) && httpStatus >= 100 && httpStatus <= 599 ? httpStatus : null,
    state: ["absent", "pending", "published", "failed", "cancelled", "revoked"].includes(status?.state) ? status.state : "unknown",
    canGenerate: typeof status?.availability?.canGenerate === "boolean" ? status.availability.canGenerate : null,
    failureCode: code == null ? null : conceptFailureCodes.has(code) ? code : "unknown",
  };
}

export function assertHumanPreviewIdentity({ order, bvid, displayMode, canaryMode, sealed }) {
  if (String(order) !== "5" || bvid !== "BV1HTbi6LERi" || displayMode !== "v2"
      || canaryMode || sealed !== true) {
    throw new Error("the noncandidate human preview identity or sealed binding is invalid");
  }
}

export function assertHumanPreviewPrerequisites({ disposition, displayCaptured, displayAccountingKnown,
  cleanupFailure, requireComplete = false }) {
  if (!(requireComplete ? disposition === "complete" : ["complete", "limited"].includes(disposition))
      || displayCaptured !== true
      || displayAccountingKnown !== true || cleanupFailure !== null) {
    throw new Error("the preceding display publication or accounting is not closed");
  }
}

export function assertOrder6PreviewAdmission({ disposition, artifactPublishedAndBound, displayCaptured,
  displayAccountingKnown, requestCount, graphState, graphCleanupState }) {
  if (disposition !== "complete" || artifactPublishedAndBound !== true || displayCaptured !== true
      || displayAccountingKnown !== true || !Number.isSafeInteger(requestCount) || requestCount < 1
      || requestCount > 8 || graphState !== "published" || graphCleanupState !== "complete") {
    throw new Error("order-6 preview is not admitted by the completed primary source");
  }
  return true;
}

export async function runOrder6PreviewIfAdmitted({ source, primary, beforeSource, prepare }) {
  assertAdditionalCoreSource(source);
  if (source === null) return null;
  if (typeof beforeSource !== "function" || typeof prepare !== "function") {
    throw new Error("order-6 preview admission callbacks are missing");
  }
  assertOrder6PreviewAdmission(primary);
  await beforeSource();
  return prepare();
}

/** Only a bound, explicit refusal short-circuits; absence never proves qualification. */
export function assertNoKnownPreviewSourceRefusal(diagnostic, { requireQualified = false } = {}) {
  if (requireQualified) {
    const stages = ["pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion"];
    if (diagnostic?.schemaVersion !== "navia-media-source-producer-diagnostic/v6"
        || diagnostic.binding?.taskIdMatched !== true
        || diagnostic.binding?.sourceIdentityMatched !== true
        || diagnostic.binding?.acquisitionMatched !== true
        || stages.some(stage => diagnostic.stages?.[stage]?.outcome !== "reached"
          || diagnostic.stages[stage].refusal !== "none")) {
      const error = new Error("The task-bound source qualification is not established.");
      error.code = "B6_DISPLAY_SOURCE_UNAVAILABLE";
      throw error;
    }
  }
  if (diagnostic?.schemaVersion !== "navia-media-source-producer-diagnostic/v6"
      || diagnostic.binding?.taskIdMatched !== true
      || diagnostic.binding?.sourceIdentityMatched !== true
      || diagnostic.binding?.acquisitionMatched !== true) return;
  const stages = ["pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion"];
  if (stages.some(stage => diagnostic.stages?.[stage]?.outcome === "refused"
      && typeof diagnostic.stages[stage].refusal === "string"
      && diagnostic.stages[stage].refusal !== "none"
      && diagnostic.stages[stage].refusal.length > 0)) {
    const error = new Error("The task-bound source producer already refused qualification.");
    error.code = "B6_DISPLAY_SOURCE_UNAVAILABLE";
    throw error;
  }
}

/** Failures spend the admission too: no reload or lost response grants a retry. */
export function createGraphAdmission({ taskId, persist, canForward = () => true, maximum = 1 }) {
  if (maximum !== 0 && maximum !== 1) throw new Error("invalid preview graph allowance");
  let spent = false;
  let closed = false;
  let key = null;
  const assertOpen = () => {
    if (maximum === 0 || closed || !canForward()) throw new Error("the preview graph admission is closed");
  };
  return {
    assertOpen,
    claim(request) {
      assertOpen();
      if (spent || request?.taskId !== taskId
          || typeof request.idempotencyKey !== "string"
          || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(request.idempotencyKey)) {
        throw new Error("the one-shot human preview graph admission refused");
      }
      spent = true;
      key = request.idempotencyKey;
      persist({ taskId, idempotencyKey: key });
      assertOpen();
    },
    close() { closed = true; },
    matches(operation) {
      return spent && operation?.taskId === taskId && operation.idempotencyKey === key;
    },
    get spent() { return spent; },
    get key() { return key; },
  };
}

export async function waitForHumanEnd({ deadline, signal, endRequested, checkAlive, sleep,
  now = () => performance.now(), checkBeforeEnd = false }) {
  while (now() < deadline) {
    if (signal?.aborted) return "stopped";
    if (endRequested()) return !checkBeforeEnd || await checkAlive() ? "human-ended" : "resource-unavailable";
    if (!await checkAlive()) return "resource-unavailable";
    await sleep(Math.min(1000, Math.max(0, deadline - now())));
  }
  return "expired";
}

/**
 * The private record of the COMBINATION profile.
 *
 * It is NOT a renamed legacy boolean: the readiness of the primary core
 * view, of the primary full flow, of the secondary core view, of the pair
 * and of the complete human window are SEPARATE facts and each one keeps
 * its own proof.  The historical "core"/"full" v2 records are untouched.
 */
export function projectCombinationRecord(state) {
  const graphFailureDiagnostic = state.graphTerminal === "failed" && state.graphFailureCode === "CONCEPT_GRAPH_INVALID"
    ? projectRecordedConceptFailureDiagnostic(state, { taskId: state.taskId, operationId: state.graphOperationId }) : null;
  const conceptEntry = state.primaryConceptEntry ?? state.conceptEntry;
  return {
    schemaVersion: HUMAN_PREVIEW_RECORD_SCHEMA[HUMAN_PREVIEW_COMBINATION_MODE],
    candidate: false, stagePass: false, semanticReviewPerformed: false,
    runId: state.runId, taskId: state.taskId, bvid: state.bvid, previewMode: state.previewMode,
    ...(conceptEntry ? { conceptEntry: projectConceptEntry({
      state: conceptEntry.state, availability: { canGenerate: conceptEntry.canGenerate },
    }, conceptEntry.httpStatus, conceptEntry.failureCode) } : {}),
    graphRequestMaximum: state.graphRequestMaximum, graphPostsAdmitted: state.graphPostsAdmitted,
    graphPostsBlocked: state.graphPostsBlocked, foreignGraphPostsBlocked: state.foreignGraphPostsBlocked,
    graphOperationId: state.graphOperationId, graphTerminal: state.graphTerminal,
    graphFailureCode: state.graphFailureCode ?? null,
    ...(graphFailureDiagnostic ? {
      graphFailureBinding: { taskId: state.taskId, operationId: state.graphOperationId }, graphFailureDiagnostic,
      ...(state.graphFailureDiagnosticSchemaVersion === CONCEPT_FAILURE_SCHEMA_V2
        ? { graphFailureDiagnosticSchemaVersion: CONCEPT_FAILURE_SCHEMA_V2 } : {}),
    } : {}),
    graphCleanupState: state.graphCleanupState ?? "unknown",
    graphCleanupKnown: state.graphCleanupKnown === true,
    layoutDragged: state.layoutDragged === true, layoutReopened: state.layoutReopened === true,
    seekLocated: state.seekLocated === true,
    requestedViews: state.requestedViews, allRequestedViewsReady: state.allRequestedViewsReady === true,
    primaryCoreReady: state.primaryCoreReady === true, primaryFullReady: state.primaryFullReady === true,
    secondaryCoreReady: state.secondaryCoreReady === true, pairReady: state.pairReady === true,
    completeMediaFeedbackReady: state.completeMediaFeedbackReady === true,
    primaryCoreEverReady: state.primaryCoreEverReady === true,
    primaryFullEverReady: state.primaryFullEverReady === true,
    secondaryCoreEverReady: state.secondaryCoreEverReady === true,
    pairEverReady: state.pairEverReady === true,
    completeMediaFeedbackEverReady: state.completeMediaFeedbackEverReady === true,
    additionalViewFailure: state.additionalViewFailure ?? null,
    ...(state.additionalViewFailureStage ? { additionalViewFailureStage: state.additionalViewFailureStage } : {}),
    ...(state.additionalViewFailureTaskId ? { additionalViewFailureTaskId: state.additionalViewFailureTaskId } : {}),
    additionalViewCritical: state.additionalViewCritical === true,
    views: state.views.map(view => ({
      order: view.order, bvid: view.bvid, taskId: view.taskId,
      taskRevision: view.taskRevision ?? null, sourceIdentity: view.sourceIdentity ?? null,
      coreReady: view.coreReady === true, seekLocated: view.seekLocated === true,
      switchVerified: view.switchVerified === true, publication: view.publication ?? null,
    })),
    switchVerification: state.switchVerification ?? null,
    phase: state.phase, endReason: state.endReason ?? null, expiresAtUtc: state.expiresAtUtc,
    ...(["reviewed_delegation_292", "reviewed_delegation_route_a", "reviewed_delegation_route_a_followup", "reviewed_delegation_standing_window",
      "reviewed_delegation_route_a_short_root"].includes(state.graphConfirmation?.source) ? {
      graphConfirmation: { source: state.graphConfirmation.source, actor: "Codex", humanProductClick: false },
    } : {}),
    ...(state.graphOutboundRequests === undefined ? {} : {
      graphOutboundRequests: state.graphOutboundRequests,
      liveObservedAtUtc: state.liveObservedAtUtc ?? null,
      workspaceLinks: state.views.map(view => view.workspaceUrl),
    }),
  };
}

/** The RENDERED position of one live concept node. */
async function readConceptNodePosition(node, timeout) {
  try {
    const value = await node.evaluate(element => {
      const match = /translate\(\s*(-?\d+(?:\.\d+)?)px\s*,\s*(-?\d+(?:\.\d+)?)px\s*\)/.exec(element?.style?.transform ?? "");
      return match ? { x: Number(match[1]), y: Number(match[2]) } : null;
    }, undefined, { timeout });
    return value && Number.isFinite(value.x) && Number.isFinite(value.y) ? value : null;
  } catch { return null; }
}

const CONCEPT_NODE_SELECTOR = ".media-flow-canvas .react-flow__node";
const layoutFailure = (code, message) => Object.assign(new Error(message), { code });
const layoutPosition = p => exactKeys(p, ["x", "y"]) && [p.x, p.y].every(n => Number.isFinite(n) && Math.abs(n) <= 20_000);
const samePosition = (a, b) => a.x === b.x && a.y === b.y;
// Runtime's nearest thousandth, with ties away from zero.
const savedCoordinate = n => Math.sign(n) * Math.floor(Math.abs(n) * 1000 + 0.5) / 1000 || 0;
const savedPositionOf = p => ({ x: savedCoordinate(p.x), y: savedCoordinate(p.y) });
const layoutNodes = nodes => Boolean(nodes && typeof nodes === "object" && !Array.isArray(nodes)
  && Object.keys(nodes).length <= 48
  && Object.entries(nodes).every(([id, position]) => /^concept_[a-f0-9]{16}$/.test(id) && layoutPosition(position)));
const layoutViewport = viewport => exactKeys(viewport, ["x", "y", "zoom"])
  && layoutPosition({ x: viewport.x, y: viewport.y }) && Number.isFinite(viewport.zoom)
  && viewport.zoom >= 0.1 && viewport.zoom <= 4;
const layoutBound = (layout, taskId, graphGenerationId) =>
  exactKeys(layout, ["schemaVersion", "taskId", "graphGenerationId", "layoutPayloadSha256", "nodes", "viewport", "updatedAt"])
    && layout.schemaVersion === "navia-concept-layout/v1" && layout.taskId === taskId
    && layout.graphGenerationId === graphGenerationId && /^[a-f0-9]{64}$/.test(layout.layoutPayloadSha256 ?? "")
    && layoutNodes(layout.nodes) && layoutViewport(layout.viewport)
    && typeof layout.updatedAt === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(layout.updatedAt)
    && Number.isFinite(Date.parse(layout.updatedAt));

async function boundedLayoutAction(action, signal, deadline, remaining, fail) {
  if (signal.aborted || performance.now() >= deadline) throw fail();
  let stop;
  let revoked = false;
  const timeout = remaining();
  const cutoff = Math.min(deadline, performance.now() + timeout);
  const canContinue = () => !revoked && !signal.aborted && performance.now() < cutoff;
  const refused = new Promise((_, reject) => {
    stop = () => { revoked = true; reject(fail()); };
  });
  const timer = setTimeout(stop, timeout);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const result = await Promise.race([action(timeout, canContinue), refused]);
    if (!canContinue()) throw fail();
    return result;
  } catch { throw fail(); }
  finally {
    revoked = true;
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

async function proveDraggedConceptLayout({ workspace, api, base, layoutRoute, taskId, graphGenerationId,
  state, remaining, deadline, signal }) {
  const saveError = message => layoutFailure(HUMAN_PREVIEW_FAILURE.LAYOUT_SAVE_UNPROVED, message);
  const readError = message => layoutFailure(HUMAN_PREVIEW_FAILURE.LAYOUT_READBACK_UNPROVED, message);
  const renderError = message => layoutFailure(HUMAN_PREVIEW_FAILURE.LAYOUT_RENDER_UNPROVED, message);
  const render = action => boundedLayoutAction(action, signal, deadline, remaining,
    () => renderError("the concept layout view action was not proved"));
  const layoutData = async () => {
    let data;
    try { data = (await boundedLayoutAction(() => api(layoutRoute), signal, deadline, remaining,
      () => readError("the concept layout readback failed")))?.data; }
    catch { throw readError("the concept layout readback failed"); }
    if (!exactKeys(data, ["layout"]) || (data.layout !== null && !layoutBound(data.layout, taskId, graphGenerationId))) {
      throw readError("the concept layout readback is not bound");
    }
    return data.layout;
  };
  const first = workspace.locator(CONCEPT_NODE_SELECTOR).first();
  await render(timeout => workspace.locator('button[data-testid="media-concept-save-layout"]:enabled').waitFor({ timeout }));
  await render(timeout => first.waitFor({ state: "visible", timeout }));
  const nodeId = await render(timeout => first.getAttribute("data-id", { timeout }));
  if (!/^concept_[a-f0-9]{16}$/.test(nodeId ?? "")) throw renderError("the concept layout node identity is not available");
  const selector = `${CONCEPT_NODE_SELECTOR}[data-id="${nodeId}"]`;
  const node = workspace.locator(selector);
  const before = await render(timeout => readConceptNodePosition(node, timeout));
  const box = await render(timeout => node.boundingBox({ timeout }));
  if (!before || !box) throw renderError("the concept layout node has no position");
  const baseline = await layoutData();
  const baselinePosition = baseline?.nodes[nodeId] ?? before;
  if (!layoutPosition(baselinePosition)) throw readError("the concept layout node baseline is invalid");

  const expected = base + layoutRoute;
  let requests = 0;
  let request, response;
  let received;
  const observed = new Promise(resolve => { received = resolve; });
  const requestListener = item => {
    try {
      if (item.url() !== expected || item.method() !== "PATCH" || item.frame() !== workspace.mainFrame()) return;
      if (++requests === 1) request = item;
      else received();
    } catch { /* A request without an observable main frame cannot be attributed. */ }
  };
  const responseListener = item => {
    if (request && item.request() === request) { response = item; received(); }
  };
  workspace.on("request", requestListener);
  workspace.on("response", responseListener);
  let stopBody;
  const stopAt = Math.min(deadline, performance.now() + remaining());
  const stopped = new Promise(resolve => { stopBody = resolve; });
  const abort = () => { received(); stopBody(null); };
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, Math.max(1, Math.floor(stopAt - performance.now())));
  try {
    if (signal.aborted || performance.now() >= deadline) throw saveError("the concept layout save proof expired");
    await render(() => workspace.mouse.move(box.x + box.width / 2, box.y + box.height / 2));
    await render(() => workspace.mouse.down());
    await render(async (_timeout, canContinue) => {
      await workspace.mouse.move(box.x + box.width / 2 + 48, box.y + box.height / 2 + 32, { steps: 8 });
      if (canContinue()) await workspace.mouse.up();
    });
    const dragged = await render(timeout => readConceptNodePosition(node, timeout));
    if (!dragged || samePosition(dragged, before)) throw renderError("the concept layout drag did not move a node");
    state.layoutDragged = true;
    await observed;
    if (signal.aborted || performance.now() >= stopAt || requests !== 1 || !response?.ok()) {
      throw saveError("the concept layout automatic save was not proved");
    }
    let submitted, answer;
    try {
      submitted = request.postDataJSON();
      answer = await Promise.race([response.json(), stopped]);
    } catch { throw saveError("the concept layout save evidence could not be read"); }
    const submittedPosition = submitted?.nodes?.[nodeId];
    if (!exactKeys(submitted, ["schemaVersion", "taskId", "graphGenerationId", "expectedLayoutPayloadSha256", "nodes", "viewport"])
        || submitted.schemaVersion !== "navia-concept-layout-request/v1" || submitted.taskId !== taskId
        || submitted.graphGenerationId !== graphGenerationId
        || submitted.expectedLayoutPayloadSha256 !== (baseline?.layoutPayloadSha256 ?? null)
        || !layoutNodes(submitted.nodes) || !layoutViewport(submitted.viewport)
        || !layoutPosition(submittedPosition)) throw saveError("the concept layout save request is not bound");
    const saved = answer?.data?.layout;
    const savedPosition = saved?.nodes?.[nodeId];
    if (answer?.ok !== true || !layoutBound(saved, taskId, graphGenerationId) || !layoutPosition(savedPosition)
        || samePosition(savedPosition, savedPositionOf(baselinePosition))
        || !samePosition(savedPosition, savedPositionOf(submittedPosition))) {
      throw saveError("the concept layout save did not persist the moved node");
    }
    clearTimeout(timer);
    if (signal.aborted || performance.now() >= stopAt) throw saveError("the concept layout save proof expired");
    const persisted = await layoutData();
    if (!persisted || canonicalValue(saved) !== canonicalValue(persisted)) {
      throw readError("the concept layout save and readback differ");
    }
    try { await render(timeout => workspace.reload({ timeout })); }
    catch { throw renderError("the concept layout view did not reload"); }
    const reopened = await layoutData();
    if (!reopened || canonicalValue(persisted) !== canonicalValue(reopened)) {
      throw readError("the concept layout did not reopen unchanged");
    }
    try {
      await render(timeout => workspace.waitForFunction(({ selector, x, y }) => {
        const rendered = document.querySelectorAll(selector);
        if (rendered.length !== 1 || rendered[0].getClientRects().length === 0
            || getComputedStyle(rendered[0]).visibility !== "visible") return false;
        const expected = document.createElement("div").style;
        expected.transform = `translate(${x}px,${y}px)`;
        return rendered[0].style.transform === expected.transform;
      }, { selector, ...savedPosition }, { timeout }));
    } catch { throw renderError("the concept layout did not reopen at the persisted position"); }
    if (requests !== 1 || signal.aborted || performance.now() >= deadline) {
      throw saveError("the concept layout save proof expired or changed");
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
    workspace.off("request", requestListener);
    workspace.off("response", responseListener);
  }
}

function writeState(root, state) {
  const record = state.previewMode === HUMAN_PREVIEW_COMBINATION_MODE ? projectCombinationRecord(state) : state;
  const temporary = path.join(root, `.human-preview-${randomUUID()}.json`);
  try {
    fs.writeFileSync(temporary, JSON.stringify(record, null, 2) + "\n", { mode: 0o600, flag: "wx" });
    fs.renameSync(temporary, path.join(root, "human-preview.json"));
  } finally {
    if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
  }
}

export function assertAdditionalCoreSource(source) {
  if (source === null) return;
  if (!source || Object.keys(source).sort().join(",") !== "bvid,order"
      || source.order !== "6" || source.bvid !== "BV1qM9fB8Eb2") {
    throw new Error("invalid additional core preview source");
  }
}

export function refreshCoreViewAvailability(bindings, extensionId) {
  let changed = false;
  for (const { facts, player, workspace } of bindings) {
    let ready = false;
    try {
      const video = new URL(player.url()), view = new URL(workspace.url());
      const route = view.hash.slice(1).split("?")[0], expected = `/media/tasks/${facts.taskId}`;
      ready = !player.isClosed() && !workspace.isClosed() && video.hostname === "www.bilibili.com"
        && video.pathname.replace(/\/$/, "") === `/video/${facts.bvid}`
        && view.protocol === "chrome-extension:" && view.host === extensionId
        && (route === expected || route.startsWith(expected + "/"));
    } catch { /* Unavailable pages cannot retain a ready claim. */ }
    changed ||= facts.coreReady !== ready;
    facts.coreReady = ready;
  }
  return { changed, readyViews: bindings.filter(row => row.facts.coreReady).length };
}

/**
 * Verify the A-B-A switching of the bound core views.
 *
 * The verification uses ONLY the existing bound page handles and the
 * existing authenticated Runtime route: it never opens a page, never
 * sends a synthesis and it never leaves a task.  It proves that EACH
 * view shows ITS OWN task, ITS OWN committed workspace and ITS OWN
 * source after the RESULT tab was focused.
 *
 * The focus is the OWNED focus of the result tab only: it is recorded
 * once through the existing focus callback, so the focus ledger never
 * counts a focus that it did not observe.
 *
 * The recorded facts are structural: the canonical order, the bvid, the
 * task identity and booleans only.  A text, a path, a header, a body
 * and a Provider fact never enter the record.
 *
 * A view that is not bound, a shell that names another task, a
 * workspace that is not current, task bound and committed, a seek that
 * is not located and a player that shows another source are refusals.
 */
export async function verifyCoreViewSwitching({ viewBindings, api, signal, deadline,
  remaining = () => 1000, now = () => performance.now(), onFocus = () => {},
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)), capture = null }) {
  if (!Array.isArray(viewBindings) || viewBindings.length < 2) return null;
  const facts = [];
  const check = () => {
    if (signal?.aborted) throw new Error("the core switching stopped before the focus moved");
    if (deadline !== undefined && deadline !== null && now() >= deadline) {
      throw new Error("the core switching exceeded its deadline");
    }
  };
  for (const index of [0, 1, 0]) {
    const binding = viewBindings[index];
    if (!binding || !binding.facts || !binding.workspace || !binding.player) return null;
    const { facts: view, player, workspace } = binding;
    check();
    await workspace.bringToFront();
    // The OWNED focus of the RESULT tab is recorded exactly once.
    onFocus();
    check();
    const shell = await workspace.locator("[data-testid=\"media-product-shell\"]").getAttribute("data-task-id");
    if (shell !== view.taskId) throw new Error("the core view shows another task");
    const current = (await api("/v2/media/tasks/" + encodeURIComponent(view.taskId) + "/workspace"))?.data?.workspace;
    check();
    if (current?.semanticState !== "current" || current?.binding?.taskId !== view.taskId
        || current?.display?.state !== "committed") {
      throw new Error("the core view workspace is not current");
    }
    // The REGISTERED revision and source identity are bound to the LIVE
    // workspace of THIS view: a view that drifted is never a switched view.
    if (view.taskRevision !== undefined && current?.binding?.taskRevision !== view.taskRevision) {
      throw new Error("the core view revision changed");
    }
    if (view.sourceIdentity !== undefined && current?.binding?.sourceIdentity !== view.sourceIdentity) {
      throw new Error("the core view source identity changed");
    }
    // The EVIDENCE seek of THIS view.  The receipt is scoped to the
    // CLICKED control and it must be a NEW receipt of the SAME request:
    // a stale located receipt of an earlier seek never passes.
    const seekButton = workspace.locator(".media-seek-control button[data-seek-ms]:not([data-seek-ms=\"0\"])").first();
    const seek = async () => {
      await clickAndRequireLocatedSeek({ workspace, button: seekButton, deadline, remaining, now, sleep, check });
      const playerUrl = new URL(player.url());
      if (playerUrl.hostname !== "www.bilibili.com"
          || playerUrl.pathname.replace(/\/$/, "") !== "/video/" + view.bvid) {
        throw new Error("the core view player shows another source");
      }
    };
    if (capture && index === 1) {
      await capture.during("c2-order6", workspace, view.taskId, view.taskRevision, seek);
    } else await seek();
    facts.push({
      order: view.order, bvid: view.bvid, taskId: view.taskId,
      shellTaskIdMatched: true, workspaceCurrent: true, workspaceCommitted: true,
      seekLocated: true, playerSourceMatched: true,
      ...(view.taskRevision === undefined ? {} : { taskRevision: view.taskRevision }),
      ...(view.sourceIdentity === undefined ? {} : { sourceIdentity: view.sourceIdentity }),
    });
  }
  return facts;
}

async function captureWorkspaceRecovery({ context, extensionId, workspaceUrl, capture, taskId, revision, signal, remaining }) {
  let view;
  const check = () => {
    if (signal.aborted) throw new Error("workspace evidence stopped");
  };
  try {
    check();
    view = await context.newPage();
    check();
    await view.setViewportSize({ width: 640, height: 720 });
    check();
    await view.goto(workspaceUrl + "/outline", { timeout: Math.min(2000, remaining()) });
    await view.getByTestId("media-semantic-outline").waitFor({ timeout: Math.min(1500, remaining()) });
    const shell = await boundWorkspaceShell({ page: view, context, extensionId, taskId, revision, timeout: 400 });
    if (!shell) return;
    const surface = shell.locator(CAPTURE_SURFACE);
    let focused = false;
    for (let i = 0; i < 16 && remaining() > 0; i++) {
      check();
      await view.keyboard.press("Tab");
      if (await visiblyFocusedWithin(surface, Math.min(400, remaining()))) {
        focused = true;
        break;
      }
    }
    if (!focused) return;
    await capture.still("c4-narrow", view, taskId, revision);
    check();
    await view.setViewportSize({ width: 1120, height: 720 });
    check();
    await view.reload({ timeout: Math.min(2000, remaining()) });
    await view.getByTestId("media-semantic-outline").waitFor({ timeout: Math.min(1500, remaining()) });
    check();
    await capture.still("c4-restored", view, taskId, revision);
  } catch { /* No complete pair of captures means recovery is not evidenced. */ }
  finally { await view?.close().catch(() => {}); }
}

async function captureEvidenceReadback({ context, extensionId, capture, viewBinding, signal, remaining }) {
  let view;
  try {
    if (signal.aborted) return;
    const { order, taskId, taskRevision } = viewBinding.facts;
    const outline = `chrome-extension://${extensionId}/workspace.html#/media/tasks/${encodeURIComponent(taskId)}/outline`;
    view = await context.newPage();
    if (signal.aborted) return;
    const timeout = () => Math.min(1800, remaining());
    await view.goto(outline, { timeout: timeout() });
    await view.getByTestId("media-semantic-outline").waitFor({ timeout: timeout() });
    if (!await boundWorkspaceShell({ page: view, context, extensionId, taskId, revision: taskRevision, timeout: 400 })) return;
    const link = view.locator('a[data-evidence-return-id]:visible').first();
    const href = await link.getAttribute("href", { timeout: timeout() });
    const prefix = `#/media/tasks/${encodeURIComponent(taskId)}/evidence/`;
    if (!href?.startsWith(prefix) || !href.slice(prefix.length) || signal.aborted) return;
    await link.click({ timeout: timeout() });
    await view.getByTestId("media-evidence-view").waitFor({ timeout: timeout() });
    if (new URL(view.url()).hash !== href || signal.aborted) return;
    await capture.still(`c1-evidence${order}`, view, taskId, taskRevision, href);
  } catch { /* Readback is not verified when the bound evidence cannot be opened. */ }
  finally { await view?.close().catch(() => {}); }
}

/** A second normal product UI flow, reusing the caller's browser/Runtime owners. */
export async function prepareAdditionalCoreTab({ context, extensionId, source, primaryTaskId, api,
  runtimePort, deadline, signal, beforeSource, qualifySource, taskCreated, synthesisAdmitted, verifyPublication,
  registerView = () => {}, onFocus = () => {}, onStage = () => {}, bindTaskRevision = false,
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)), now = () => performance.now() }) {
  assertAdditionalCoreSource(source);
  if (source === null || [beforeSource, qualifySource, taskCreated, synthesisAdmitted, verifyPublication].some(x => typeof x !== "function")) {
    throw new Error("additional core preview bindings missing");
  }
  const fail = kind => { const e = new Error("additional core preview refused"); e.previewClass = kind; throw e; };
  const check = () => { if (signal.aborted || now() >= deadline) fail("cancelled"); };
  const timeout = () => { check(); return Math.max(1, Math.min(30_000, deadline - now())); };
  const base = `http://127.0.0.1:${runtimePort}`;
  const candidates = new Set();
  const resolved = async response => {
    try {
      if (response.url() !== base + "/v1/media/acquisitions/resolve" || response.request().method() !== "POST"
          || response.status() !== 201) return;
      const data = (await response.json())?.data;
      if (data?.disposition !== "created") return;
      const id = data.authoritativeTaskId;
      if (typeof id === "string" && /^media_task_[0-9a-f]{32}$/.test(id) && id !== primaryTaskId && candidates.size < 4) candidates.add(id);
    } catch { /* No usable authority has been observed. */ }
  };
  onStage("source_entry");
  check();
  await beforeSource(source);
  check();
  const player = await context.newPage();
  context.on("response", resolved);
  let taskId = null;
  let guard = null;
  let synthesisListener = null;
  let sent = false;
  let externalClosed = false;
  try {
    await player.goto(`https://www.bilibili.com/video/${source.bvid}`, { waitUntil: "domcontentloaded", timeout: timeout() });
    await player.bringToFront();
    onFocus();
    const launcher = player.locator('[data-testid="navia-floating-launcher"]');
    await launcher.waitFor({ state: "visible", timeout: timeout() });
    check();
    await launcher.click({ timeout: timeout() });
    check();
    const activation = await activateStageAControl(player);
    if (!["implicit", "clicked"].includes(activation.controlState)) fail("source_unavailable");
    const authorityEnd = Math.min(deadline, now() + STAGE_A_BUDGETS.authorityDeadlineMs);
    let identity = null;
    while (!taskId && now() < authorityEnd) {
      check();
      for (const id of candidates) {
        const owner = (await api(`/v1/media/acquisitions/${id}`))?.data?.task;
        const parts = typeof owner?.sourceIdentity === "string" ? owner.sourceIdentity.split(":") : [];
        if (owner?.taskId !== id || parts.length !== 5 || parts[0] !== "portal" || parts[1] !== "bilibili"
            || parts[2] !== source.bvid || !parts[3] || !parts[4]) fail("identity_changed");
        taskId = id; identity = owner.sourceIdentity;
        break;
      }
      if (!taskId) await sleep(500);
    }
    if (!taskId) fail("source_unavailable");
    onStage("task_creation");
    check();
    const created = (await api("/v1/media/outline-tasks", "POST", false, Infinity, { sourceIdentity: identity }))?.data?.task;
    if (created?.taskId !== taskId || created?.sourceIdentity !== identity) fail("identity_changed");
    taskCreated({ taskId, sourceIdentity: identity, bvid: source.bvid });
    onStage("media_ready");
    const mediaEnd = Math.min(deadline, now() + STAGE_A_BUDGETS.mediaTaskDeadlineMs);
    let task = null;
    while (now() < mediaEnd) {
      check();
      task = (await api(`/v1/media/outline-tasks/${taskId}`))?.data?.task;
      if (task?.taskId !== taskId || task?.sourceIdentity !== identity) fail("identity_changed");
      if (["ready", "degraded"].includes(task.state)) break;
      if (["failed", "cancelled", "blocked"].includes(task.state)) fail("source_unavailable");
      await sleep(1000);
    }
    if (!["ready", "degraded"].includes(task?.state) || !Number.isSafeInteger(task.revision) || task.revision < 1) fail("source_unavailable");
    check();
    onStage("source_qualification");
    await qualifySource({ taskId, sourceIdentity: identity });
    externalClosed = true;
    check();
    onStage("synthesis");
    const workspace = await context.newPage();
    const workspaceUrl = `chrome-extension://${extensionId}/workspace.html#/media/tasks/${taskId}/outline`;
    await workspace.goto(workspaceUrl, { timeout: timeout() });
    await workspace.bringToFront();
    onFocus();
    const route = `/v1/media/tasks/${taskId}/comprehension/synthesize`;
    let refused = false;
    guard = async interception => {
      try {
        check();
        const request = interception.request(), url = new URL(request.url()), body = request.postDataJSON();
        if (sent || request.method() !== "POST" || url.origin !== base || url.pathname !== route
            || body?.expectedRevision !== task.revision || body.consent !== true || body.style !== "structured") fail("synthesis_refused");
        sent = true;
        externalClosed = false;
        synthesisAdmitted({ taskId });
        check();
        await interception.continue();
      } catch { refused = true; await interception.abort("blockedbyclient").catch(() => {}); }
    };
    // The spent guard remains installed until the browser owner closes.
    await context.route(url => url.origin === base && url.pathname === route, guard);
    await workspace.getByRole("button", { name: "生成高质量图文大纲", exact: true }).click({ timeout: timeout() });
    let answer = null;
    synthesisListener = response => {
      if (response.url() === base + route && response.request().method() === "POST") answer = response;
    };
    context.on("response", synthesisListener);
    await workspace.getByRole("button", { name: "允许并生成", exact: true }).click({ timeout: timeout() });
    while (!answer && !refused && now() < deadline) { check(); await sleep(500); }
    if (refused || !sent || !answer || !answer.ok()) fail("synthesis_refused");
    const projection = (await answer.json())?.data?.projection;
    if (projection?.task?.taskId !== taskId) fail("identity_changed");
    onStage("publication");
    await workspace.locator('[data-testid="media-quality-control"][data-quality-mode="grounded_model"]').waitFor({ timeout: timeout() });
    await workspace.getByTestId("media-semantic-outline").waitFor({ timeout: timeout() });
    await workspace.waitForFunction(() => [...document.querySelectorAll(".media-display-frame img")]
      .some(image => image.complete && image.naturalWidth > 0), null, { timeout: timeout() });
    const current = (await api(`/v2/media/tasks/${taskId}/workspace`))?.data?.workspace;
    if (current?.semanticState !== "current" || current?.binding?.taskId !== taskId
        || current?.display?.state !== "committed") fail("display_unavailable");
    // The REGISTERED revision and source identity of THIS view come from
    // the workspace binding of THIS task, never from a copied field.
    let binding = null;
    if (bindTaskRevision) {
      const revision = current?.binding?.taskRevision;
      const sourceIdentity = current?.binding?.sourceIdentity;
      if (!Number.isSafeInteger(revision) || revision < 1) fail("display_unavailable");
      if (typeof sourceIdentity !== "string" || !sourceIdentity) fail("identity_changed");
      if (sourceIdentity !== identity) fail("identity_changed");
      binding = { taskRevision: revision, sourceIdentity };
    }
    const publication = await verifyPublication({ taskId, sourceIdentity: identity, workspace: current });
    if (publication?.artifactBound !== true || publication.displayCleanupKnown !== true
        || publication.displayAccountingKnown !== true) fail("display_unavailable");
    // The publication of THIS view carries ITS OWN revision: a publication
    // of another revision never becomes the publication of this view.
    if (binding && publication.taskRevision !== binding.taskRevision) fail("display_unavailable");
    externalClosed = true;
    onStage("seek");
    const seekButton = workspace.locator('[data-seek-ms]:not([data-seek-ms="0"])').first();
    await clickAndRequireLocatedSeek({ workspace, button: seekButton, deadline, remaining: timeout, now, sleep, check });
    if (new URL(player.url()).pathname.replace(/\/$/, "") !== `/video/${source.bvid}`
        || new URL(player.url()).hostname !== "www.bilibili.com") fail("identity_changed");
    check();
    const facts = { order: source.order, bvid: source.bvid, taskId, workspaceUrl, coreReady: true, seekLocated: true,
      publication, captureScope: "bound_product_bytes_and_UI_not_B6_capture" };
    if (binding) { facts.taskRevision = binding.taskRevision; facts.sourceIdentity = binding.sourceIdentity; }
    await workspace.evaluate(title => { document.title = title; }, `Navia - ${source.bvid}`);
    registerView(facts, player, workspace);
    return facts;
  } catch (error) {
    error.previewCritical = !externalClosed;
    throw error;
  } finally {
    context.off("response", resolved);
    if (synthesisListener) context.off("response", synthesisListener);
  }
}

/** Uses only normal UI consent and existing authenticated Runtime routes. */
export async function runHumanPreview({ context, sourcePage, extensionId, taskId, runId,
  privateRoot, runtimePort, signal: ownerSignal, sessionStartedAt, reconcileProviderAttempts,
  expectedSourceIdentity, expectedTaskRevision,
  confirmationTimeoutMs = null,
  requestSessionHeaders, readFailureDiagnostic = () => null, onFocus = () => {}, report = () => {},
  previewMode = "full", additionalSource = null, beforeAdditionalSource, qualifyAdditionalSource,
  additionalTaskCreated, additionalSynthesisAdmitted, verifyAdditionalPublication,
  runBindingReceipt, registrySha256, derivativeSha256, primaryDisposition,
  primaryArtifactPublishedAndBound, readPrimaryRequestCount = () => null, proveGraphAccounting = null,
  expectedDisplayGenerationId = null, delegatedGraphAuthority = null, strictGraphRelease = null }) {
  if (!HUMAN_PREVIEW_MODES.includes(previewMode)) throw new Error("invalid human preview mode");
  const combination = previewMode === HUMAN_PREVIEW_COMBINATION_MODE;
  if (Boolean(delegatedGraphAuthority?.strictRecipient) !== Boolean(strictGraphRelease)
      || (strictGraphRelease && (!combination || !/^[a-f0-9]{64}$/.test(strictGraphRelease.token ?? "")
        || typeof strictGraphRelease.runtimeOwned !== "function"))) {
    throw new Error("invalid strict graph release");
  }
  // The FULL flow owns the one-shot graph slot; the DUAL view owns the
  // second, independent source.  Neither capability leaks into the other.
  const graphCapable = previewMode === "full" || combination;
  const dualView = previewMode === "core" || combination;
  assertAdditionalCoreSource(additionalSource);
  if (additionalSource && !dualView) throw new Error("additional source requires a dual view scope");
  const deadline = sessionStartedAt + HUMAN_PREVIEW_MAX_MS;
  const expiry = new AbortController();
  const signal = AbortSignal.any([ownerSignal, expiry.signal]);
  const capture = combination ? createWorkspaceEvidence({
    context, extensionId, privateRoot, runId, signal, deadline,
  }) : null;
  const base = `http://127.0.0.1:${runtimePort}`;
  const route = `/v2/media/tasks/${encodeURIComponent(taskId)}/concept-representations`;
  const workspaceUrl = `chrome-extension://${extensionId}/workspace.html#/media/tasks/${encodeURIComponent(taskId)}`;
  const state = {
    schemaVersion: HUMAN_PREVIEW_RECORD_SCHEMA[previewMode], candidate: false, stagePass: false,
    semanticReviewPerformed: false, runId, taskId, bvid: "BV1HTbi6LERi",
    previewMode, graphRequestMaximum: previewMode === "core" ? 0 : 1, graphPostsBlocked: 0,
    coreReady: false, coreEverReady: false, fullReady: false,
    views: [], requestedViews: additionalSource ? 2 : 1, allRequestedViewsReady: false,
    phase: "preparing", workspaceUrl, graphPostsAdmitted: 0, graphOperationId: null,
    graphTerminal: null, graphFailureCode: null, graphCleanupState: "unknown",
    graphCleanupKnown: false, seekLocated: false,
    layoutReopened: false, ready: false, everReady: false, endReason: null,
    expiresAtUtc: new Date(Date.now() + Math.max(0, deadline - performance.now())).toISOString(),
  };
  if (combination) {
    // The COMBINATION owns its own facts.  The historical v2 record of the
    // other profiles never carries them.
    state.foreignGraphPostsBlocked = 0;
    state.layoutDragged = false;
    state.primaryCoreReady = false; state.primaryFullReady = false;
    state.secondaryCoreReady = false; state.pairReady = false;
    state.completeMediaFeedbackReady = false;
    state.primaryCoreEverReady = false; state.primaryFullEverReady = false;
    state.secondaryCoreEverReady = false; state.pairEverReady = false;
    state.completeMediaFeedbackEverReady = false;
  }
  // The SEPARATED readiness of the combination.  The CURRENT facts follow
  // the live views; the HISTORICAL facts are latched and a cleanup failure
  // is stronger than an earlier success.
  const updateCombinationReadiness = () => {
    const primary = viewBindings[0]?.facts ?? null;
    const secondary = viewBindings[1]?.facts ?? null;
    const switchProven = state.views.length >= 2 && state.views.every(view => view.switchVerified === true);
    state.primaryCoreReady = primary?.coreReady === true && primary?.seekLocated === true;
    state.secondaryCoreReady = secondary?.coreReady === true && secondary?.seekLocated === true
      && Boolean(secondary?.publication);
    state.pairReady = state.allRequestedViewsReady === true && switchProven
      && state.primaryCoreReady && state.secondaryCoreReady;
    state.primaryFullReady = state.primaryCoreReady && state.layoutDragged === true
      && state.layoutReopened === true && state.graphTerminal === "published";
    state.completeMediaFeedbackReady = state.primaryFullReady && state.pairReady;
    state.primaryCoreEverReady ||= state.primaryCoreReady;
    state.primaryFullEverReady ||= state.primaryFullReady;
    state.secondaryCoreEverReady ||= state.secondaryCoreReady;
    state.pairEverReady ||= state.pairReady;
    state.completeMediaFeedbackEverReady ||= state.completeMediaFeedbackReady;
  };
  const admission = createGraphAdmission({ taskId, maximum: state.graphRequestMaximum,
    canForward: () => !signal.aborted && performance.now() < deadline,
    persist: (binding) => {
    fs.writeFileSync(path.join(privateRoot, "human-preview-graph-spent.json"),
      JSON.stringify(binding) + "\n", { mode: 0o600, flag: "wx" });
  } });
  let fatal = null;
  let headers = null;
  let headersAt = -Infinity;
  let operation = null;
  let provenGraph = null;
  let productConfirmationBinding = null;
  let trustedProductConfirmationObserved = false;
  let delegatedConfirmationArmed = false;
  let delegatedRecipient = null;
  let primaryBoundary = null;
  let primaryFailure = null;
  const canDelegate = () => delegatedGraphConfirmationAllowed({ authority: delegatedGraphAuthority, runId,
    binding: productConfirmationBinding, combination, signal, recipient: delegatedRecipient });
  const remaining = () => Math.max(1, Math.min(30_000, Math.floor(deadline - performance.now())));
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const api = async (pathname, method = "GET", cleanup = false, cleanupDeadline = Infinity, body = undefined) => {
    if (!headers || performance.now() - headersAt > 600_000) {
      headers = await requestSessionHeaders();
      headersAt = performance.now();
    }
    const response = await fetch(base + pathname, {
      method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: cleanup ? AbortSignal.timeout(Math.max(1,
        Math.min(20_000, Math.floor(cleanupDeadline - performance.now()))))
        : AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    });
    const readsConceptStatus = pathname === route && method === "GET";
    const recordConceptStatus = (status, failureCode) => {
      state.conceptEntry = projectConceptEntry(status, response.status, failureCode);
      // Later graph observations must not overwrite the initial entry receipt.
      if (primaryBoundary === HUMAN_PREVIEW_FAILURE.CONCEPT_ENTRY_REFUSED) {
        state.primaryConceptEntry = state.conceptEntry;
      }
    };
    if (readsConceptStatus) recordConceptStatus(null);
    if (response.status === 429) throw new Error("human preview stopped on rate limiting");
    const value = await response.json();
    if (readsConceptStatus) {
      recordConceptStatus(value?.data?.status, value?.error?.code);
      writeState(privateRoot, state);
    }
    if (!response.ok) throw new Error("the bound preview Runtime route refused");
    return value;
  };
  const observeOperation = async (current, before) => {
    if (performance.now() >= before) throw new Error("preview graph observation exceeded its deadline");
    if (!current) return null;
    const projected = projectConceptOperation(current);
    if (!admission.matches(current) || typeof current.operationId !== "string"
        || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(current.operationId)
        || (state.graphOperationId !== null && state.graphOperationId !== current.operationId)
        || (state.graphTerminal !== null && (state.graphTerminal !== projected.graphTerminal
          || state.graphFailureCode !== projected.graphFailureCode))) {
      throw new Error("the preview concept operation identity or terminal changed");
    }
    operation = current;
    state.graphOperationId = current.operationId;
    Object.assign(state, projected);
    try {
      if (combination) writePreviewGraphRefusalAuthority(privateRoot, { runId, operation: current, admission });
      if (current.state === "failed" && current.failureCode === "CONCEPT_GRAPH_INVALID"
          && state.graphFailureBinding?.operationId !== current.operationId) {
        const diagnostic = await readFailureDiagnostic(current.operationId);
        const facts = projectConceptFailureDiagnostic(diagnostic, { taskId, operationId: current.operationId });
        if (facts && performance.now() < before) {
          state.graphFailureDiagnostic = facts;
          state.graphFailureBinding = { taskId, operationId: current.operationId };
          if (diagnostic.schemaVersion === CONCEPT_FAILURE_SCHEMA_V2) {
            state.graphFailureDiagnosticSchemaVersion = CONCEPT_FAILURE_SCHEMA_V2;
          }
        }
      }
      writeState(privateRoot, state);
    } catch { state.graphDiagnosticUnavailable = true; }
    if (performance.now() >= before) throw new Error("preview graph observation exceeded its deadline");
    return current;
  };
  const discover = async (cleanup = false, before = cleanup ? performance.now() + 20_000 : deadline) => {
    const value = await api(route, "GET", cleanup, before);
    return observeOperation(value?.data?.status?.operation ?? null, before);
  };
  const verifyLiveWorkspacePublications = async () => {
    for (const [index, view] of state.views.entries()) {
      const bound = (await api(`/v2/media/tasks/${encodeURIComponent(view.taskId)}/workspace`))?.data?.workspace;
      const artifact = index === 0 ? derivativeSha256 : view.publication?.artifactSha256;
      const generation = index === 0 ? expectedDisplayGenerationId : view.publication?.displayGenerationId;
      if (bound?.semanticState !== "current" || bound.binding?.taskId !== view.taskId
          || bound.binding.taskRevision !== view.taskRevision || bound.binding.sourceIdentity !== view.sourceIdentity
          || !artifact || bound.binding.derivativeSha256 !== artifact || !generation
          || bound.display?.state !== "committed" || bound.display.generationId !== generation) {
        throw new Error("preview workspace publication changed during handoff");
      }
    }
  };
  const generationRoute = (url) => /^\/v2\/media\/tasks\/[^/]+\/concept-representations$/.test(url.pathname);
  const guard = async (interception) => {
    const request = interception.request();
    if (request.method() !== "POST") return interception.continue();
    let foreign = false;
    try {
      const url = new URL(request.url());
      if (url.origin !== base || url.pathname !== route) { foreign = true; throw new Error("foreign preview task"); }
      const body = request.postDataJSON();
      const delegatedPost = delegatedConfirmationArmed && canDelegate()
        && request.frame() === workspace?.mainFrame();
      if (!(trustedProductConfirmationObserved || delegatedPost)
          || !productGraphRequestMatchesConfirmation(body, productConfirmationBinding, taskId)) {
        const error = new Error("the authenticated product confirmation does not match this preview task");
        error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_INVALID;
        throw error;
      }
      admission.claim({ taskId, idempotencyKey: body?.idempotencyKey });
      if (delegatedPost) {
        delegatedConfirmationArmed = false;
        const source = [PREVIEW_STANDING_WINDOW.profile, PREVIEW_RENEWED_WINDOW.profile, PREFLIGHT_SUCCESSOR_PROFILE.profile,
          CONTROLLER_SUCCESSOR_PROFILE.profile, MAPPING_SUCCESSOR_PROFILE.profile,
          CANCELLATION_SUCCESSOR_PROFILE.profile, SUPERVISION_SUCCESSOR_PROFILE.profile, POST_V74_SUCCESSOR_PROFILE.profile,
          V76_STANDING_SUCCESSOR_PROFILE.profile]
          .includes(delegatedGraphAuthority.profile)
          ? "reviewed_delegation_standing_window" : delegatedGraphAuthority.profile === ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL.profile
          ? "reviewed_delegation_route_a_short_root" : delegatedGraphAuthority.profile === ROUTE_A_FOLLOWUP_GRAPH_APPROVAL.profile
          ? "reviewed_delegation_route_a_followup" : delegatedGraphAuthority.profile === ROUTE_A_GRAPH_APPROVAL.profile
            ? "reviewed_delegation_route_a" : "reviewed_delegation_292";
        state.graphConfirmation = { source, actor: "Codex", humanProductClick: false };
      }
      state.graphPostsAdmitted += 1;
      writeState(privateRoot, state);
      admission.assertOpen();
      if (strictGraphRelease) {
        if (!delegatedPost || !strictGraphRelease.runtimeOwned()) throw new Error("strict graph release refused");
        const headers = await request.allHeaders();
        admission.assertOpen();
        if (!strictGraphRelease.runtimeOwned()) throw new Error("strict graph Runtime ownership changed");
        const result = await interception.fetch({ headers: { ...headers,
          "x-navia-preview-graph-release": strictGraphRelease.token }, maxRedirects: 0, maxRetries: 0,
          timeout: remaining() });
        if (result.status() >= 300 && result.status() < 400) throw new Error("strict graph redirect refused");
        await interception.fulfill({ response: result });
      } else {
        await interception.continue();
      }
    } catch (error) {
      state.graphPostsBlocked += 1;
      // A FOREIGN task request is refused BEFORE it is sent: it never
      // consumes the primary graph slot and it never reaches a Provider.
      if (foreign && combination) state.foreignGraphPostsBlocked += 1;
      if (graphCapable) fatal = fatal ?? (error?.code === HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_INVALID
        ? error : new Error("the one-shot preview graph boundary refused"));
      writeState(privateRoot, state);
      await interception.abort("blockedbyclient").catch(() => {});
    }
  };
  // This guard remains installed, closed, until the existing browser owner exits.
  await context.route(generationRoute, guard);
  context.on("response", (response) => {
    const url = new URL(response.url());
    if (response.request().method() === "POST" && url.origin === base
        && url.pathname === route && response.status() === 429) {
      fatal = new Error("human preview stopped on rate limiting");
    }
  });
  writeState(privateRoot, state);
  let workspace;
  const viewBindings = [];
  let bodyError = null;
  const closeView = () => {
    admission.close();
    workspace?.close().catch(() => {});
  };
  const expiryTimer = setTimeout(() => expiry.abort(), Math.max(0, Math.ceil(deadline - performance.now())));
  signal.addEventListener("abort", closeView, { once: true });
  try {
    if (signal.aborted || performance.now() >= deadline) throw new Error("preview already stopped");
    if (combination) primaryBoundary = HUMAN_PREVIEW_FAILURE.PRIMARY_WORKSPACE_UNAVAILABLE;
    workspace = await context.newPage();
    await workspace.goto(workspaceUrl + "/outline", { timeout: remaining() });
    const outline = workspace.getByTestId("media-semantic-outline");
    await outline.waitFor({ state: "visible", timeout: remaining() });
    await workspace.waitForFunction(() => [...document.querySelectorAll(".media-semantic-outline img")]
      .some((image) => image.complete && image.naturalWidth > 0), null, { timeout: remaining() });
    await workspace.waitForFunction(() => [...document.querySelectorAll(".media-display-frame img")]
      .some((image) => image.complete && image.naturalWidth > 0), null, { timeout: remaining() });
    if (capture) await capture.still("c1-order5", workspace, taskId, expectedTaskRevision);
    else await workspace.screenshot({ path: path.join(privateRoot, "human-preview-outline.png"), fullPage: true });
    if (combination) primaryBoundary = HUMAN_PREVIEW_FAILURE.PRIMARY_SEEK_INTERACTION_FAILED;
    await workspace.getByRole("button", { name: "知识长文", exact: true }).click({ timeout: remaining() });
    const seek = workspace.locator('[data-seek-ms]:not([data-seek-ms="0"])').first();
    const primarySeek = async () => {
      await clickAndRequireLocatedSeek({ workspace, button: seek, deadline, remaining,
        now: () => performance.now(), sleep, check: () => {
          if (signal.aborted || performance.now() >= deadline) throw new Error("preview stopped during evidence seek");
        } });
      const sourceUrl = new URL(sourcePage.url());
      if (sourceUrl.hostname !== "www.bilibili.com"
          || sourceUrl.pathname.replace(/\/$/, "") !== "/video/BV1HTbi6LERi") {
        throw new Error("the preview player changed source");
      }
    };
    if (capture) await capture.during("c2-order5", workspace, taskId, expectedTaskRevision, async () => {
      try { await primarySeek(); }
      catch (error) {
        // Evidence publication in during() must not replace the seek refusal.
        primaryFailure = primaryPreviewFailure(error, primaryBoundary);
        throw primaryFailure;
      }
    });
    else await primarySeek();
    state.seekLocated = true;
    if (combination) primaryBoundary = HUMAN_PREVIEW_FAILURE.PRIMARY_WORKSPACE_UNAVAILABLE;
    await workspace.goto(workspaceUrl + "/timeline", { timeout: remaining() });
    await workspace.getByTestId("media-interactive-timeline").waitFor({ timeout: remaining() });
    if (!capture) await workspace.screenshot({ path: path.join(privateRoot, "human-preview-timeline.png"), fullPage: true });
    if (graphCapable) {
    state.phase = "concept-entry";
    if (combination) primaryBoundary = HUMAN_PREVIEW_FAILURE.CONCEPT_ENTRY_REFUSED;
    await workspace.goto(workspaceUrl + "/mindmap?mode=concept", { timeout: remaining() });
    const entryResponse = await api(route);
    if (state.conceptEntry?.state !== "absent" || state.conceptEntry.canGenerate !== true) {
      throw new Error("the read-only concept entry is not eligible");
    }
    productConfirmationBinding = bindProductGraphConfirmation(entryResponse?.data?.status, {
      taskId, bvid: "BV1HTbi6LERi", sourceIdentity: expectedSourceIdentity,
      taskRevision: expectedTaskRevision, runBindingReceipt, runId, registrySha256, derivativeSha256,
    });
    delegatedRecipient = entryResponse?.data?.status?.recipient;
    if (!productConfirmationBinding) {
      const error = new Error("the current product confirmation is not bound to the preview task");
      error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_INVALID;
      throw error;
    }
    if (combination) primaryBoundary = HUMAN_PREVIEW_FAILURE.CONCEPT_CONFIRM_PREPARATION_FAILED;
    await workspace.getByTestId("media-concept-request").click({ timeout: remaining() });
    // Confirmation cancellation proves navigation/inspection alone sent nothing.
    await workspace.getByTestId("media-concept-confirm").getByRole("button", { name: "取消", exact: true }).click();
    if (admission.spent) throw new Error("preview confirmation cancellation unexpectedly sent work");
    await workspace.getByTestId("media-concept-request").click({ timeout: remaining() });
    await workspace.bringToFront();
    onFocus();
    primaryBoundary = null;
    let confirmed = false;
    try {
      const timeoutMs = Number.isSafeInteger(confirmationTimeoutMs) && confirmationTimeoutMs > 0
        ? Math.min(Math.max(1, Math.floor(deadline - performance.now())), confirmationTimeoutMs)
        : Math.max(1, Math.floor(deadline - performance.now()));
      if (delegatedGraphAuthority) {
        if (!canDelegate() || !await boundWorkspaceShell({ page: workspace, context, extensionId, taskId,
          revision: expectedTaskRevision, timeout: Math.min(500, timeoutMs), consentMayBeVisible: true,
          expectedHash: `#/media/tasks/${encodeURIComponent(taskId)}/mindmap?mode=concept` })) {
          throw new Error("delegated graph scope mismatched");
        }
        if (!canDelegate() || admission.spent) throw new Error("delegated graph scope closed");
        delegatedConfirmationArmed = true;
        await workspace.getByTestId("media-concept-confirm-send").click({ timeout: Math.max(1,
          Math.min(timeoutMs, delegatedGraphAuthority.stopAtMs - Date.now())) });
        confirmed = true;
      } else {
        confirmed = await waitForTrustedProductConfirmation({ context, page: workspace, signal, timeoutMs,
          onTrusted: () => { trustedProductConfirmationObserved = true; } });
      }
    } catch (cause) {
      const error = new Error("the isolated trusted-click observer failed before product confirmation");
      error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_INTERRUPTED;
      error.cause = cause;
      throw error;
    }
    if (!delegatedGraphAuthority) trustedProductConfirmationObserved = confirmed === true;
    if (!confirmed && signal.aborted) {
      const error = new Error("the preview was interrupted while awaiting product confirmation");
      error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_INTERRUPTED;
      throw error;
    }
    if (!confirmed) {
      const error = new Error("the user did not confirm the bound graph operation before the preview deadline");
      error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_REQUIRED;
      throw error;
    }
    if (!(trustedProductConfirmationObserved || (confirmed && delegatedGraphAuthority && canDelegate()))
        || signal.aborted || performance.now() >= deadline) {
      const error = new Error("the bound product confirmation was not observed within the active preview window");
      error.code = HUMAN_PREVIEW_FAILURE.PRODUCT_CONFIRMATION_REQUIRED;
      throw error;
    }
    const operationDeadline = Math.min(deadline, performance.now() + 225_000);
    while (performance.now() < operationDeadline) {
      if (fatal) throw fatal;
      if (signal.aborted) throw new Error("preview stopped during graph generation");
      await discover(false, operationDeadline);
      reconcileProviderAttempts();
      if (operation && ["published", "failed", "cancelled"].includes(operation.state)) break;
      await sleep(500);
    }
    if (!operation || operation.state !== "published" || operation.cleanupState !== "complete") {
      throw new Error("the single preview graph did not publish cleanly");
    }
    state.graphOperationId = operation.operationId;
    state.graphTerminal = operation.state;
    await workspace.locator('.media-flow-canvas[aria-label="可缩放拖动的概念关系图"]').waitFor({ timeout: remaining() });
    const checkLayout = async () => {
      const layoutRoute = `/v2/media/tasks/${encodeURIComponent(taskId)}/concept-generations/${encodeURIComponent(operation.graphGenerationId)}/layout`;
      if (combination) {
        await proveDraggedConceptLayout({ workspace, api, base, layoutRoute, taskId,
          graphGenerationId: operation.graphGenerationId, state, remaining, deadline, signal });
      } else {
        const layoutNode = workspace.locator(CONCEPT_NODE_SELECTOR).first();
        await layoutNode.waitFor({ timeout: remaining() });
        await workspace.getByTestId("media-concept-save-layout").click({ timeout: remaining() });
        await workspace.getByText("布局已保存", { exact: true }).waitFor({ timeout: remaining() });
        const saved = await api(layoutRoute);
        await workspace.reload({ timeout: remaining() });
        await layoutNode.waitFor({ timeout: remaining() });
        const reopened = await api(layoutRoute);
        if (JSON.stringify(saved.data) !== JSON.stringify(reopened.data)) {
          throw new Error("the concept layout did not reopen unchanged");
        }
      }
      state.layoutReopened = true;
    };
    if (capture) await capture.during("c3-layout", workspace, taskId, expectedTaskRevision, checkLayout);
    else await checkLayout();
    if (combination && proveGraphAccounting) {
      state.graphOutboundRequests = proveGraphAccounting(operation);
      if (state.graphOutboundRequests !== 1) throw new Error("unproved preview graph outbound count");
      provenGraph = { operationId: operation.operationId, generationId: operation.graphGenerationId };
      state.graphCleanupKnown = true;
    }
    if (capture) await capture.still("c3-reopened", workspace, taskId, expectedTaskRevision);
    else await workspace.screenshot({ path: path.join(privateRoot, "human-preview-concept.png"), fullPage: true });
    }
    if (dualView) {
      // The PRIMARY view returns to the OUTLINE route: the seek control and
      // the shell of the A-B-A verification live there.  The primary of the
      // combination registers its EXACT task revision and source identity.
      await workspace.goto(workspaceUrl + "/outline", { timeout: remaining() });
      await workspace.getByTestId("media-semantic-outline").waitFor({ timeout: remaining() });
      const first = { order: "5", bvid: state.bvid, taskId, workspaceUrl: workspaceUrl + "/outline", coreReady: true, seekLocated: true };
      if (combination) {
        const bound = (await api(`/v2/media/tasks/${encodeURIComponent(taskId)}/workspace`))?.data?.workspace;
        if (bound?.semanticState !== "current" || bound?.binding?.taskId !== taskId
            || !Number.isSafeInteger(bound?.binding?.taskRevision) || bound.binding.taskRevision < 1
            || typeof bound?.binding?.sourceIdentity !== "string" || !bound.binding.sourceIdentity) {
          throw new Error("the primary core view binding is not exact");
        }
        first.taskRevision = bound.binding.taskRevision;
        first.sourceIdentity = bound.binding.sourceIdentity;
      }
      state.views.push(first);
      viewBindings.push({ facts: first, player: sourcePage, workspace });
      await workspace.evaluate(title => { document.title = title; }, `Navia - ${state.bvid}`);
      if (additionalSource) {
        state.phase = "preparing-additional-view";
        writeState(privateRoot, state);
        let failureStage = "source_entry";
        let secondaryTaskId = null;
        try {
          reconcileProviderAttempts();
          state.views.push(await runOrder6PreviewIfAdmitted({ source: additionalSource,
            primary: { disposition: primaryDisposition,
              artifactPublishedAndBound: primaryArtifactPublishedAndBound,
              displayCaptured: true, displayAccountingKnown: true,
              requestCount: readPrimaryRequestCount(), graphState: state.graphTerminal,
              graphCleanupState: state.graphCleanupState },
            beforeSource: async () => {
              if (proveGraphAccounting) {
                const bound = (await api(`/v2/media/tasks/${encodeURIComponent(taskId)}/workspace`))?.data?.workspace;
                if (bound?.semanticState !== "current" || bound.binding?.taskId !== taskId
                    || bound.binding.taskRevision !== expectedTaskRevision
                    || bound.binding.sourceIdentity !== expectedSourceIdentity
                    || bound.binding.derivativeSha256 !== derivativeSha256
                    || bound.display?.state !== "committed" || !expectedDisplayGenerationId
                    || bound.display.generationId !== expectedDisplayGenerationId) {
                  throw new Error("primary workspace binding changed before order 6");
                }
                const fresh = await discover();
                if (!fresh || fresh.operationId !== provenGraph?.operationId
                    || fresh.graphGenerationId !== provenGraph.generationId
                    || proveGraphAccounting(fresh) !== state.graphOutboundRequests) {
                  throw new Error("graph outbound proof changed before order 6");
                }
              }
              return beforeAdditionalSource();
            },
            prepare: () => prepareAdditionalCoreTab({ context, extensionId, source: additionalSource,
            primaryTaskId: taskId, api, runtimePort, deadline, signal,
            beforeSource: async () => {}, qualifySource: qualifyAdditionalSource,
            taskCreated: typeof additionalTaskCreated !== "function" ? additionalTaskCreated : binding => {
              secondaryTaskId = binding.taskId;
              additionalTaskCreated(binding);
            },
            synthesisAdmitted: additionalSynthesisAdmitted,
            verifyPublication: verifyAdditionalPublication,
            registerView: (facts, player, workspace) => viewBindings.push({ facts, player, workspace }), onFocus,
            onStage: stage => { failureStage = stage; },
            bindTaskRevision: combination }) }));
        } catch (error) {
          const known = ["source_unavailable", "identity_changed", "synthesis_refused", "display_unavailable", "cancelled"];
          state.additionalViewFailure = known.includes(error?.previewClass) ? error.previewClass : "unknown";
          if (combination) {
            state.additionalViewFailureStage = failureStage;
            state.additionalViewFailureTaskId = secondaryTaskId;
          }
          state.additionalViewCritical = error?.previewCritical === true;
          writeState(privateRoot, state);
          if (signal.aborted || error?.previewCritical === true) throw error;
          reconcileProviderAttempts();
        }
      }
    }
    reconcileProviderAttempts();
    await workspace.bringToFront();
    onFocus();
    if (dualView) {
      // The A-B-A switching is verified BEFORE the readiness is declared:
      // it proves that each bound view shows its own task, its own
      // committed workspace and its own source after the focus moved to
      // it.  It uses the existing bound handles only: no page is opened,
      // no synthesis is sent and no task is left.
      if (viewBindings.length >= 2) {
        const switching = await verifyCoreViewSwitching({ viewBindings, api, signal, deadline, remaining, onFocus, capture });
        state.switchVerification = switching;
        for (const row of switching ?? []) {
          const view = state.views.find(entry => entry.taskId === row.taskId);
          if (view) {
            Object.assign(view, { switchVerified: true, shellTaskIdMatched: true, workspaceCurrent: true,
              workspaceCommitted: true, playerSourceMatched: true, seekLocated: true });
          }
        }
        if (capture && switching?.length === 3) {
          const second = viewBindings[1];
          await capture.still("c1-order6", second.workspace, second.facts.taskId, second.facts.taskRevision);
          await capture.still("c0-return", workspace, taskId, expectedTaskRevision);
          for (const viewBinding of viewBindings) {
            await captureEvidenceReadback({ context, extensionId, capture, viewBinding, signal, remaining });
          }
          await captureWorkspaceRecovery({ context, extensionId, workspaceUrl, capture, taskId,
            revision: expectedTaskRevision, signal, remaining });
        }
      }
      const current = refreshCoreViewAvailability(viewBindings, extensionId);
      state.allRequestedViewsReady = current.readyViews === state.requestedViews;
      if (current.readyViews === 0) throw new Error("no bound core view is available");
    }
    if (combination) {
      state.phase = "awaiting-human-media";
      updateCombinationReadiness();
      state.coreReady = state.pairReady;
      state.coreEverReady = state.pairEverReady;
      state.fullReady = state.primaryFullEverReady;
      state.ready = state.completeMediaFeedbackEverReady;
      state.everReady = state.completeMediaFeedbackEverReady;
    } else {
      state.phase = dualView ? "awaiting-human-core" : "awaiting-human";
      state.coreReady = true;
      state.coreEverReady = true;
      state.fullReady = previewMode === "full";
      state.ready = state.fullReady;
      state.everReady = state.fullReady;
    }
    if (proveGraphAccounting) {
      if (!state.completeMediaFeedbackReady) throw new Error("both preview views are required for handoff");
      await verifyLiveWorkspacePublications();
      state.liveObservedAtUtc = new Date().toISOString();
    }
    writeState(privateRoot, state);
    if (!proveGraphAccounting) report({ phase: state.phase, previewMode, workspaceUrl, expiresAtUtc: state.expiresAtUtc,
      coreReady: state.coreReady, fullReady: state.fullReady, graphRequestMaximum: state.graphRequestMaximum,
      views: state.views, allRequestedViewsReady: state.allRequestedViewsReady,
      ...(combination ? { primaryCoreReady: state.primaryCoreReady, primaryFullReady: state.primaryFullReady,
        secondaryCoreReady: state.secondaryCoreReady, pairReady: state.pairReady,
        completeMediaFeedbackReady: state.completeMediaFeedbackEverReady } : {}) });
    let autoEnd = false;
    state.endReason = await waitForHumanEnd({ deadline, signal, checkBeforeEnd: Boolean(proveGraphAccounting),
      endRequested: () => {
        try {
          const marker = path.join(privateRoot, "desktop-preview-end.json");
          const stat = fs.lstatSync(marker);
          if (stat.isFile() && stat.nlink === 1 && stat.uid === process.getuid() && stat.size <= 512) {
            const end = JSON.parse(fs.readFileSync(marker, "utf8"));
            autoEnd = exactKeys(end, ["runId", "reviewMode"]) && end.runId === runId
              && end.reviewMode === "desktop_async";
          }
        } catch { /* No automatic close request. */ }
        return autoEnd || fs.existsSync(path.join(privateRoot, "human-preview-end.json"));
      },
      checkAlive: async () => {
        if (fatal) return false;
        if (dualView) {
          const current = refreshCoreViewAvailability(viewBindings, extensionId);
          state.coreReady = current.readyViews > 0;
          state.allRequestedViewsReady = current.readyViews === state.requestedViews;
          if (combination) {
            // The CURRENT readiness follows the LIVE views: a pair that is
            // no longer alive is never a ready pair.
            updateCombinationReadiness();
            state.ready = state.completeMediaFeedbackReady;
            state.everReady = state.completeMediaFeedbackEverReady;
          }
          if (current.changed) writeState(privateRoot, state);
          if (proveGraphAccounting ? !state.completeMediaFeedbackReady : !state.coreReady) return false;
        } else if (workspace.isClosed() || sourcePage.isClosed()) return false;
        await api("/v1/health");
        reconcileProviderAttempts();
        if (proveGraphAccounting) {
          await verifyLiveWorkspacePublications();
          state.liveObservedAtUtc = new Date().toISOString();
          writeState(privateRoot, state);
        }
        return true;
      }, sleep,
    });
    if (state.endReason === "human-ended" && autoEnd) state.endReason = "operator-ended";
    if (proveGraphAccounting && state.endReason === "stopped" && expiry.signal.aborted
        && !ownerSignal.aborted && state.completeMediaFeedbackReady) state.endReason = "expired";
    if (proveGraphAccounting && state.endReason === "stopped") throw new Error("owned preview stopped");
    if (state.endReason === "resource-unavailable") throw new Error("preview resource unavailable");
    if (proveGraphAccounting) {
      state.phase = "closing";
      writeState(privateRoot, state);
    }
  } catch (error) {
    if (primaryBoundary) primaryFailure ??= primaryPreviewFailure(error, primaryBoundary);
    if (workspace) {
      try {
        const surface = workspace.getByTestId("media-concept-surface");
        const button = workspace.getByTestId("media-concept-request");
        const buttonPresent = await button.count() > 0;
        state.conceptEntryUi = { surfacePresent: await surface.count() > 0,
          buttonPresent, buttonVisible: await button.isVisible(),
          buttonEnabled: buttonPresent ? await button.isEnabled().catch(() => false) : false };
      } catch { /* Failure diagnostics cannot replace the initiating refusal. */ }
    }
    bodyError = primaryFailure
      ?? (!proveGraphAccounting && state.coreEverReady && expiry.signal.aborted && !ownerSignal.aborted ? null : error);
    state.phase = bodyError ? "failed" : "ended";
    state.ready = false;
    state.coreReady = false;
    state.fullReady = false;
    state.endReason = bodyError ? "preview-failed" : "expired";
  } finally {
    admission.close();
    try {
      if (admission.spent) {
        headers = null; // Normal same-origin renewal, never a copied UI token.
        const fresh = await discover(true);
        if (!fresh) throw new Error("the spent preview graph terminal is unknown");
        const operationId = operation.operationId;
        if (!["published", "failed", "cancelled"].includes(operation.state)) {
          const cancelUntil = performance.now() + 20_000;
          const cancelled = await api(`/v2/media/tasks/${encodeURIComponent(taskId)}/concept-operations/${encodeURIComponent(operationId)}`, "DELETE", true, cancelUntil);
          if (!await observeOperation(cancelled?.data?.operation ?? null, cancelUntil)) {
            throw new Error("preview graph cancellation returned no operation");
          }
        }
        // Terminal publication/failure can precede its asynchronous owner cleanup.
        const until = performance.now() + 20_000;
        while (operation && operation.cleanupState === "pending" && performance.now() < until) {
          if (!admission.matches(operation) || operation.operationId !== operationId) {
            throw new Error("the preview cleanup operation identity changed");
          }
          await sleep(200);
          if (performance.now() >= until) break;
          const result = await api(`/v2/media/tasks/${encodeURIComponent(taskId)}/concept-operations/${encodeURIComponent(operationId)}`, "GET", true, until);
          if (!await observeOperation(result?.data?.operation ?? null, until)) {
            throw new Error("preview graph cleanup returned no operation");
          }
        }
        if (!admission.matches(operation) || !["published", "failed", "cancelled"].includes(operation.state)
            || operation.operationId !== operationId || operation.cleanupState !== "complete") {
          throw new Error("preview graph cleanup is unproved");
        }
        Object.assign(state, projectConceptOperation(operation));
        state.graphOperationId = operation.operationId;
        state.graphTerminal = operation.state;
      }
      reconcileProviderAttempts();
      if (proveGraphAccounting && provenGraph && (operation?.operationId !== provenGraph.operationId
          || operation.graphGenerationId !== provenGraph.generationId
          || proveGraphAccounting(operation) !== state.graphOutboundRequests)) {
        throw new Error("graph outbound proof changed during closeout");
      }
      state.graphCleanupKnown = true;
    } catch {
      state.graphCleanupKnown = false;
      if (proveGraphAccounting) state.graphCleanupState = "unknown";
      bodyError ??= new Error("the exact preview concept cleanup is unknown");
    }
    if (combination) {
      // The current facts are recomputed FIRST and the cleanup failure is
      // applied AFTER them: a CLEANUP failure is STRONGER than an earlier
      // success and no readiness of this window survives it.
      updateCombinationReadiness();
      if (state.graphCleanupKnown !== true) {
        state.primaryFullReady = false;
        state.pairReady = false;
        state.completeMediaFeedbackReady = false;
        state.primaryFullEverReady = false;
        state.pairEverReady = false;
        state.completeMediaFeedbackEverReady = false;
      }
      // The window is CLOSED: a closed view is never an experienceable
      // one.  The HISTORICAL facts of a normal close survive; they are
      // never replaced by the erasure of a proven fact.
      state.primaryCoreReady = false;
      state.primaryFullReady = false;
      state.secondaryCoreReady = false;
      state.pairReady = false;
      state.completeMediaFeedbackReady = false;
    }
    state.ready = false;
    state.phase = bodyError ? "failed" : "ended";
    state.coreReady = false;
    state.fullReady = false;
    try { writeState(privateRoot, state); }
    catch (error) {
      // A failed closeout write cannot replace a typed primary refusal.
      if (!primaryFailure) throw error;
    }
    finally {
      clearTimeout(expiryTimer);
      signal.removeEventListener("abort", closeView);
    }
  }
  if (bodyError) throw bodyError;
  return state;
}
