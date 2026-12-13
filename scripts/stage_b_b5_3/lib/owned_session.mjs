// The OWNED session primitives of the B-5 runner.
//
// Everything here is a composition of EXISTING product/canary helpers:
//
//   * the cookie reader is the WP-B owned-session reader
//     (`e2e/lib/v3WpBVisibleSession/realAdapters.mjs`);
//   * the isolated vision-Provider metadata copy is the WP-B owned-session
//     helper (`e2e/lib/v3WpBVisibleSession/visionProvider.mjs`), which copies
//     the METADATA of the selected, verified Provider and never the secret:
//     the secret stays in the OS credential store under its frozen reference;
//   * the dependency preflight is the WP-B owned-session preflight
//     (`e2e/lib/v3WpBVisibleSession/preflight.mjs`).
//
// No secret is printed, no path is searched, and no second owner is created.

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

export const NODE_ROW_RUNTIME_STARTUP_ENV = "NAVIA_HPREVIEW_NODE_ROW_RUNTIME_STARTUP";

export function isolatedRuntimeServerArguments(runtimeRoot, port, environment = process.env) {
  const args = ["-m", "uvicorn", "navia_runtime.app:app", "--host", "127.0.0.1", "--port", String(port)];
  if (!Object.hasOwn(environment, NODE_ROW_RUNTIME_STARTUP_ENV)) return args;
  const expected = path.join(runtimeRoot, "../../docs/active/project/contracts/gc-c3-concept-graph-scoped-v8");
  if (environment[NODE_ROW_RUNTIME_STARTUP_ENV] !== "1"
      || environment.NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT !== expected) {
    throw new Error("preview_node_row_runtime_startup_binding_invalid");
  }
  return ["-I", "-B", ...args, "--app-dir", runtimeRoot];
}

export function strictRuntimeOwnsListener(child, port) {
  if (!Number.isSafeInteger(child?.pid) || child.exitCode !== null || child.signalCode !== null
      || !Number.isSafeInteger(Number(port)) || Number(port) < 1 || Number(port) > 65535) return false;
  try {
    const address = `0100007F:${Number(port).toString(16).toUpperCase().padStart(4, "0")}`;
    const root = `/proc/${child.pid}`;
    const listeners = fs.readFileSync(`${root}/net/tcp`, "utf8").split("\n")
      .map(line => line.trim().split(/\s+/)).filter(row => row[1] === address && row[3] === "0A");
    if (listeners.length !== 1 || !/^[1-9][0-9]*$/.test(listeners[0][9] ?? "")) return false;
    const socket = `socket:[${listeners[0][9]}]`;
    return fs.readdirSync(`${root}/fd`).some(fd => {
      try { return fs.readlinkSync(`${root}/fd/${fd}`) === socket; }
      catch { return false; }
    }) && child.exitCode === null && child.signalCode === null;
  } catch { return false; }
}

const productLib = path.join(repoRoot, "apps/chrome-extension/e2e/lib/v3WpBVisibleSession");

/** The WP-B owned-session adapters (the cookie reader, the port/net helpers). */
export const realAdapters = await import(
  `file://${path.join(productLib, "realAdapters.mjs").replaceAll("\\", "/")}`
);
/** The WP-B owned-session vision-Provider metadata helper. */
export const visionProviderHelper = await import(
  `file://${path.join(productLib, "visionProvider.mjs").replaceAll("\\", "/")}`
);
/** The WP-B owned-session dependency preflight. */
export const productPreflight = await import(
  `file://${path.join(productLib, "preflight.mjs").replaceAll("\\", "/")}`
);
/**
 * The WP-B owned Chrome startup helpers.
 *
 * They are the SUPPORTED pattern for an owned browser: the owned spawn, the
 * bounded CDP polling and the browser-level `Extensions.loadUnpacked`. The
 * B-6 harness reuses them instead of forking a second CDP or cleanup owner.
 */
