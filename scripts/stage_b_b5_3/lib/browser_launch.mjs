// The BROWSER OWNER of the B-6 acceptance harness.
//
// ONE owner for the selected executable, the transport class, the path
// representation, the required adapters, the constructed argv, the owned
// launch, the phase state machine and the redacted identity.
//
// The Windows transport DELEGATES to the production owner
// (`v3WpBVisibleSession.launchOwnedChrome`): the owned spawn, the dynamic
// DevToolsActivePort discovery, the CDP connection and the owned tree
// cleanup are the PRODUCT's state machine, not a second copy of it. The
// extension verification is COMPOSED after that owner returns.
//
// The transport is chosen from EXPLICIT platform facts, never by
// trial-and-error fallback:
//
//   * a Windows `.exe` on a WSL-mounted drive uses the owned CDP transport;
//   * a Linux executable uses Playwright's own persistent-context transport.
//
// A CONFIGURED executable is never silently replaced by another browser.
//
// Nothing here launches a browser, reads a Cookie, starts a Runtime or calls
// a Provider. The plan is a pure resolution; the launch is an explicit call.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

import { ownedChromeHelpers } from "./owned_session.mjs";

/** The supported transport classes. */
export const BROWSER_TRANSPORT = Object.freeze({
  /** A Windows `.exe` driven over a private CDP endpoint from WSL. */
  WINDOWS_CDP: "windows_cdp",
  /** A Linux executable driven by Playwright's persistent context. */
  LINUX_PLAYWRIGHT: "linux_playwright",
});

/** The sealed, privacy-safe browser transport authority carried by candidates. */
export const BROWSER_AUTHORITY_SCHEMA = "v3-5.10-b6-browser-transport-authority/v1";
export const BROWSER_AUTHORITY_ENV = "NAVIA_B6_BROWSER_TRANSPORT_AUTHORITY";

/**
 * The stable harness codes of the browser plane.
 *
 * A browser transport or startup failure is NOT a generic runner failure: it
 * has its own allowlisted code, and no raw stderr, absolute path or Chrome
 * command line ever reaches a receipt or a public payload.
 */
export const BROWSER_FAILURE = Object.freeze({
  UNSUPPORTED_EXECUTABLE: "B6_BROWSER_TRANSPORT_UNSUPPORTED",
  PATH_CONVERSION: "B6_BROWSER_PATH_CONVERSION_FAILED",
  ADAPTER_MISSING: "B6_BROWSER_ADAPTER_MISSING",
  EXECUTABLE_MISMATCH: "B6_BROWSER_EXECUTABLE_MISMATCH",
  STARTUP_FAILED: "B6_BROWSER_STARTUP_FAILED",
  CDP_UNREACHABLE: "B6_BROWSER_CDP_UNREACHABLE",
  EXTENSION_LOAD_FAILED: "B6_BROWSER_EXTENSION_LOAD_FAILED",
  CONTEXT_SHAPE_INVALID: "B6_BROWSER_CONTEXT_SHAPE_INVALID",
  MUTE_NOT_PLANNED: "B6_BROWSER_MUTE_NOT_PLANNED",
  MUTE_NOT_VERIFIED: "B6_BROWSER_MUTE_NOT_VERIFIED",
  WINDOW_NOT_ESTABLISHED: "B6_BROWSER_WINDOW_NOT_ESTABLISHED",
  SCRATCH_MISSING: "B6_BROWSER_SCRATCH_MISSING",
  SCRATCH_DRIFTED: "B6_BROWSER_SCRATCH_DRIFTED",
  AUTHORITY_MISSING: "B6_BROWSER_AUTHORITY_MISSING",
  AUTHORITY_INVALID: "B6_BROWSER_AUTHORITY_INVALID",
  AUTHORITY_DRIFTED: "B6_BROWSER_AUTHORITY_DRIFTED",
  EXTENSION_ROOT_INVALID: "B6_BROWSER_EXTENSION_ROOT_INVALID",
  CLEANUP_FAILED: "B6_BROWSER_CLEANUP_FAILED",
});

/** The browser-plane codes are part of the publishable vocabulary. */
export const BROWSER_FAILURE_CODES = Object.freeze(Object.values(BROWSER_FAILURE));

/**
 * The PHASES of the browser plane.
 *
 * The phase is the state machine: every failure transition maps DIRECTLY to
 * an allowlisted code. The phase is never inferred from an English
 * exception message and never from a boolean that is cleared after the
 * launch.
 */
export const BROWSER_PHASE = Object.freeze({
  PLANNED: "planned",
  ATTEMPTED: "attempted",
  TRANSPORT_ESTABLISHED: "transport-established",
  EXTENSION_VERIFIED: "extension-verified",
  NATIVE_CONTEXT_READY: "native-context-ready",
  CLOSED: "closed",
});

/** The stable code of a failure at each phase. */
export const BROWSER_PHASE_CODE = Object.freeze({
  [BROWSER_PHASE.PLANNED]: BROWSER_FAILURE.STARTUP_FAILED,
  [BROWSER_PHASE.ATTEMPTED]: BROWSER_FAILURE.STARTUP_FAILED,
  [BROWSER_PHASE.TRANSPORT_ESTABLISHED]: BROWSER_FAILURE.CDP_UNREACHABLE,
  [BROWSER_PHASE.EXTENSION_VERIFIED]: BROWSER_FAILURE.EXTENSION_LOAD_FAILED,
  [BROWSER_PHASE.NATIVE_CONTEXT_READY]: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID,
  [BROWSER_PHASE.CLOSED]: BROWSER_FAILURE.CLEANUP_FAILED,
});