export const ownedChromeHelpers = await import(
  `file://${path.join(productLib, "chrome.mjs").replaceAll("\\", "/")}`
);
/**
 * The PRODUCT harness error class.
 *
 * It is the STABLE marker of an external-input block: the product refuses an
 * input with this class, and the harness maps it to a stable dependency code
 * instead of the generic `Error` name.
 */
export const productHarnessError = (await import(
  `file://${path.join(productLib, "plan.mjs").replaceAll("\\", "/")}`
)).HarnessError;

/**
 * The environment variables that may carry the EXPLICITLY authorized cookie
 * file. The first one that is set wins; nothing is searched for.
 */
export const COOKIE_FILE_ENV = "NAVIA_BILIBILI_COOKIE_FILE";
export const COOKIE_FILE_ENV_PRODUCT = "NAVIA_V3_BILIBILI_COOKIE_FILE";

/**
 * The ONE authorized fallback: the Windows Desktop known folder and the exact
 * file name the user authorized. It is a SINGLE exact path — the same one the
 * product's own e2e harnesses use for the WSL view of that known folder. The
 * Desktop, the home directory, the drives and other repositories are never
 * searched, and no directory is ever listed.
 */
export const AUTHORIZED_DESKTOP_COOKIE_PATH =
  "/mnt/c/Users/Administrator/Desktop/myCk.txt";

/** The frozen cookie names the product requires. */
export const REQUIRED_COOKIE_NAMES = Object.freeze(["SESSDATA"]);

/**
 * Resolve the authorized cookie file.
 *
 * @returns {{path: string|null, source: string}}
 */
export function resolveCookieFile({ environment = process.env } = {}) {
  const explicit = environment[COOKIE_FILE_ENV] || environment[COOKIE_FILE_ENV_PRODUCT] || "";
  if (explicit) {
    return { path: path.resolve(explicit), source: "explicit-environment" };
  }
  return { path: AUTHORIZED_DESKTOP_COOKIE_PATH, source: "windows-desktop-known-folder" };
}

/**
 * Inspect the authorized cookie file WITHOUT exposing anything.
 *
 * The receipt carries the file's existence, the REQUIRED NAME presence, the
 * number of usable cookies and a digest of the NAMES. It never carries a
 * value, a value length, the private path or the file's content.
 */
export function inspectCookieFile({ cookieFile }) {
  const base = {
    resolved: Boolean(cookieFile),
    readable: false,
    requiredNamesPresent: false,
    missingRequiredNames: [...REQUIRED_COOKIE_NAMES],
    usableCookieCount: 0,
    allowedNameSetSha256: null,
    failureCode: null,
  };
  if (!cookieFile) {
    return { ...base, failureCode: "COOKIE_PREREQ_NO_ENV" };
  }
  let cookies;
  try {
    cookies = realAdapters.readSuppliedCookies(cookieFile);
  } catch (error) {
    // The product reader refuses a file that carries no usable SESSDATA.
    // That is a READABLE file with a missing required NAME, not an unreadable
    // one, and the two failures stay distinguishable.
    const message = String(error?.message ?? error);
    if (message.includes("SESSDATA")) {
      return { ...base, readable: true, failureCode: "COOKIE_PREREQ_REQUIRED_MISSING" };
    }
    return { ...base, failureCode: "COOKIE_PREREQ_FILE_UNREADABLE" };
  }
  return inspectParsedCookies(cookies);
}

export function inspectParsedCookies(cookies) {
  const names = [...new Set(cookies.map((cookie) => cookie.name))].sort();
  const present = new Set(names);
  const missing = REQUIRED_COOKIE_NAMES.filter((name) => !present.has(name));
  return {
    resolved: true,
    readable: true,
    requiredNamesPresent: missing.length === 0,
    missingRequiredNames: missing,
    usableCookieCount: cookies.length,
    // A digest of the NAMES only: a name is not a secret and no value is
    // derivable from it.
    allowedNameSetSha256: createHash("sha256").update(names.join(",")).digest("hex"),
    failureCode: missing.length === 0 ? null : "COOKIE_PREREQ_REQUIRED_MISSING",
  };
}