/**
 * The browser phase state of ONE source.
 *
 * The state is explicit and monotonic: a phase is never cleared.
 */
export function createBrowserPhaseState() {
  let phase = BROWSER_PHASE.PLANNED;
  let failureCode = null;
  return {
    get phase() {
      return phase;
    },
    get failureCode() {
      return failureCode;
    },
    /** Advance to a phase. A backwards transition is refused. */
    advance(next) {
      const order = Object.values(BROWSER_PHASE);
      if (!order.includes(next)) return false;
      if (order.indexOf(next) <= order.indexOf(phase)) return false;
      phase = next;
      return true;
    },
    /** Record the stable code of a failure at the CURRENT phase. */
    fail(code = null) {
      failureCode = code ?? BROWSER_PHASE_CODE[phase] ?? BROWSER_FAILURE.STARTUP_FAILED;
      return failureCode;
    },
    /** The facts of the state. */
    facts() {
      return { phase, failureCode };
    },
  };
}

const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");

/**
 * TRUE when a converted path is a LOCAL Windows drive path.
 *
 * A UNC path (the conversion of a WSL-native directory) cannot carry a
 * Chrome profile or an unpacked extension.
 */
export function isWindowsDrivePath(value) {
  return typeof value === "string" && /^[A-Za-z]:\//.test(value.replaceAll("\\", "/"));
}

/**
 * The identity of the selected executable.
 *
 * It is a digest and an enum. It is NEVER an absolute path and NEVER a
 * command line.
 */
export function executableIdentity(executable) {
  if (typeof executable !== "string" || !executable) {
    return { source: "playwright_chromium", configured: false, sha256: null, basename: null, present: null };
  }
  return {
    source: "configured",
    configured: true,
    sha256: sha256(executable),
    basename: path.basename(executable),
    present: fs.existsSync(executable),
  };
}

/**
 * The transport class of an executable, from EXPLICIT facts.
 *
 * @returns {{ok: boolean, code: string|null, transportClass: string|null, reason: string}}
 */
export function classifyBrowserTransport({ executable = null, platform = process.platform } = {}) {
  if (typeof executable === "string" && executable) {
    const isWindowsExecutable = /\.exe$/i.test(executable);
    const onWslMountedPath = /^(\/mnt\/[a-z]\/)/i.test(executable);
    if (isWindowsExecutable) {
      if (platform !== "linux") {
        return {
          ok: false,
          code: BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE,
          transportClass: null,
          reason: "a windows executable is only supported on a WSL-mounted linux host",
        };
      }
      if (!onWslMountedPath) {
        return {
          ok: false,
          code: BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE,
          transportClass: null,
          reason: "a windows executable must live on a WSL-mounted path",
        };
      }
      return {
        ok: true,
        code: null,
        transportClass: BROWSER_TRANSPORT.WINDOWS_CDP,
        reason: "a windows executable on a WSL-mounted path uses the owned CDP transport",
      };
    }
    if (platform !== "linux") {
      return {
        ok: false,
        code: BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE,
        transportClass: null,
        reason: "only a linux host carries a supported browser transport",
      };
    }
    return {
      ok: true,
      code: null,
      transportClass: BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
      reason: "a linux executable uses the Playwright persistent-context transport",
    };
  }
  if (platform !== "linux") {
    return {
      ok: false,
      code: BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE,
      transportClass: null,
      reason: "only a linux host carries a supported browser transport",
    };
  }
  return {
    ok: true,
    code: null,
    transportClass: BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
    reason: "the harness Playwright Chromium uses its own persistent-context transport",
  };
}

const BROWSER_AUTHORITY_KEYS = Object.freeze([
  "schemaVersion",
  "transportClass",
  "platformClass",
  "configured",
  "executable",
  "scratchRequired",
  "digest",
]);
const BROWSER_AUTHORITY_EXECUTABLE_KEYS = Object.freeze([
  "source",
  "configured",
  "sha256",
  "basename",
  "present",
]);

const exactKeys = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && JSON.stringify(Object.keys(value).sort()) === JSON.stringify([...keys].sort());

const authorityDigest = (authority) => sha256(JSON.stringify({
  schemaVersion: authority.schemaVersion,
  transportClass: authority.transportClass,
  platformClass: authority.platformClass,
  configured: authority.configured,
  executable: authority.executable,
  scratchRequired: authority.scratchRequired,
}));

/**
 * Resolve the ONE pure transport authority used by preparation and children.
 * The returned object is safe to persist: it contains no executable path.
 */