const PREVIEW_INPUT_LIMIT = 256 * 1024;
const COOKIE_IDENTITY_FIELDS = ["dev", "ino", "size", "mtimeNs", "ctimeNs"];
export const PREVIEW_COOKIE_ADMISSION_FAILURE = Object.freeze({
  MISSING: "HPREVIEW_COOKIE_PATH_MISSING",
  CONFLICT: "HPREVIEW_COOKIE_PATH_INVALID_OR_CONFLICTING",
  BINDING: "HPREVIEW_COOKIE_BINDING_INVALID",
  METADATA: "HPREVIEW_COOKIE_METADATA_MISMATCH",
});
export function validPreviewCookieBinding(binding) {
  return typeof binding?.pathSha256 === "string" && /^[a-f0-9]{64}$/.test(binding.pathSha256)
    && binding.fileIdentity && Object.keys(binding.fileIdentity).length === COOKIE_IDENTITY_FIELDS.length
    && COOKIE_IDENTITY_FIELDS.every(key => typeof binding.fileIdentity[key] === "string"
      && /^(0|[1-9][0-9]{0,23})$/.test(binding.fileIdentity[key]));
}

function matchesPreviewCookieMetadata(stat, binding) {
  return stat.isFile() && stat.size > 0n && stat.size <= BigInt(PREVIEW_INPUT_LIMIT)
    && COOKIE_IDENTITY_FIELDS.every(key => String(stat[key]) === binding.fileIdentity[key]);
}

function resolvePreviewCookieMetadata({ environment, binding }) {
  const codes = PREVIEW_COOKIE_ADMISSION_FAILURE;
  if (!validPreviewCookieBinding(binding)) return { code: codes.BINDING };
  const paths = [environment[COOKIE_FILE_ENV], environment[COOKIE_FILE_ENV_PRODUCT]]
    .filter(value => typeof value === "string" && value.trim());
  if (paths.length === 0) return { code: codes.MISSING };
  const file = paths[0];
  if (!paths.every(value => path.isAbsolute(value) && value === file)) return { code: codes.CONFLICT };
  try {
    if (createHash("sha256").update(file).digest("hex") === binding.pathSha256
        && fs.realpathSync(file) === file
        && matchesPreviewCookieMetadata(fs.lstatSync(file, { bigint: true }), binding)) return { code: null, file };
  } catch { /* Never relay the supplied path or OS error. */ }
  return { code: codes.METADATA };
}

export function checkPreviewCookieLaunchInput(options) {
  const { code } = resolvePreviewCookieMetadata(options);
  return { ok: code === null, code };
}

function validPreviewCookies(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.every(row =>
    row && typeof row.name === "string" && row.name.length > 0
    && typeof row.value === "string" && row.value.length > 0 && row.domain === ".bilibili.com"
    && typeof row.path === "string" && row.path.startsWith("/") && typeof row.secure === "boolean"
    && typeof row.httpOnly === "boolean" && Object.keys(row).every(key =>
      ["name", "value", "domain", "path", "secure", "httpOnly", "sameSite", "expires"].includes(key))
    && (row.sameSite === undefined || ["Lax", "Strict", "None"].includes(row.sameSite))
    && (row.expires === undefined || Number.isFinite(row.expires) && row.expires > 0))
    && rows.some(row => row.name === "SESSDATA");
}

function parsePreviewCookieBytes(bytes) {
  const text = bytes.toString("utf8");
  let rows;
  try { rows = JSON.parse(text); } catch { /* Netscape format below */ }
  if (!Array.isArray(rows)) {
    rows = text.split(/\r?\n/).flatMap(line => {
      const httpOnly = line.startsWith("#HttpOnly_");
      if (line.startsWith("#") && !httpOnly) return [];
      const fields = (httpOnly ? line.slice(10) : line).trimEnd().split("\t");
      if (fields.length < 7) return [];
      return [{ domain: fields[0], path: fields[2], secure: fields[3].toUpperCase() === "TRUE",
        expirationDate: Number(fields[4]), name: fields[5], value: fields[6], httpOnly, sameSite: "lax" }];
    });
  }
  return rows.flatMap(row => {
    const domain = typeof row?.domain === "string" ? row.domain.toLowerCase().replace(/^\./, "") : "";
    if (typeof row?.name !== "string" || !row.name || typeof row.value !== "string" || !row.value
        || !(domain === "bilibili.com" || domain.endsWith(".bilibili.com"))) return [];
    const cookie = { domain: ".bilibili.com", path: typeof row.path === "string" && row.path.startsWith("/") ? row.path : "/",
      name: row.name, value: row.value, secure: row.secure === true, httpOnly: row.httpOnly === true };
    const sameSite = String(row.sameSite ?? "").toLowerCase();
    if (sameSite === "lax") cookie.sameSite = "Lax";
    if (sameSite === "strict") cookie.sameSite = "Strict";
    if (sameSite === "none" || sameSite === "no_restriction") cookie.sameSite = "None";
    const expires = Number(row.expirationDate ?? row.expires);
    if (Number.isFinite(expires) && expires > 0) cookie.expires = expires;
    return [cookie];
  });
}

// One attempt is latched before the bounded physical read.
export function createPreviewCookieInput({ environment, binding, mayRead, read = fs.readSync }) {
  let attempted = false;
  return () => {
    if (attempted || !mayRead()) return null;
    const { file } = resolvePreviewCookieMetadata({ environment, binding });
    if (!file) return null;
    let fd;
    try {
      fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      const matches = () => matchesPreviewCookieMetadata(fs.fstatSync(fd, { bigint: true }), binding);
      if (!matches() || !mayRead()) return null;
      attempted = true;
      const size = Number(binding.fileIdentity.size);
      const bytes = Buffer.alloc(size + 1);
      try {
        // The extra byte detects growth without ever reading to an unbounded EOF.
        if (read(fd, bytes, 0, bytes.length, 0) !== size || !matches()) return null;
        const cookies = parsePreviewCookieBytes(bytes.subarray(0, size));
        if (!validPreviewCookies(cookies) || Buffer.byteLength(JSON.stringify(cookies)) > PREVIEW_INPUT_LIMIT) return null;
        return { facts: inspectParsedCookies(cookies), cookies };
      } finally { bytes.fill(0); }
    } catch { return null; }
    finally { if (fd !== undefined) fs.closeSync(fd); }
  };
}

export function withoutCookieFileInputs(environment) {
  const clean = { ...environment };
  delete clean[COOKIE_FILE_ENV];
  delete clean[COOKIE_FILE_ENV_PRODUCT];
  return clean;
}

export const PREFLIGHT_FACT_RECEIVER_CHECKS = Object.freeze({
  HPREVIEW_COOKIE_RECEIVER_DISCONNECTED: "preflight.factsReceiverDisconnected",
  HPREVIEW_COOKIE_RECEIVER_REQUEST_FAILED: "preflight.factsReceiverRequestFailed",
  HPREVIEW_COOKIE_RECEIVER_RESPONSE_INVALID: "preflight.factsReceiverResponseInvalid",
  HPREVIEW_COOKIE_RECEIVER_TIMEOUT: "preflight.factsReceiverTimeout",
});
export const PREFLIGHT_FACT_SENDER_CHECKS = Object.freeze({
  HPREVIEW_COOKIE_SENDER_DEADLINE: "preflight.factsSenderDeadline",
  HPREVIEW_COOKIE_SENDER_REQUEST_MISMATCH: "preflight.factsSenderRequestMismatch",
  HPREVIEW_COOKIE_SENDER_NOT_ADMITTED: "preflight.factsSenderNotAdmitted",
  HPREVIEW_COOKIE_SENDER_INPUT_UNAVAILABLE: "preflight.factsSenderInputUnavailable",
  HPREVIEW_COOKIE_SENDER_RESPONSE_TIMEOUT: "preflight.factsSenderResponseTimeout",
  HPREVIEW_COOKIE_SENDER_SEND_FAILED: "preflight.factsSenderSendFailed",
});