export function resolveBrowserTransportAuthority({
  environment = process.env,
  platform = process.platform,
} = {}) {
  const configuredExecutable = typeof environment.NAVIA_BROWSER_EXECUTABLE === "string"
    && environment.NAVIA_BROWSER_EXECUTABLE.trim().length > 0
    ? environment.NAVIA_BROWSER_EXECUTABLE.trim()
    : null;
  const classification = classifyBrowserTransport({ executable: configuredExecutable, platform });
  if (!classification.ok) {
    return { ok: false, codes: [classification.code], authority: null };
  }
  const executable = executableIdentity(configuredExecutable);
  const base = {
    schemaVersion: BROWSER_AUTHORITY_SCHEMA,
    transportClass: classification.transportClass,
    platformClass: platform === "linux" ? "linux" : "unsupported",
    configured: configuredExecutable !== null,
    executable,
    scratchRequired: classification.transportClass === BROWSER_TRANSPORT.WINDOWS_CDP,
  };
  const authority = { ...base, digest: authorityDigest(base) };
  return { ok: true, codes: [], authority };
}

/** Validate the exact shape and internal semantics of a prepared authority. */
export function browserTransportAuthorityDefects(authority) {
  const codes = [];
  if (!exactKeys(authority, BROWSER_AUTHORITY_KEYS)
    || !exactKeys(authority?.executable, BROWSER_AUTHORITY_EXECUTABLE_KEYS)) {
    return { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_INVALID] };
  }
  if (authority.schemaVersion !== BROWSER_AUTHORITY_SCHEMA
    || !Object.values(BROWSER_TRANSPORT).includes(authority.transportClass)
    || authority.platformClass !== "linux"
    || typeof authority.configured !== "boolean"
    || typeof authority.scratchRequired !== "boolean"
    || authority.scratchRequired !== (authority.transportClass === BROWSER_TRANSPORT.WINDOWS_CDP)
    || authority.configured !== authority.executable.configured
    || !["configured", "playwright_chromium"].includes(authority.executable.source)
    || authority.executable.source !== (authority.configured ? "configured" : "playwright_chromium")
    || typeof authority.executable.configured !== "boolean"
    || ![true, false, null].includes(authority.executable.present)
    || (authority.configured === false
      && (authority.executable.sha256 !== null
        || authority.executable.basename !== null
        || authority.executable.present !== null))
    || (authority.configured === true && authority.executable.basename === null)
    || (authority.executable.sha256 !== null
      && !/^[0-9a-f]{64}$/.test(String(authority.executable.sha256)))
    || (authority.executable.basename !== null
      && (typeof authority.executable.basename !== "string"
        || authority.executable.basename.includes("/")
        || authority.executable.basename.includes("\\")))
    || !/^[0-9a-f]{64}$/.test(String(authority.digest ?? ""))
    || authority.digest !== authorityDigest(authority)) {
    codes.push(BROWSER_FAILURE.AUTHORITY_INVALID);
  }
  return { ok: codes.length === 0, codes };
}

/**
 * Read the prepared authority and compare it with this process's effective
 * explicit browser inputs. This must run before any external boundary.
 */
export function verifyBrowserTransportAuthority({
  environment = process.env,
  platform = process.platform,
} = {}) {
  const raw = environment[BROWSER_AUTHORITY_ENV];
  if (typeof raw !== "string" || raw.length === 0) {
    return { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_MISSING], authority: null };
  }
  let authority = null;
  try {
    authority = JSON.parse(raw);
  } catch {
    return { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_INVALID], authority: null };
  }
  const defects = browserTransportAuthorityDefects(authority);
  if (!defects.ok) return { ok: false, codes: defects.codes, authority: null };
  const local = resolveBrowserTransportAuthority({ environment, platform });
  if (!local.ok) return { ok: false, codes: local.codes, authority: null };
  if (JSON.stringify(authority) !== JSON.stringify(local.authority)) {
    return { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_DRIFTED], authority: null };
  }
  return { ok: true, codes: [], authority };
}

/** Serialize the exact safe authority for one sealed child environment. */
export function serializeBrowserTransportAuthority(authority) {
  const defects = browserTransportAuthorityDefects(authority);
  if (!defects.ok) return null;
  return JSON.stringify(authority);
}

/** Privacy-safe persisted projection. It binds the authority without a filename. */
export function publicBrowserTransportAuthority(authority) {
  const defects = browserTransportAuthorityDefects(authority);
  if (!defects.ok) return null;
  return {
    schemaVersion: authority.schemaVersion,
    transportClass: authority.transportClass,
    platformClass: authority.platformClass,
    configured: authority.configured,
    executableSha256: authority.executable.sha256,
    executablePresent: authority.executable.present,
    scratchRequired: authority.scratchRequired,
    digest: authority.digest,
  };
}

const PUBLIC_BROWSER_AUTHORITY_KEYS = Object.freeze([
  "schemaVersion",
  "transportClass",
  "platformClass",
  "configured",
  "executableSha256",
  "executablePresent",
  "scratchRequired",
  "digest",
]);

/** Validate the exact privacy-safe authority embedded in public candidate locks. */
export function publicBrowserTransportAuthorityDefects(authority) {
  if (!exactKeys(authority, PUBLIC_BROWSER_AUTHORITY_KEYS)) {
    return { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_INVALID] };
  }
  const invalid = authority.schemaVersion !== BROWSER_AUTHORITY_SCHEMA
    || !Object.values(BROWSER_TRANSPORT).includes(authority.transportClass)
    || authority.platformClass !== "linux"
    || typeof authority.configured !== "boolean"
    || typeof authority.scratchRequired !== "boolean"
    || authority.scratchRequired !== (authority.transportClass === BROWSER_TRANSPORT.WINDOWS_CDP)
    || !/^[0-9a-f]{64}$/.test(String(authority.digest ?? ""))
    || (authority.executableSha256 !== null
      && !/^[0-9a-f]{64}$/.test(String(authority.executableSha256)))
    || ![true, false, null].includes(authority.executablePresent)
    || (authority.configured
      ? authority.executableSha256 === null || typeof authority.executablePresent !== "boolean"
      : authority.executableSha256 !== null || authority.executablePresent !== null);
  return { ok: !invalid, codes: invalid ? [BROWSER_FAILURE.AUTHORITY_INVALID] : [] };
}

/**
 * The required adapter methods of every transport.
 */
const REQUIRED_ADAPTERS = Object.freeze({
  [BROWSER_TRANSPORT.WINDOWS_CDP]: Object.freeze({
    process: ["spawnBrowser", "terminateBrowserTree"],
    browser: ["connectOverCDP"],
    context: ["create"],
    fetch: [],
    readDevToolsActivePort: [],
  }),
  [BROWSER_TRANSPORT.LINUX_PLAYWRIGHT]: Object.freeze({
    chromium: ["launchPersistentContext"],
  }),
});

/**
 * The missing adapters of a transport.
 *
 * @returns {string[]} the missing adapter paths (never a value)
 */
export function missingAdapters(transportClass, adapters) {
  const required = REQUIRED_ADAPTERS[transportClass];
  if (!required) return ["transport"];
  const missing = [];
  for (const [group, methods] of Object.entries(required)) {
    const holder = adapters?.[group] ?? null;
    if (!holder) {
      missing.push(group);
      continue;
    }
    for (const method of methods) {
      if (typeof holder[method] !== "function") missing.push(`${group}.${method}`);
    }
  }
  return missing;
}

/**
 * Resolve the browser launch plan.
 *
 * The resolution is pure: it reads the environment, classifies the
 * transport, binds the official browser scratch, converts the paths when the
 * transport needs it, builds the argv and records the redacted identity. It
 * NEVER launches a process.
 *
 * @returns {{ok: boolean, codes: string[], plan: object|null, identity: object|null, reason: string|null}}
 */