export function servePreviewCookieInput(child, { runId, phase, grantId = null, take, maySend, timeoutMs = 5000,
  requestDeadlineMs = null, now = Date.now, onOutcome = () => {} }) {
  let timer, closed = false;
  const waiting = () => requestDeadlineMs === null || Number.isFinite(requestDeadlineMs) && now() < requestDeadlineMs;
  const stop = code => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    child.removeListener("message", receive);
    try { onOutcome(code); } catch { /* Diagnostics cannot affect custody. */ }
    if (child.connected) { try { child.disconnect(); } catch { /* no fallback */ } }
  };
  const receive = request => {
    child.removeListener("message", receive);
    if (!waiting()) return stop("HPREVIEW_COOKIE_SENDER_DEADLINE");
    if (request?.type !== "hpreview-cookie-request" || request.runId !== runId
        || request.phase !== phase || request.grantId !== grantId) return stop("HPREVIEW_COOKIE_SENDER_REQUEST_MISMATCH");
    let factsDeadline;
    if (phase === "preflight") {
      if (typeof request.factsDeadlineNs !== "string" || !/^\d{1,24}$/.test(request.factsDeadlineNs)) {
        return stop("HPREVIEW_COOKIE_SENDER_REQUEST_MISMATCH");
      }
      factsDeadline = BigInt(request.factsDeadlineNs);
      if (factsDeadline > process.hrtime.bigint() + BigInt(timeoutMs) * 1_000_000n) {
        return stop("HPREVIEW_COOKIE_SENDER_REQUEST_MISMATCH");
      }
    }
    const factsTimedOut = () => factsDeadline !== undefined && process.hrtime.bigint() >= factsDeadline;
    if (factsTimedOut()) return stop("HPREVIEW_COOKIE_SENDER_DEADLINE");
    const allowed = () => {
      try { return maySend() === true; } catch { return false; }
    };
    const firstAllowed = allowed();
    if (factsTimedOut()) return stop("HPREVIEW_COOKIE_SENDER_DEADLINE");
    if (!firstAllowed) return stop("HPREVIEW_COOKIE_SENDER_NOT_ADMITTED");
    clearTimeout(timer);
    const input = take();
    if (input == null || !child.connected) return stop("HPREVIEW_COOKIE_SENDER_INPUT_UNAVAILABLE");
    if (!waiting()) return stop("HPREVIEW_COOKIE_SENDER_NOT_ADMITTED");
    const secondAllowed = allowed();
    if (factsTimedOut()) return stop("HPREVIEW_COOKIE_SENDER_DEADLINE");
    if (!secondAllowed) return stop("HPREVIEW_COOKIE_SENDER_NOT_ADMITTED");
    timer = setTimeout(() => stop("HPREVIEW_COOKIE_SENDER_RESPONSE_TIMEOUT"), timeoutMs);
    timer.unref?.();
    try { child.send({ type: "hpreview-cookie-response", runId, phase, grantId, input },
      error => stop(error ? "HPREVIEW_COOKIE_SENDER_SEND_FAILED" : "HPREVIEW_COOKIE_SENDER_SENT")); }
    catch { stop("HPREVIEW_COOKIE_SENDER_SEND_FAILED"); }
  };
  child.once("message", receive);
  child.once("error", () => stop("HPREVIEW_COOKIE_SENDER_CHILD_ERROR"));
  child.once("exit", () => stop("HPREVIEW_COOKIE_SENDER_CHILD_EXIT"));
  child.once("disconnect", () => stop("HPREVIEW_COOKIE_SENDER_DISCONNECTED"));
  timer = setTimeout(() => stop("HPREVIEW_COOKIE_SENDER_DEADLINE"),
    requestDeadlineMs === null ? timeoutMs : Math.max(0, requestDeadlineMs - now()));
  timer.unref?.();
  return () => stop("HPREVIEW_COOKIE_SENDER_REVOKED");
}