export function resolveBrowserLaunchPlan({
  environment = process.env,
  platform = process.platform,
  repositoryRoot = null,
  chromium = null,
  profileDir = null,
  extensionRoot = null,
  browserScratch = null,
  headless = false,
  adapters = null,
  buildArgs = null,
  toWindowsPath = null,
} = {}) {
  const configured = typeof environment.NAVIA_BROWSER_EXECUTABLE === "string"
    && environment.NAVIA_BROWSER_EXECUTABLE.trim().length > 0
    ? environment.NAVIA_BROWSER_EXECUTABLE.trim()
    : null;
  const identity = executableIdentity(configured);
  const classification = classifyBrowserTransport({ executable: configured, platform });
  if (!classification.ok) {
    return {
      ok: false,
      codes: [classification.code],
      plan: null,
      identity: { ...identity, transportClass: null },
      reason: classification.reason,
    };
  }
  const transportClass = classification.transportClass;

  if (transportClass === BROWSER_TRANSPORT.WINDOWS_CDP) {
    if (!configured) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE],
        plan: null,
        identity: { ...identity, transportClass: null },
        reason: "the windows cdp transport requires an explicitly configured executable",
      };
    }
    if (identity.present !== true) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.EXECUTABLE_MISMATCH],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the configured executable is not present",
      };
    }
    // The OFFICIAL browser scratch is mandatory for the Windows transport:
    // the profile and the fixture live under a Windows-local, ACL-restricted,
    // run-bound root and never under the private or the evidence root.
    if (!browserScratch || !browserScratch.root || !browserScratch.profileDir || !browserScratch.fixtureDir) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.SCRATCH_MISSING],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the windows cdp transport requires the prepared browser scratch",
      };
    }
    const missing = missingAdapters(transportClass, adapters);
    if (missing.length > 0) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.ADAPTER_MISSING],
        plan: null,
        identity: { ...identity, transportClass },
        reason: `the required adapters are absent: ${missing.join(",")}`,
      };
    }
    // The EXTENSION ROOT is the REAL, EXTANT fixture: the directory that
    // holds the generated fixture carries no manifest of its own and may
    // never be loaded as an extension. It must live inside the scratch.
    const ownedExtensionRoot = extensionRoot ?? browserScratch.fixtureDir;
    if (!ownedExtensionRoot || !String(ownedExtensionRoot).startsWith(browserScratch.fixtureDir)) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.EXTENSION_ROOT_INVALID],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the extension root does not live inside the owned browser scratch",
      };
    }
    // The WINDOWS path representation. The conversion is owned by the
    // production helper; its failure is a stable code and never a message.
    let browserProfileDir = null;
    let windowsExtensionRoot = null;
    try {
      browserProfileDir = toWindowsPath ? toWindowsPath(browserScratch.profileDir) : null;
      windowsExtensionRoot = toWindowsPath ? toWindowsPath(ownedExtensionRoot) : null;
    } catch {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.PATH_CONVERSION],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the owned paths could not be converted for the windows host",
      };
    }
    if (!browserProfileDir || !windowsExtensionRoot) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.PATH_CONVERSION],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the owned paths could not be converted for the windows host",
      };
    }
    // The Windows host needs a LOCAL drive path. A UNC path (the conversion
    // of a WSL-native directory) cannot carry a Chrome profile or an
    // unpacked extension, so it is refused here rather than at the launch.
    if (!isWindowsDrivePath(browserProfileDir) || !isWindowsDrivePath(windowsExtensionRoot)) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.PATH_CONVERSION],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the owned paths do not resolve to a local windows drive path",
      };
    }
    const argv = buildArgs
      ? buildArgs({ cdpPort: 0, profileDir: browserProfileDir, extensionRoot: null, headless })
      : [];
    if (!argv.includes("--mute-audio")) {
      return {
        ok: false,
        codes: [BROWSER_FAILURE.MUTE_NOT_PLANNED],
        plan: null,
        identity: { ...identity, transportClass },
        reason: "the constructed launch plan does not carry --mute-audio",
      };
    }
    return {
      ok: true,
      codes: [],
      reason: null,
      identity: {
        ...identity,
        transportClass,
        pathRepresentation: "windows",
        adapters: ["process", "browser", "context"],
        argvSha256: sha256(argv.join(" ")),
        muteInPlan: true,
        cdpPortClass: "private_dynamic",
        browserScratchDigest: browserScratch.identityDigest ?? null,
      },
      plan: {
        transportClass,
        executable: configured,
        // The PRODUCTION owner's plan shape.
        browserExecutable: configured,
        profileDir: browserScratch.profileDir,
        browserProfileDir,
        extensionRoot: ownedExtensionRoot,
        windowsExtensionRoot,
        browserScratch,
        headless,
        // The dynamic endpoint: port zero is NEVER polled with a fixed port.
        cdpPort: 0,
        dynamicCdp: true,
        environment: { ...environment },
        argv,
        adapters,
      },
    };
  }

  // The Linux Playwright transport.
  const missing = missingAdapters(transportClass, { chromium });
  if (missing.length > 0) {
    return {
      ok: false,
      codes: [BROWSER_FAILURE.ADAPTER_MISSING],
      plan: null,
      identity: { ...identity, transportClass },
      reason: `the required adapters are absent: ${missing.join(",")}`,
    };
  }
  const argv = [
    "--mute-audio",
    "--disable-features=DisableLoadExtensionCommandLineSwitch",
    "--enable-unsafe-extension-debugging",
    "--autoplay-policy=no-user-gesture-required",
    ...(extensionRoot ? [`--disable-extensions-except=${extensionRoot}`, `--load-extension=${extensionRoot}`] : []),
  ];
  if (!argv.includes("--mute-audio")) {
    return {
      ok: false,
      codes: [BROWSER_FAILURE.MUTE_NOT_PLANNED],
      plan: null,
      identity: { ...identity, transportClass },
      reason: "the constructed launch plan does not carry --mute-audio",
    };
  }
  return {
    ok: true,
    codes: [],
    reason: null,
    identity: {
      ...identity,
      transportClass,
      pathRepresentation: "posix",
      adapters: ["chromium"],
      argvSha256: sha256(argv.join(" ")),
      muteInPlan: true,
      cdpPortClass: "none",
      browserScratchDigest: null,
    },
    plan: {
      transportClass,
      executable: configured,
      browserExecutable: configured,
      profileDir,
      extensionRoot,
      headless,
      argv,
      chromium,
      launchOptions: {
        headless,
        viewport: { width: 1280, height: 900 },
        ignoreDefaultArgs: ["--disable-extensions"],
        args: argv,
        ...(configured ? { executablePath: configured } : {}),
      },
    },
  };
}

/**
 * The EXACT shape assertions of an established browser handle.
 *
 * The runner uses the NATIVE Playwright context; the extension verification
 * uses the CONTROL wrapper. The two shapes may never be exchanged.
 *
 * @returns {{ok: boolean, codes: string[], missing: string[]}}
 */
export function assertBrowserHandleShape(handle, { transportClass = null } = {}) {
  const missing = [];
  const native = handle?.nativeContext ?? null;
  const control = handle?.controlContext ?? null;
  for (const method of ["pages", "newPage", "on"]) {
    if (typeof native?.[method] !== "function") missing.push(`nativeContext.${method}`);
  }
  if (transportClass === BROWSER_TRANSPORT.WINDOWS_CDP) {
    // The CDP transport verifies the extension through the CONTROL wrapper:
    // the two shapes may never be exchanged.
    for (const method of ["findServiceWorker", "findSidePanelTarget"]) {
      if (typeof control?.[method] !== "function") missing.push(`controlContext.${method}`);
    }
  }
  if (missing.length > 0) {
    return { ok: false, codes: [BROWSER_FAILURE.CONTEXT_SHAPE_INVALID], missing };
  }
  return { ok: true, codes: [], missing: [] };
}

/**
 * Launch the owned browser and return an ADAPTER-NEUTRAL handle.
 *
 * The Windows branch DELEGATES the spawn, the dynamic endpoint discovery,
 * the CDP connection and the tree cleanup to the production owner
 * (`launchOwnedChrome`) and COMPOSES the extension verification after it.
 * The Linux branch uses Playwright's own persistent-context transport.
 */
const startupFailures = new WeakMap();
const linuxStartupCodes = new Set([BROWSER_FAILURE.STARTUP_FAILED, BROWSER_FAILURE.CONTEXT_SHAPE_INVALID]);

export function browserStartupFailureFacts(error) {
  return startupFailures.get(error) ?? null;
}

export function writePreviewBrowserStartupFailure({ privateRoot, runId, registrySha256, order, bvid, error }) {
  const failure = browserStartupFailureFacts(error);
  if (!failure) return false;
  try {
    fs.writeFileSync(path.join(privateRoot, "preview-browser-startup-failure.json"), JSON.stringify({
      schemaVersion: "navia-preview-browser-startup-failure/v1",
      runId, registrySha256, order, bvid, runnerPid: process.pid, failure,
    }), { mode: 0o600, flag: "wx" });
    return true;
  } catch { return false; }
}

export function validBrowserStartupFailureFacts(facts) {
  return facts !== null && typeof facts === "object" && Object.keys(facts).length === 3
    && linuxStartupCodes.has(facts.code)
    && ["not_started", "closed", "unknown"].includes(facts.custody)
    && (facts.cleanupCode === null || (facts.custody === "unknown"
      && facts.cleanupCode === BROWSER_FAILURE.CLEANUP_FAILED))
    && (facts.custody !== "not_started" || facts.code === BROWSER_FAILURE.STARTUP_FAILED);
}

export function browserStartupCustodyClosed(facts) {
  return validBrowserStartupFailureFacts(facts) && ["closed", "not_started"].includes(facts.custody);
}

function linuxStartupRefusal(code, custody, cleanup, cancelled = false) {
  const refusal = browserPlanError(code, "the owned Linux browser did not reach a usable context");
  refusal.cancelled = cancelled;
  refusal.cleanupFailure = cleanup?.failures[0] ?? null;
  startupFailures.set(refusal, Object.freeze({
    code, custody, cleanupCode: cleanup?.ok === false ? BROWSER_FAILURE.CLEANUP_FAILED : null,
  }));
  return refusal;
}