export function receivePreviewCookieInput({ runId, phase, grantId = null, signal, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    // Both sealed processes use the same host monotonic clock. The parent
    // rechecks this deadline after its synchronous guards, not just on a timer.
    const factsDeadline = phase === "preflight" ? process.hrtime.bigint() + BigInt(timeoutMs) * 1_000_000n : null;
    let timer;
    let closed = false;
    const finish = (value, code) => {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      process.removeListener("message", receive);
      process.removeListener("disconnect", disconnected);
      signal?.removeEventListener("abort", aborted);
      if (value == null) reject(Object.assign(new Error("H-PREVIEW Cookie handoff refused"), { code }));
      else resolve(value);
    };
    const disconnected = () => finish(null, "HPREVIEW_COOKIE_RECEIVER_DISCONNECTED");
    const aborted = () => finish(null, "HPREVIEW_COOKIE_RECEIVER_ABORTED");
    const receive = message => {
      if (factsDeadline !== null && process.hrtime.bigint() >= factsDeadline) {
        return finish(null, "HPREVIEW_COOKIE_RECEIVER_TIMEOUT");
      }
      const input = message?.input;
      const goodFacts = input?.resolved === true && input.readable === true && input.requiredNamesPresent === true
        && Array.isArray(input.missingRequiredNames) && !input.missingRequiredNames.length
        && Number.isSafeInteger(input.usableCookieCount) && input.usableCookieCount > 0
        && /^[a-f0-9]{64}$/.test(input.allowedNameSetSha256) && input.failureCode === null
        && Object.keys(input).length === 7;
      const valid = phase === "preflight" ? goodFacts : validPreviewCookies(input)
        && Buffer.byteLength(JSON.stringify(input)) <= PREVIEW_INPUT_LIMIT;
      finish(message?.type === "hpreview-cookie-response" && message.runId === runId
        && message.phase === phase && message.grantId === grantId && valid ? input : null,
      "HPREVIEW_COOKIE_RECEIVER_RESPONSE_INVALID");
    };
    if (signal?.aborted) return aborted();
    if (!process.connected || !runId) return disconnected();
    process.once("message", receive);
    process.once("disconnect", disconnected);
    signal?.addEventListener("abort", aborted, { once: true });
    timer = setTimeout(() => finish(null, "HPREVIEW_COOKIE_RECEIVER_TIMEOUT"), timeoutMs);
    const sendFailed = () => finish(null, "HPREVIEW_COOKIE_RECEIVER_REQUEST_FAILED");
    try { process.send({ type: "hpreview-cookie-request", runId, phase, grantId,
      ...(factsDeadline === null ? {} : { factsDeadlineNs: String(factsDeadline) }) }, error => { if (error) sendFailed(); }); }
    catch { sendFailed(); }
  });
}

/**
 * The product paths an owned session needs.
 *
 * They are the PRODUCT's own roots, resolved explicitly. Nothing is guessed
 * and nothing is created inside the historical evidence tree.
 */
export function resolveOwnedProductPaths({ environment = process.env, repositoryRoot = repoRoot } = {}) {
  const managedTools = environment.NAVIA_MEDIA_TOOL_ROOT
    ? path.resolve(environment.NAVIA_MEDIA_TOOL_ROOT)
    : path.join(repositoryRoot, ".navia/managed-tools");
  const asrRoot = environment.NAVIA_ASR_ROOT
    ? path.resolve(environment.NAVIA_ASR_ROOT)
    : path.join(repositoryRoot, ".navia/asr");
  const extensionRoot = environment.NAVIA_WP_B_EXTENSION_ROOT
    ? path.resolve(environment.NAVIA_WP_B_EXTENSION_ROOT)
    : path.join(repositoryRoot, "apps/chrome-extension/chrome-mv3-unpacked");
  const visionProviderSourceDb = environment.NAVIA_WP_B_VISION_PROVIDER_DB
    ? path.resolve(environment.NAVIA_WP_B_VISION_PROVIDER_DB)
    : path.join(repositoryRoot, ".navia/navia.sqlite3");
  return { managedTools, asrRoot, extensionRoot, visionProviderSourceDb };
}