export async function launchOwnedBrowser({ plan, clock = null, helpers = null, phaseState = null, signal = null }) {
  const owned = helpers ?? ownedChromeHelpers;
  const state = phaseState ?? createBrowserPhaseState();

  if (plan.transportClass === BROWSER_TRANSPORT.WINDOWS_CDP) {
    // The fixed-port polling NEVER receives port zero: a dynamic endpoint is
    // learned from the owned profile's DevToolsActivePort receipt.
    if (plan.dynamicCdp === true && Number(plan.cdpPort) !== 0) {
      throw browserPlanError(BROWSER_FAILURE.CDP_UNREACHABLE, "the dynamic endpoint plan carries a fixed port");
    }
    if (plan.dynamicCdp !== true && Number(plan.cdpPort) === 0) {
      throw browserPlanError(BROWSER_FAILURE.CDP_UNREACHABLE, "the fixed-port plan carries port zero");
    }
    state.advance(BROWSER_PHASE.ATTEMPTED);
    let chrome = null;
    let closed = false;
    try {
      chrome = await owned.launchOwnedChrome({
        plan: {
          browserExecutable: plan.browserExecutable ?? plan.executable,
          profileDir: plan.profileDir,
          browserProfileDir: plan.browserProfileDir ?? plan.profileDir,
          extensionRoot: plan.extensionRoot,
          headless: plan.headless,
          cdpPort: plan.cdpPort,
          dynamicCdp: plan.dynamicCdp,
          environment: plan.environment,
        },
        adapters: plan.adapters,
        clock,
        signal,
      });
      state.advance(BROWSER_PHASE.TRANSPORT_ESTABLISHED);
      if (signal?.aborted) {
        // The LATE acquisition: the handle that arrived after the stop is
        // CLOSED before the refusal and the cleanup failure is RETAINED.
        const cleanup = await closeBrowserHandle(null, chrome);
        closed = true;
        const refusal = browserPlanError(BROWSER_FAILURE.STARTUP_FAILED, "the owned browser was stopped during its startup");
        // The ADMINISTRATIVE nature of the refusal is EXPLICIT: a consumer
        // never reads an administrative stop as a product failure and it
        // never starts a later action because of it.
        refusal.cancelled = true;
        refusal.cleanupFailure = cleanup.ok ? null : (cleanup.failures[0] ?? null);
        throw refusal;
      }
      const handle = {
        transportClass: plan.transportClass,
        phase: state.phase,
        child: chrome.child ?? null,
        pid: chrome.pid ?? null,
        cdpPort: chrome.cdpPort ?? null,
        browser: chrome.browser ?? null,
        browserSession: chrome.browserSession ?? null,
        // The CONTROL wrapper: the product adapter used by the extension
        // verification.
        controlContext: chrome.context ?? null,
        // The NATIVE Playwright context: the one the runner drives.
        nativeContext: chrome.context?.context ?? null,
        extensionId: null,
        established: true,
        closed: false,
      };
      // The EXACT shapes are asserted BEFORE anything uses them: the runner
      // drives the native context and the extension verification drives the
      // control wrapper. The two may never be exchanged.
      const shape = assertBrowserHandleShape(handle, { transportClass: plan.transportClass });
      if (!shape.ok) {
        const cleanup = await closeBrowserHandle(handle, chrome);
        closed = true;
        const refusal = browserPlanError(BROWSER_FAILURE.CONTEXT_SHAPE_INVALID, "the established browser context shape is invalid");
        refusal.cleanupFailure = cleanup.ok ? null : (cleanup.failures[0] ?? null);
        throw refusal;
      }
      let extension = null;
      try {
        extension = await owned.loadAndVerifyExtension({
          browserSession: chrome.browserSession,
          extensionRoot: plan.windowsExtensionRoot ?? plan.extensionRoot,
          context: chrome.context,
          clock,
          requireSidePanel: false,
          signal,
        });
      } catch {
        // The extension verification is its OWN step: its failure never
        // collapses into the transport code.
        const cleanup = await closeBrowserHandle(handle, chrome);
        closed = true;
        const refusal = browserPlanError(BROWSER_FAILURE.EXTENSION_LOAD_FAILED, "the owned extension could not be loaded");
        refusal.cleanupFailure = cleanup.ok ? null : (cleanup.failures[0] ?? null);
        throw refusal;
      }
      handle.extensionId = extension?.extensionId ?? null;
      state.advance(BROWSER_PHASE.EXTENSION_VERIFIED);
      if (signal?.aborted) {
        // The RECHECK after the extension acquisition: the owned tree is
        // closed and the cleanup failure is retained.
        const cleanup = await closeBrowserHandle(handle, chrome);
        closed = true;
        const refusal = browserPlanError(BROWSER_FAILURE.EXTENSION_LOAD_FAILED, "the owned browser was stopped during its extension verification");
        // The ADMINISTRATIVE nature of the refusal is EXPLICIT.
        refusal.cancelled = true;
        refusal.cleanupFailure = cleanup.ok ? null : (cleanup.failures[0] ?? null);
        throw refusal;
      }
      state.advance(BROWSER_PHASE.NATIVE_CONTEXT_READY);
      // The ONE shared AWAITED close: the concurrent callers await the
      // SAME promise and the owned tree is never closed twice.
      let closePromise = null;
      handle.close = () => {
        if (!closePromise) {
          closePromise = (async () => {
            handle.closed = true;
            handle.phase = BROWSER_PHASE.CLOSED;
            const cleanup = await closeBrowserHandle(handle, chrome);
            // The cleanup failure is RETAINED on the handle: it is never
            // swallowed into a successful close.
            handle.cleanupFailure = cleanup.ok ? null : (cleanup.failures[0] ?? null);
            return cleanup;
          })();
        }
        return closePromise;
      };
      return handle;
    } catch (error) {
      // The owned tree is terminated EXACTLY once, whatever failed.
      if (chrome && !closed) {
        // The STARTUP CLEANUP FACTS travel with the rejection: a consumer
        // never infers the cleanup of a browser that never returned a
        // handle.
        const cleanup = await closeBrowserHandle(null, chrome);
        if (!cleanup.ok && error && typeof error === "object") {
          try {
            error.cleanupFailure = cleanup.failures[0] ?? null;
            error.cleanupFailures = cleanup.failures;
          } catch { /* a frozen error keeps its identity */ }
        }
      }
      throw error;
    }
  }

  if (signal?.aborted) throw linuxStartupRefusal(BROWSER_FAILURE.STARTUP_FAILED, "not_started", null, true);
  state.advance(BROWSER_PHASE.ATTEMPTED);
  // The Linux persistent-context startup RETAINS its promise: the owner
  // never races away from a live producer and a LATE result is closed
  // before the refusal.
  let context;
  try {
    context = await plan.chromium.launchPersistentContext(plan.profileDir, plan.launchOptions);
  } catch {
    // A Playwright rejection does not attest that its process or cleanup has terminated.
    throw linuxStartupRefusal(BROWSER_FAILURE.STARTUP_FAILED, "unknown", null, signal?.aborted === true);
  }
  let closePromise;
  const closeContext = () => closePromise ??= (async () => {
    try {
      if (typeof context?.close !== "function") throw new Error("the context has no close operation");
      await context.close();
      return { ok: true, failures: [] };
    } catch (error) {
      return { ok: false, failures: [String(error?.message ?? error) || "owned context close failed"] };
    }
  })();
  state.advance(BROWSER_PHASE.TRANSPORT_ESTABLISHED);
  state.advance(BROWSER_PHASE.EXTENSION_VERIFIED);
  const handle = {
    transportClass: plan.transportClass,
    phase: state.phase,
    child: null,
    pid: null,
    cdpPort: null,
    browser: null,
    browserSession: null,
    // On the persistent-context transport the native context IS the context.
    controlContext: context,
    nativeContext: context,
    extensionId: null,
    established: true,
    closed: false,
  };
  const cancelled = signal?.aborted === true;
  let shapeOk = false;
  if (!cancelled) {
    try {
      shapeOk = typeof context?.close === "function"
        && assertBrowserHandleShape(handle, { transportClass: plan.transportClass }).ok;
    } catch { /* A throwing shape accessor is also an unusable acquired context. */ }
  }
  if (cancelled || !shapeOk) {
    const cleanup = await closeContext();
    throw linuxStartupRefusal(cancelled ? BROWSER_FAILURE.STARTUP_FAILED : BROWSER_FAILURE.CONTEXT_SHAPE_INVALID,
      cleanup.ok ? "closed" : "unknown", cleanup, cancelled);
  }
  state.advance(BROWSER_PHASE.NATIVE_CONTEXT_READY);
  handle.close = async () => {
    // The ONE shared AWAITED close of the Linux transport.
    if (!handle.closePromise) {
      handle.closePromise = (async () => {
        handle.closed = true;
        handle.phase = BROWSER_PHASE.CLOSED;
        const cleanup = await closeContext();
        // The Linux late cleanup failure is PROPAGATED on the handle.
        handle.cleanupFailure = cleanup.failures[0] ?? null;
        return cleanup;
      })();
    }
    return handle.closePromise;
  };
  return handle;
}

/**
 * The owned cleanup of an established handle.
 *
 * It is IDEMPOTENT and it never touches an unrelated process.
 */
async function closeBrowserHandle(handle, chrome) {
  const failures = [];
  // The ONE close of the acquired browser belongs to the chrome owner: the
  // browser is never closed twice and the acquired connection is never
  // left behind.
  try {
    await chrome?.close?.();
  } catch (error) {
    failures.push(String(error?.message ?? error));
  }
  for (const failure of chrome?.cleanupFailures ?? []) {
    if (!failures.includes(failure)) failures.push(failure);
  }
  return { ok: failures.length === 0, failures };
}

/** A browser failure that already carries its stable code. */
export function browserPlanError(code, detail) {
  const error = new Error(detail);
  error.code = code;
  return error;
}

/**
 * The stable code of a browser failure.
 *
 * The PHASE decides the code; the message is never parsed. A failure without
 * a phase falls back to the startup code.
 */
export function classifyBrowserFailure(error, { phase = null } = {}) {
  if (error?.code && Object.values(BROWSER_FAILURE).includes(error.code)) {
    return { code: error.code, detail: "the browser plane refused the launch" };
  }
  // The PRODUCTION owner marks the STAGE of its own failure: the stage is
  // the code, never the English message.
  const stage = typeof error?.browserStage === "string" ? error.browserStage : null;
  if (stage === "endpoint" || stage === "cdp" || stage === "connect") {
    return { code: BROWSER_FAILURE.CDP_UNREACHABLE, detail: "the owned browser did not expose its CDP endpoint" };
  }
  if (stage === "context") {
    return { code: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID, detail: "the established browser context shape is invalid" };
  }
  const phaseCode = phase ? BROWSER_PHASE_CODE[phase] ?? null : null;
  if (phaseCode) return { code: phaseCode, detail: "the browser plane refused the launch" };
  return { code: BROWSER_FAILURE.STARTUP_FAILED, detail: "the owned browser could not be established" };
}

/**
 * The live browser facts of an established handle.
 *
 * The lookup is transport-aware: the Linux transport reads the owned
 * process from /proc, the Windows transport asks the Windows host for the
 * owned process FACTS. Neither ever returns a command line to the caller.
 */
export async function resolveLiveBrowserFacts({
  plan,
  handle = null,
  processLookup = null,
  windowsLookup = null,
} = {}) {
  if (plan?.transportClass === BROWSER_TRANSPORT.WINDOWS_CDP) {
    const facts = windowsLookup ? await windowsLookup(handle) : null;
    const summary = summarizeLiveBrowserFacts({ plan, windowsFacts: facts });
    return {
      cmdline: null,
      argvSha256: null,
      pid: handle?.pid ?? null,
      flags: summary.flags,
      ownedProcessCount: summary.ownedProcessCount,
    };
  }
  const cmdline = processLookup ? (await processLookup()) : null;
  const summary = summarizeLiveBrowserFacts({ plan, cmdline });
  return {
    cmdline: cmdline ?? null,
    argvSha256: summary.argvSha256,
    pid: null,
    flags: summary.flags,
    ownedProcessCount: summary.ownedProcessCount,
  };
}

/**
 * The live browser facts of an established handle.
 *
 * The facts are BOOLEANS and counts. The command line itself never leaves
 * this function.
 */
export function summarizeLiveBrowserFacts({ plan, cmdline = null, windowsFacts = null }) {
  const text = typeof cmdline === "string" ? cmdline : "";
  const flags = windowsFacts
    ? {
      muteAudio: windowsFacts.muteAudioPresent === true,
      loadExtension: windowsFacts.loadExtensionPresent === true,
      disableExtensionsExcept: windowsFacts.disableExtensionsExceptPresent === true,
      userDataDir: windowsFacts.userDataDirPresent === true,
    }
    : {
      muteAudio: text.includes("--mute-audio"),
      loadExtension: text.includes("--load-extension"),
      disableExtensionsExcept: text.includes("--disable-extensions-except"),
      userDataDir: text.includes("--user-data-dir="),
    };
  return {
    transportClass: plan?.transportClass ?? null,
    flags,
    argvSha256: text ? sha256(text) : null,
    ownedProcessCount: windowsFacts?.ownedProcessCount ?? null,
  };
}
