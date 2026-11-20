// The OFFICIAL BROWSER SCRATCH BATCH owner of the B-6 acceptance harness.
//
// ONE batch owner for the private browser state of a candidate.
//
// The preparation creates ONE batch root with EXACTLY six predeclared source
// children and ONE preflight child. Every child is bound to the run id, the
// registry digest, the order and the BVID. The sequencer injects ONLY the
// matching child binding into each source runner, and a source runner may
// delete ONLY its own child. The preparation owner closes the batch root
// after the sequencer exits and on every earlier failure, signal and
// prepare-only path.
//
// The base is an explicit, dedicated, repository-ignored Windows-local
// directory. There is NO drive-root fallback and NO evidence-root fallback.
//
// The FOUR authorities of this owner:
//
//   1. the SHAPE authority: the exact filesystem shape of a batch root and of
//      a child, by lifecycle phase, verified with `lstat`;
//   2. the WINDOWS authority: the ACL and the reparse facts of the child
//      root, the profile directory and the extension directory, inspected
//      SEPARATELY, each on its own canonical drive path;
//   3. the MARKER authority: exact key sets, exact values and a bounded UTC
//      creation window for the batch marker, the child markers and the
//      consumption state;
//   4. the LIFECYCLE authority: an explicit declared -> closing -> consumed
//      state that prevents the recreation or the reuse of a removed child.
//
// The public identity of a batch and of a child is a set of digests and
// enums: never a path, never a profile name and never an ACL string.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";

import {
  buildWindowsChildEnvironment,
  isCanonicalWindowsDrivePath,
  toWindowsPath,
} from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs";

/** The browser scratch schema version. */
export const BROWSER_SCRATCH_SCHEMA = "v3-5.10-b6-browser-scratch/v3";

/** The stable scratch failure codes. */
export const BROWSER_SCRATCH_FAILURE = Object.freeze({
  MOUNT_INVALID: "B6_BROWSER_SCRATCH_MOUNT_INVALID",
  SYMLINK: "B6_BROWSER_SCRATCH_SYMLINK",
  PERMISSION: "B6_BROWSER_SCRATCH_PERMISSION_INVALID",
  ACL: "B6_BROWSER_SCRATCH_ACL_INVALID",
  REUSED: "B6_BROWSER_SCRATCH_REUSED",
  MISSING: "B6_BROWSER_SCRATCH_MISSING",
  DRIFTED: "B6_BROWSER_SCRATCH_DRIFTED",
  OUTSIDE_EVIDENCE: "B6_BROWSER_SCRATCH_OUTSIDE_EVIDENCE",
  CLEANUP: "B6_BROWSER_SCRATCH_CLEANUP_FAILED",
  UNKNOWN_CHILD: "B6_BROWSER_SCRATCH_UNKNOWN_CHILD",
  CROSS_SOURCE: "B6_BROWSER_SCRATCH_CROSS_SOURCE",
  MARKER: "B6_BROWSER_SCRATCH_MARKER_INVALID",
  SHAPE: "B6_BROWSER_SCRATCH_SHAPE_INVALID",
  PATH_CONVERSION: "B6_BROWSER_SCRATCH_PATH_CONVERSION_FAILED",
  STATE: "B6_BROWSER_SCRATCH_STATE_INVALID",
  CONSUMED: "B6_BROWSER_SCRATCH_ALREADY_CONSUMED",
  TRANSITION: "B6_BROWSER_SCRATCH_TRANSITION_INVALID",
});

/** The browser scratch failure codes are part of the publishable vocabulary. */
export const BROWSER_SCRATCH_FAILURE_CODES = Object.freeze(Object.values(BROWSER_SCRATCH_FAILURE));

/** The environment variable that carries the BATCH root. */
export const BROWSER_SCRATCH_ENV = "NAVIA_B6_BROWSER_SCRATCH";
/** The environment variable that carries the BATCH identity digest. */
export const BROWSER_SCRATCH_IDENTITY_ENV = "NAVIA_B6_BROWSER_SCRATCH_DIGEST";
/** The environment variable that carries the CHILD id of the bound process. */
export const BROWSER_SCRATCH_CHILD_ENV = "NAVIA_B6_BROWSER_SCRATCH_CHILD";
/** The environment variable that carries the explicit BASE root of the batch. */
export const BROWSER_SCRATCH_BASE_ENV = "NAVIA_B6_BROWSER_SCRATCH_BASE";

/** The owner marker file of a batch root and of a child. */
export const BROWSER_SCRATCH_MARKER = ".navia-browser-scratch.json";
/** The consumption state file of a batch root. */
export const BROWSER_SCRATCH_STATE_FILE = ".navia-browser-scratch-state.json";
/** The exclusive lock of a consumption state transition. */
export const BROWSER_SCRATCH_STATE_LOCK = ".navia-browser-scratch-state.lock";
/** The EXACT number of children of a browser scratch batch. */
export const BROWSER_SCRATCH_EXPECTED_CHILDREN = 7;

/** The kinds of child. */
export const BROWSER_SCRATCH_KIND = Object.freeze({
  PREFLIGHT: "preflight",
  SOURCE: "source",
  BATCH: "batch",
});

/** The lifecycle PHASES of the shape authority. */
export const BROWSER_SCRATCH_PHASE = Object.freeze({
  /** Before the fixture is generated: the extension directory is empty. */
  PRE_FIXTURE: "pre_fixture",
  /** After the fixture is generated: the extension directory holds exactly
   *  the declared generated subtree. */
  POST_FIXTURE: "post_fixture",
});

/** The lifecycle STATES of a child. */
export const BROWSER_SCRATCH_STATE = Object.freeze({
  DECLARED: "declared",
  CLOSING: "closing",
  CONSUMED: "consumed",
});

/** The EXACT key set of the batch marker. */
export const BATCH_MARKER_KEYS = Object.freeze([
  "schemaVersion", "runId", "registrySha256", "kind", "order", "bvid",
  "childId", "children", "createdAtUtc",
]);
/** The EXACT key set of a child marker. */
export const CHILD_MARKER_KEYS = Object.freeze([
  "schemaVersion", "runId", "registrySha256", "kind", "order", "bvid",
  "childId", "createdAtUtc",
]);
/** The EXACT key set of a child declaration of the batch marker. */
export const BATCH_CHILD_KEYS = Object.freeze([
  "childId", "kind", "order", "bvid", "pathDigest", "createdAtUtc",
]);
/** The EXACT key set of the consumption state file. */
export const SCRATCH_STATE_KEYS = Object.freeze([
  "schemaVersion", "runId", "registrySha256", "version", "updatedAtUtc", "children",
]);
/** The EXACT key set of a child entry of the consumption state file. */
export const SCRATCH_STATE_CHILD_KEYS = Object.freeze([
  "childId", "kind", "state", "consumedAtUtc",
]);

/** The EXACT entries of a child directory. */
export const BROWSER_SCRATCH_CHILD_ENTRIES = Object.freeze([
  BROWSER_SCRATCH_MARKER, "profile", "extension",
]);

/** The creation window of the markers, in milliseconds. */
export const SCRATCH_MARKER_WINDOW_MS = 60 * 60 * 1000;
/** The tolerated clock skew of the marker timestamps, in milliseconds. */
export const SCRATCH_CLOCK_SKEW_MS = 60 * 1000;

const sha256 = (value) => createHash("sha256").update(String(value)).digest("hex");

/**
 * The STRICT canonical UTC parser.
 *
 * Only the canonical `YYYY-MM-DDTHH:mm:ss.sssZ` representation is accepted
 * and it must round-trip EXACTLY: a calendar rollover, a locale form, a
 * missing millisecond, an offset and a non-canonical representation are all
 * refused. The parser is the ONE owner of the canonical time of a marker.
 *
 * @returns {number|null} the epoch milliseconds, or null
 */
export function parseCanonicalUtc(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.(\d{3})Z$/.exec(value);
  if (!match) return null;
  const ms = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    Number(match[6]),
    Number(match[7]),
  );
  if (!Number.isFinite(ms)) return null;
  // The EXACT round trip: it rejects every calendar rollover and every
  // non-canonical spelling of the same instant.
  try {
    if (new Date(ms).toISOString() !== value) return null;
  } catch {
    return null;
  }
  return ms;
}

/**
 * TRUE when a path is under a WSL-mounted Windows drive.
 *
 * A WSL-native directory converts to a UNC path, and neither a Chrome
 * profile nor an unpacked extension can live on one.
 */
export function isWindowsMountedPath(value) {
  return typeof value === "string" && /^\/mnt\/[a-z]\//i.test(value);
}

/**
 * The public IDENTITY of a batch or of a child.
 *
 * It is digests and enums: never a path, never a profile name and never an
 * ACL string.
 */
export function browserScratchIdentity({
  root,
  profileDir,
  fixtureDir,
  kind = null,
  order = null,
  bvid = null,
  mountKind = null,
  permissionEnforcement = null,
}) {
  return {
    schemaVersion: BROWSER_SCRATCH_SCHEMA,
    rootRef: sha256(root ?? ""),
    profileRef: sha256(profileDir ?? ""),
    fixtureRef: sha256(fixtureDir ?? ""),
    kind: kind ?? null,
    order: order ?? null,
    bvidRef: bvid ? sha256(bvid) : null,
    mountKind: mountKind ?? null,
    permissionEnforcement: permissionEnforcement ?? null,
  };
}

/**
 * The PATH digest of a child.
 *
 * It is a pure function of the three owned paths, so the preparation and the
 * snapshot child compute the SAME value independently: it is the PARITY
 * TOKEN between them.
 */
export function browserScratchPathDigest({ root, profileDir, fixtureDir }) {
  return sha256(JSON.stringify({
    root: sha256(root ?? ""),
    profile: sha256(profileDir ?? ""),
    fixture: sha256(fixtureDir ?? ""),
  }));
}

/**
 * The BATCH digest.
 *
 * It is a pure function of the batch root, so the preparation, the preflight
 * and every source child recompute it independently and compare it with the
 * prepared value: a substituted root is a drift.
 */
export function browserScratchBatchDigest({ root }) {
  return sha256(JSON.stringify({ root: sha256(root ?? "") }));
}

/**
 * The identity digest of an identity.
 */
export function browserScratchIdentityDigest(identity) {
  return sha256(JSON.stringify(identity ?? null));
}

/**
 * The child id of a source child.
 *
 * It is bound to the order and the BVID: the child of another source can
 * never be consumed by this one.
 */
export function browserScratchChildId({ kind, order = null, bvid = null }) {
  if (kind === BROWSER_SCRATCH_KIND.PREFLIGHT) return BROWSER_SCRATCH_KIND.PREFLIGHT;
  const orderText = String(order ?? "").replace(/[^A-Za-z0-9._-]/g, "");
  const bvidText = String(bvid ?? "").replace(/[^A-Za-z0-9._-]/g, "");
  if (!orderText || !bvidText) return "";
  return `source-${orderText}-${bvidText}`;
}

/**
 * TRUE when a path component is a symlink.
 *
 * The WSL side and the Windows side are both checked: a reparse point is a
 * traversal, never a silent redirection.
 */
export function pathHasSymlink(target) {
  let current = path.resolve(target);
  const root = path.parse(current).root;
  for (;;) {
    let stat = null;
    try {
      stat = fs.lstatSync(current);
    } catch {
      return false;
    }
    if (stat.isSymbolicLink()) return true;
    if (current === root) return false;
    const parent = path.dirname(current);
    if (parent === current) return false;
    current = parent;
  }
}

/**
 * The EXACT ACL facts of a Windows path.
 *
 * The default implementation asks the Windows host for the access rules, the
 * owner, the protection flags and the reparse state of a CANONICAL drive
 * path. It returns structured facts or null: never a message and never a
 * path.
 *
 * The path it receives is ALWAYS the converted Windows path: a WSL path
 * would make the Windows host resolve a different directory (or none), and
 * the resulting principal list would carry a null-like entry.
 */
export function defaultAclInspector({ root } = {}) {
  if (!isCanonicalWindowsDrivePath(root)) return null;
  const script = [
    "$ErrorActionPreference='Stop'",
    "$target=$env:NAVIA_B6_SCRATCH_ACL_TARGET",
    "$item=Get-Item -LiteralPath $target -Force",
    "$acl=Get-Acl -LiteralPath $target",
    "$me=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name",
    "$reparse=(($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0)",
    "$protected=$acl.AreAccessRulesProtected",
    "$canonical=$acl.AreAccessRulesCanonical",
    "$entries=@()",
    "foreach($ace in $acl.Access){",
    "  $entries += @{principal=[string]$ace.IdentityReference.Value;type=[string]$ace.AccessControlType;rights=[string]$ace.FileSystemRights;inheritanceFlags=[string]$ace.InheritanceFlags;propagationFlags=[string]$ace.PropagationFlags;isInherited=[bool]$ace.IsInherited}",
    "}",
    "@{owner=[string]$acl.Owner;currentUser=[string]$me;inheritanceProtected=[bool]$protected;canonical=[bool]$canonical;access=$entries;reparse=[bool]$reparse} | ConvertTo-Json -Compress -Depth 6",
  ].join("; ");
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      encoding: "utf8",
      timeout: 20_000,
      // The WSL-to-Windows BRIDGE: the target variable is set AND declared
      // in WSLENV, so the Windows host really receives it. The path never
      // enters the PowerShell source.
      env: buildWindowsChildEnvironment({ target: root }),
    },
  );
  if (result.status !== 0) return null;
  try {
    const parsed = JSON.parse(String(result.stdout).trim());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const list = parsed.access ?? null;
    if (list === null || list === undefined) return null;
    const access = (Array.isArray(list) ? list : [list]).map((entry) => ({
      principal: entry?.principal === null || entry?.principal === undefined
        ? null
        : String(entry.principal),
      type: entry?.type === null || entry?.type === undefined ? null : String(entry.type),
      rights: entry?.rights === null || entry?.rights === undefined ? null : String(entry.rights),
      inheritanceFlags: entry?.inheritanceFlags === null || entry?.inheritanceFlags === undefined
        ? null
        : normalizeAclFlags(entry.inheritanceFlags),
      propagationFlags: entry?.propagationFlags === null || entry?.propagationFlags === undefined
        ? null
        : normalizeAclFlags(entry.propagationFlags),
      isInherited: entry?.isInherited === true,
    }));
    return {
      owner: parsed.owner === null || parsed.owner === undefined ? null : String(parsed.owner),
      currentUser: parsed.currentUser === null || parsed.currentUser === undefined
        ? null
        : String(parsed.currentUser),
      inheritanceProtected: parsed.inheritanceProtected === true,
      canonical: parsed.canonical === true,
      access,
      reparse: parsed.reparse === true,
    };
  } catch {
    return null;
  }
}

/**
 * Apply the restrictive Windows ACL of a root.
 *
 * The default implementation removes the inheritance and grants the current
 * user and SYSTEM only. It receives a CANONICAL drive path.
 */
export function defaultAclApplier({ root } = {}) {
  if (!isCanonicalWindowsDrivePath(root)) return false;
  const script = [
    "$ErrorActionPreference='Stop'",
    "$target=$env:NAVIA_B6_SCRATCH_ACL_TARGET",
    "$user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name",
    "$acl=New-Object System.Security.AccessControl.DirectorySecurity",
    "$acl.SetOwner([System.Security.Principal.NTAccount]$user)",
    "$acl.SetAccessRuleProtection($true,$false)",
    "$inherit=[System.Security.AccessControl.InheritanceFlags]'ContainerInherit,ObjectInherit'",
    "$prop=[System.Security.AccessControl.PropagationFlags]::None",
    "$allow=[System.Security.AccessControl.AccessControlType]::Allow",
    "foreach($who in @($user,'NT AUTHORITY\\SYSTEM')){",
    "  $rule=New-Object System.Security.AccessControl.FileSystemAccessRule($who,'FullControl',$inherit,$prop,$allow)",
    "  $acl.AddAccessRule($rule)",
    "}",
    "Set-Acl -LiteralPath $target -AclObject $acl",
  ].join("; ");
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      encoding: "utf8",
      timeout: 30_000,
      // The WSL-to-Windows BRIDGE: the same owner as the inspector.
      env: buildWindowsChildEnvironment({ target: root }),
    },
  );
  return result.status === 0;
}

/**
 * The canonical form of an ACL flag list.
 *
 * The Windows host reports the inheritance and the propagation flags with a
 * separator that differs between its versions (`ContainerInherit,
 * ObjectInherit` and `ContainerInherit,ObjectInherit` name the same set).
 * The SET is what the policy compares, so the representation is normalized
 * at its owner and the comparison stays exact.
 */
export function normalizeAclFlags(value) {
  return String(value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .sort()
    .join(",");
}

/**
 * The EXACT expected access rules of a browser scratch.
 *
 * The current user and SYSTEM, each exactly once, both ALLOW, both with the
 * container and object inheritance, both with the full control right.
 */
export function expectedScratchAccess({ currentUser } = {}) {
  const principals = [currentUser, "NT AUTHORITY\\SYSTEM"].filter(Boolean);
  return principals.map((principal) => ({
    principal,
    type: "Allow",
    rights: "FullControl",
    inheritanceFlags: "ContainerInherit,ObjectInherit",
    propagationFlags: "None",
    isInherited: false,
  }));
}

/**
 * The EXACT ACL validation.
 *
 * The facts must be EXACTLY the applied set: the current user and SYSTEM,
 * unique, ALLOW only, no inherited entry, the exact owner, the inheritance
 * disabled and the canonical protection flags. A malformed, null-like,
 * duplicated, denied, inherited or unexpected entry fails closed.
 */
export function validateScratchAcl(facts, { currentUser = null } = {}) {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) {
    return { ok: false, reasons: ["the acl facts are absent"] };
  }
  const access = Array.isArray(facts.access) ? facts.access : null;
  if (!access) {
    // A legacy or a malformed shape is never exact. A null-like principal is
    // still NAMED, because it is the historical false-green.
    const legacy = Array.isArray(facts.principals) ? facts.principals : [];
    const nullLike = legacy.some(
      (principal) => typeof principal === "string" && principal.trim().toLowerCase() === "null",
    );
    return {
      ok: false,
      reasons: [nullLike
        ? "the acl carries a null-like principal"
        : "the acl facts are not exact"],
    };
  }
  const reasons = [];
  const user = currentUser ?? (typeof facts.currentUser === "string" ? facts.currentUser : null);
  if (!user) {
    return { ok: false, reasons: ["the acl carries no current user"] };
  }
  const expected = expectedScratchAccess({ currentUser: user });
  if (access.length !== expected.length) {
    reasons.push(`the acl carries ${access.length} access entries instead of ${expected.length}`);
  }
  const seen = new Set();
  for (const entry of access) {
    if (!entry || typeof entry !== "object") {
      reasons.push("the acl carries a malformed access entry");
      continue;
    }
    const principal = typeof entry.principal === "string" ? entry.principal.trim() : null;
    if (!principal) {
      reasons.push("the acl carries an empty principal");
      continue;
    }
    if (principal.toLowerCase() === "null" || principal.toLowerCase() === "undefined") {
      reasons.push("the acl carries a null-like principal");
      continue;
    }
    if (seen.has(principal)) {
      reasons.push("the acl carries a duplicated principal");
      continue;
    }
    seen.add(principal);
    if (entry.type !== "Allow") {
      reasons.push(`the acl carries a non-allow entry: ${principal}`);
    }
    if (entry.isInherited === true) {
      reasons.push(`the acl carries an inherited entry: ${principal}`);
    }
    if (entry.rights !== "FullControl") {
      reasons.push(`the acl carries an unexpected right: ${principal}`);
    }
    if (normalizeAclFlags(entry.inheritanceFlags) !== "ContainerInherit,ObjectInherit") {
      reasons.push(`the acl carries an unexpected inheritance flag: ${principal}`);
    }
    if (normalizeAclFlags(entry.propagationFlags) !== "None") {
      reasons.push(`the acl carries an unexpected propagation flag: ${principal}`);
    }
  }
  const allowed = new Set(expected.map((entry) => entry.principal));
  for (const principal of seen) {
    if (!allowed.has(principal)) {
      reasons.push(`the acl carries an unexpected principal: ${principal}`);
    }
  }
  for (const principal of allowed) {
    if (!seen.has(principal)) {
      reasons.push(`the acl is missing the principal: ${principal}`);
    }
  }
  const owner = typeof facts.owner === "string" ? facts.owner.trim() : "";
  if (!owner || owner.toLowerCase() === "null" || owner.toLowerCase() === "undefined") {
    reasons.push("the acl owner is absent");
  } else if (owner !== user) {
    reasons.push(`the acl carries an unexpected owner: ${owner}`);
  }
  if (facts.inheritanceProtected !== true) {
    reasons.push("the acl does not disable the inheritance");
  }
  if (facts.canonical !== true) {
    reasons.push("the acl protection flags are not canonical");
  }
  if (facts.reparse === true) {
    reasons.push("the scratch path is a reparse point");
  }
  return { ok: reasons.length === 0, reasons };
}

/**
 * The BASE root of the browser scratch.
 *
 * It is explicit and dedicated: a repository-ignored Windows-local
 * directory. There is no drive-root fallback and no evidence-root fallback.
 */
export function resolveScratchBaseRoot({ environment = process.env, repositoryRoot = null } = {}) {
  const configured = environment[BROWSER_SCRATCH_BASE_ENV] ?? null;
  if (configured) return path.resolve(configured);
  if (!repositoryRoot) return null;
  return path.join(path.resolve(repositoryRoot), ".navia", "owned-browser-scratch");
}

/**
 * TRUE when a base root is a bare WSL drive root.
 *
 * The scratch may never own a whole drive: the base is a dedicated
 * directory of a drive, never the drive itself.
 */
export function isDriveRoot(value) {
  return typeof value === "string" && /^\/mnt\/[a-z]\/?$/i.test(value.trim());
}

/**
 * The marker of a batch root and of a child.
 *
 * The marker is the OWNER record of the directory: the run, the registry,
 * the kind, the order and the BVID. It is what proves that a directory is
 * this run's scratch and not a leftover.
 */
export function buildScratchMarker({
  runId,
  registrySha256 = null,
  kind,
  order = null,
  bvid = null,
  childId = null,
  children = null,
  createdAtUtc = null,
}) {
  // The EXACT key set of the marker: the batch marker declares the
  // children, a child marker never does.
  const marker = {
    schemaVersion: BROWSER_SCRATCH_SCHEMA,
    runId: runId ?? null,
    registrySha256: registrySha256 ?? null,
    kind: kind ?? null,
    order: order ?? null,
    bvid: bvid ?? null,
    childId: childId ?? null,
  };
  if (kind === BROWSER_SCRATCH_KIND.BATCH) {
    marker.children = children ?? null;
  }
  marker.createdAtUtc = createdAtUtc ?? new Date().toISOString();
  return marker;
}

/**
 * Read the marker of a batch root or of a child.
 *
 * A missing or malformed marker is null: the caller fails closed.
 */
export function readScratchMarker({ markerPath, fsOps = null } = {}) {
  const files = fsOps ?? fs;
  try {
    const parsed = JSON.parse(files.readFileSync(markerPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * TRUE when two key sets are EXACTLY the same.
 *
 * A missing key and an extra key are both a defect: the marker shape is
 * exact, never a subset.
 */
export function exactKeySet(value, expected) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const wanted = [...expected].sort();
  if (actual.length !== wanted.length) return false;
  return actual.every((key, index) => key === wanted[index]);
}

/**
 * The EXACT validation of a marker.
 *
 * The key set is exact, the values are exact and the creation timestamp is a
 * valid UTC instant inside the creation window of the batch. A future, a
 * stale and a replayed timestamp are refusals.
 */
export function validateScratchMarker({
  marker,
  keys,
  kind = null,
  expected = {},
  window = null,
  nowMs = Date.now(),
}) {
  const refuse = (code, text) => ({ ok: false, reasons: [text], code });
  if (!marker || typeof marker !== "object" || Array.isArray(marker)) {
    return refuse(BROWSER_SCRATCH_FAILURE.MARKER, "the marker is absent or malformed");
  }
  if (!exactKeySet(marker, keys)) {
    return refuse(BROWSER_SCRATCH_FAILURE.MARKER, "the marker does not carry the exact key set");
  }
  const reasons = [];
  const codes = [];
  const push = (code, text) => {
    reasons.push(text);
    codes.push(code);
  };
  if (marker.schemaVersion !== BROWSER_SCRATCH_SCHEMA) {
    push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries another schema version");
  }
  if (kind !== null && marker.kind !== kind) {
    push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries another kind");
  }
  if (expected.runId !== undefined && expected.runId !== null
    && marker.runId !== expected.runId) {
    push(BROWSER_SCRATCH_FAILURE.DRIFTED, "the marker belongs to another run");
  }
  if (expected.registrySha256 !== undefined && expected.registrySha256 !== null
    && marker.registrySha256 !== expected.registrySha256) {
    push(BROWSER_SCRATCH_FAILURE.DRIFTED, "the marker belongs to another registry");
  }
  if (expected.order !== undefined && expected.order !== null
    && String(marker.order) !== String(expected.order)) {
    push(BROWSER_SCRATCH_FAILURE.CROSS_SOURCE, "the marker belongs to another order");
  }
  if (expected.bvid !== undefined && expected.bvid !== null
    && marker.bvid !== expected.bvid) {
    push(BROWSER_SCRATCH_FAILURE.CROSS_SOURCE, "the marker belongs to another source");
  }
  if (expected.childId !== undefined && expected.childId !== null
    && marker.childId !== expected.childId) {
    push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker belongs to another child");
  }
  // The creation timestamp: a CANONICAL UTC instant inside the window. The
  // strict parser refuses a calendar rollover, a locale form, a missing
  // millisecond and an offset.
  const created = parseCanonicalUtc(marker.createdAtUtc);
  if (created === null) {
    push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries an invalid creation timestamp");
  } else {
    if (created > nowMs + SCRATCH_CLOCK_SKEW_MS) {
      push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries a future creation timestamp");
    }
    if (window) {
      const start = Number(window.startMs);
      const end = Number(window.endMs);
      if (Number.isFinite(start) && created < start - SCRATCH_CLOCK_SKEW_MS) {
        push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries a stale creation timestamp");
      }
      if (Number.isFinite(end) && created > end) {
        push(BROWSER_SCRATCH_FAILURE.MARKER, "the marker carries a creation timestamp outside the window");
      }
    }
  }
  return {
    ok: reasons.length === 0,
    reasons,
    code: reasons.length === 0 ? null : codes[0],
  };
}

/**
 * The EXACT validation of the batch marker and of its child declarations.
 *
 * The batch declares EXACTLY seven children: one preflight child and six
 * source children with distinct orders and distinct BVIDs. Every declaration
 * carries the exact key set, a canonical creation instant, a path digest of
 * the declared child and the identity of that child. When the batch root is
 * known, the declaration is CROSS-CHECKED with the marker of the child on
 * disk: a missing, a duplicated, an extra or a substituted declaration is a
 * refusal.
 */
export function validateBatchMarker({
  marker,
  expected = {},
  nowMs = Date.now(),
  batchRoot = null,
  state = null,
  fsOps = null,
}) {
  const verdict = validateScratchMarker({
    marker,
    keys: BATCH_MARKER_KEYS,
    kind: BROWSER_SCRATCH_KIND.BATCH,
    expected: {
      runId: expected.runId,
      registrySha256: expected.registrySha256,
      childId: expected.childId,
    },
    nowMs,
  });
  if (!verdict.ok) return verdict;
  const reasons = [];
  const children = Array.isArray(marker.children) ? marker.children : null;
  if (!children) {
    return { ok: false, reasons: ["the batch marker declares no children"], code: BROWSER_SCRATCH_FAILURE.MARKER };
  }
  if (children.length !== BROWSER_SCRATCH_EXPECTED_CHILDREN) {
    reasons.push(`the batch declares ${children.length} children instead of ${BROWSER_SCRATCH_EXPECTED_CHILDREN}`);
  }
  const seen = new Set();
  const orders = new Set();
  const bvids = new Set();
  let sourceCount = 0;
  for (const child of children) {
    if (!exactKeySet(child, BATCH_CHILD_KEYS)) {
      reasons.push("a child declaration does not carry the exact key set");
      continue;
    }
    if (seen.has(child.childId)) {
      reasons.push("a child declaration is duplicated");
    }
    seen.add(child.childId);
    if (child.kind !== BROWSER_SCRATCH_KIND.PREFLIGHT && child.kind !== BROWSER_SCRATCH_KIND.SOURCE) {
      reasons.push("a child declaration carries an unknown kind");
      continue;
    }
    if (child.kind === BROWSER_SCRATCH_KIND.SOURCE) {
      sourceCount += 1;
      if (!/^[0-9]+$/.test(String(child.order ?? ""))) {
        reasons.push("a source declaration carries an invalid order");
      }
      if (orders.has(String(child.order))) {
        reasons.push("two source declarations carry the same order");
      }
      orders.add(String(child.order));
      if (!/^BV[0-9A-Za-z]+$/.test(String(child.bvid ?? ""))) {
        reasons.push("a source declaration carries an invalid bvid");
      }
      if (bvids.has(String(child.bvid))) {
        reasons.push("two source declarations carry the same bvid");
      }
      bvids.add(String(child.bvid));
    }
    if (parseCanonicalUtc(child.createdAtUtc) === null) {
      reasons.push("a child declaration carries an invalid creation timestamp");
    }
    if (!/^[0-9a-f]{64}$/.test(String(child.pathDigest ?? ""))) {
      reasons.push("a child declaration carries an invalid path digest");
    }
  }
  if (sourceCount !== BROWSER_SCRATCH_EXPECTED_CHILDREN - 1) {
    reasons.push(`the batch declares ${sourceCount} source children`);
  }
  // The CROSS-CHECK with the markers of the children on disk.
  if (batchRoot) {
    const root = path.resolve(batchRoot);
    for (const child of children) {
      const childRoot = path.join(root, child.childId);
      const recomputed = browserScratchPathDigest({
        root: childRoot,
        profileDir: path.join(childRoot, "profile"),
        fixtureDir: path.join(childRoot, "extension"),
      });
      if (child.pathDigest !== recomputed) {
        reasons.push(`the declaration of ${child.childId} does not match its path digest`);
      }
      const childMarker = readScratchMarker({
        markerPath: path.join(childRoot, BROWSER_SCRATCH_MARKER),
        fsOps,
      });
      if (!childMarker) {
        // A child that was consumed or that is closing has been removed: its
        // marker is legitimately gone. A child that is still DECLARED must
        // carry its marker.
        const stateEntry = (state?.children ?? [])
          .find((entry) => entry?.childId === child.childId) ?? null;
        const removed = stateEntry
          && stateEntry.state !== BROWSER_SCRATCH_STATE.DECLARED;
        if (!removed) {
          reasons.push(`the marker of ${child.childId} is absent`);
        }
        continue;
      }
      // The child marker is validated by the ONE owner of the marker
      // contract: the EXACT key set, the schema, the run, the registry, the
      // kind and the child id. A missing key, an extra key, a substituted
      // identity or a malformed value is a refusal.
      const childMarkerVerdict = validateScratchMarker({
        marker: childMarker,
        keys: CHILD_MARKER_KEYS,
        kind: child.kind,
        expected: {
          runId: marker.runId,
          registrySha256: marker.registrySha256,
          childId: child.childId,
        },
        nowMs,
      });
      if (!childMarkerVerdict.ok) {
        for (const reason of childMarkerVerdict.reasons) {
          reasons.push(`the marker of ${child.childId} is not exact: ${reason}`);
        }
      }
      // The order, the BVID and the creation instant are compared with the
      // declaration UNCONDITIONALLY: a null declaration field must match a
      // null marker field.
      if (String(childMarker.order) !== String(child.order)) {
        reasons.push(`the declaration of ${child.childId} does not match the order of its marker`);
      }
      if (String(childMarker.bvid) !== String(child.bvid)) {
        reasons.push(`the declaration of ${child.childId} does not match the bvid of its marker`);
      }
      if (childMarker.createdAtUtc !== child.createdAtUtc) {
        reasons.push(`the declaration of ${child.childId} does not match the timestamp of its marker`);
      }
    }
  }
  return {
    ok: reasons.length === 0,
    reasons,
    code: reasons.length === 0 ? null : BROWSER_SCRATCH_FAILURE.MARKER,
  };
}

/**
 * The consumption state of a batch.
 *
 * The state file is the LIFECYCLE authority: it records that a child was
 * declared, that its removal has begun and that it was consumed. It is
 * what prevents the recreation or the reuse of a removed child, without
 * relying on the existence of a path.
 */
export function buildScratchState({
  runId,
  registrySha256,
  children,
  updatedAtUtc = null,
  version = 0,
}) {
  return {
    schemaVersion: BROWSER_SCRATCH_SCHEMA,
    runId: runId ?? null,
    registrySha256: registrySha256 ?? null,
    version: Number(version),
    updatedAtUtc: updatedAtUtc ?? new Date().toISOString(),
    children: children.map((child) => ({
      childId: child.childId,
      kind: child.kind,
      state: child.state ?? BROWSER_SCRATCH_STATE.DECLARED,
      consumedAtUtc: child.consumedAtUtc ?? null,
    })),
  };
}

/**
 * Read the consumption state of a batch.
 *
 * A missing or malformed state is null: the caller fails closed.
 */
export function readScratchState({ batchRoot, fsOps = null } = {}) {
  const files = fsOps ?? fs;
  return readScratchMarker({ markerPath: path.join(path.resolve(batchRoot), BROWSER_SCRATCH_STATE_FILE), fsOps: files });
}

/**
 * The EXACT validation of the consumption state.
 *
 * The state carries the exact key set, a CANONICAL update instant, the
 * EXACT declared child set of the batch marker, the kind of every child and
 * the semantics of its consumption instant: a child that is not consumed
 * carries NO instant and a consumed child carries one.
 */
export function validateScratchState({ state, expected = {}, marker = null }) {
  if (!state || typeof state !== "object" || Array.isArray(state)) {
    return { ok: false, reasons: ["the consumption state is absent or malformed"], code: BROWSER_SCRATCH_FAILURE.STATE };
  }
  if (!exactKeySet(state, SCRATCH_STATE_KEYS)) {
    return { ok: false, reasons: ["the consumption state does not carry the exact key set"], code: BROWSER_SCRATCH_FAILURE.STATE };
  }
  const reasons = [];
  if (state.schemaVersion !== BROWSER_SCRATCH_SCHEMA) {
    reasons.push("the consumption state carries another schema version");
  }
  if (!Number.isInteger(state.version) || state.version < 0) {
    reasons.push("the consumption state carries an invalid version");
  }
  if (expected.runId !== undefined && expected.runId !== null && state.runId !== expected.runId) {
    reasons.push("the consumption state belongs to another run");
  }
  if (expected.registrySha256 !== undefined && expected.registrySha256 !== null
    && state.registrySha256 !== expected.registrySha256) {
    reasons.push("the consumption state belongs to another registry");
  }
  if (parseCanonicalUtc(state.updatedAtUtc) === null) {
    reasons.push("the consumption state carries an invalid update instant");
  }
  const children = Array.isArray(state.children) ? state.children : null;
  if (!children) {
    reasons.push("the consumption state declares no children");
    return { ok: false, reasons, code: BROWSER_SCRATCH_FAILURE.STATE };
  }
  const seen = new Set();
  for (const child of children) {
    if (!exactKeySet(child, SCRATCH_STATE_CHILD_KEYS)) {
      reasons.push("a consumption state entry does not carry the exact key set");
      continue;
    }
    if (seen.has(child.childId)) {
      reasons.push("a consumption state entry is duplicated");
    }
    seen.add(child.childId);
    if (!Object.values(BROWSER_SCRATCH_STATE).includes(child.state)) {
      reasons.push("a consumption state entry carries an unknown state");
      continue;
    }
    if (child.state === BROWSER_SCRATCH_STATE.CONSUMED) {
      if (parseCanonicalUtc(child.consumedAtUtc) === null) {
        reasons.push("a consumed child carries no canonical consumption instant");
      }
    } else if (child.consumedAtUtc !== null) {
      reasons.push("a child that is not consumed carries a consumption instant");
    }
  }
  // The EXACT declared child set of the batch marker.
  if (marker) {
    const declared = Array.isArray(marker.children) ? marker.children : [];
    const declaredIds = new Set(declared.map((child) => child?.childId));
    if (declared.length !== children.length) {
      reasons.push("the consumption state declares another child set than the batch marker");
    }
    for (const child of children) {
      if (!declaredIds.has(child.childId)) {
        reasons.push(`the consumption state declares an undeclared child: ${child.childId}`);
      }
    }
    for (const declaration of declared) {
      const entry = children.find((child) => child.childId === declaration?.childId) ?? null;
      if (!entry) {
        reasons.push(`the consumption state does not declare ${declaration?.childId}`);
        continue;
      }
      if (entry.kind !== declaration?.kind) {
        reasons.push(`the consumption state declares another kind for ${declaration?.childId}`);
      }
    }
  }
  return {
    ok: reasons.length === 0,
    reasons,
    code: reasons.length === 0 ? null : BROWSER_SCRATCH_FAILURE.STATE,
  };
}

/**
 * Write the consumption state of a batch ATOMICALLY.
 *
 * The write is a temporary file plus a rename, so a reader never observes a
 * half-written state.
 */
export function writeScratchState({ batchRoot, state, fsOps = null }) {
  const files = fsOps ?? fs;
  const target = path.join(path.resolve(batchRoot), BROWSER_SCRATCH_STATE_FILE);
  const temporary = `${target}.tmp-${process.pid}-${randomBytes(4).toString("hex")}`;
  try {
    files.writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
    files.renameSync(temporary, target);
  } catch {
    try { files.rmSync(temporary, { force: true }); } catch { /* the temporary file is owned */ }
    return { ok: false, reason: "the consumption state could not be written" };
  }
  return { ok: true, reason: null };
}

/**
 * A SYNCHRONOUS sleep.
 *
 * The lifecycle transitions are synchronous: the owner of the state must not
 * release the event loop between the read and the write.
 */
function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch { /* the wait is a courtesy, never a correctness requirement */ }
}

/**
 * Run ONE critical section under the EXCLUSIVE lock of the state.
 *
 * The lock is an `O_EXCL` file: a competing transition can never enter the
 * critical section while the lock is held, so a repeated or a concurrent
 * transition settles exactly once.
 */
export function withScratchStateLock({
  batchRoot,
  fsOps = null,
  attempts = 50,
  waitMs = 20,
  run = null,
} = {}) {
  const files = fsOps ?? fs;
  const lockPath = path.join(path.resolve(batchRoot), BROWSER_SCRATCH_STATE_LOCK);
  let acquired = false;
  for (let attempt = 0; attempt < attempts && !acquired; attempt += 1) {
    try {
      files.writeFileSync(lockPath, `${process.pid}\n`, { flag: "wx", mode: 0o600 });
      acquired = true;
    } catch (error) {
      if (error?.code !== "EEXIST") {
        return {
          ok: false,
          codes: [BROWSER_SCRATCH_FAILURE.STATE],
          reason: "the consumption state lock could not be acquired",
        };
      }
      sleepSync(waitMs);
    }
  }
  if (!acquired) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.STATE],
      reason: "the consumption state is locked by another transition",
    };
  }
  try {
    return typeof run === "function" ? run() : { ok: true, codes: [], reason: null };
  } finally {
    try { files.rmSync(lockPath, { force: true }); } catch { /* the lock is owned */ }
  }
}

/**
 * The ONE lifecycle transition of a child.
 *
 * The state object is validated with the SUPPLIED run and registry, the
 * current state must be EXACTLY `from` and the next state is `to`. The
 * transition is atomic: the write is a temporary file plus a rename inside
 * the exclusive lock, so a repeated or a concurrent attempt settles once.
 */
export function transitionScratchChild({
  batchRoot,
  childId,
  from,
  to,
  runId = null,
  registrySha256 = null,
  consumedAtUtc = null,
  fsOps = null,
}) {
  const files = fsOps ?? fs;
  // The IDENTITY is MANDATORY. An exported authority transition never falls
  // back to the ambient state and never proceeds without an identity: the
  // refusal happens BEFORE the lock and BEFORE any write, so the state file
  // stays byte-for-byte unchanged.
  if (typeof runId !== "string" || runId.trim() === "") {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.MISSING],
      reason: "the transition requires a non-empty run id",
    };
  }
  if (typeof registrySha256 !== "string" || registrySha256.trim() === "") {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.MISSING],
      reason: "the transition requires a non-empty registry digest",
    };
  }
  return withScratchStateLock({
    batchRoot,
    fsOps: files,
    run: () => {
      const state = readScratchState({ batchRoot, fsOps: files });
      if (!state) {
        return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.STATE], reason: "the consumption state is absent" };
      }
      const marker = readScratchMarker({
        markerPath: path.join(path.resolve(batchRoot), BROWSER_SCRATCH_MARKER),
        fsOps: files,
      });
      // The BATCH MARKER is validated against the SAME identity inside the
      // locked transition: the marker, the state and the caller must all
      // name the same run and the same registry.
      // The batch marker is validated against the SAME identity. The
      // on-disk child markers are NOT re-read here: a completion runs
      // AFTER the removal of its own child, so its marker is already gone.
      // The child-marker cross-binding belongs to the batch validation,
      // which runs while the children exist.
      const markerVerdict = validateBatchMarker({
        marker,
        expected: { runId, registrySha256 },
      });
      if (!markerVerdict.ok) {
        return {
          ok: false,
          codes: [BROWSER_SCRATCH_FAILURE.MARKER],
          reason: `the browser scratch batch marker is not exact: ${markerVerdict.reasons.join(",")}`,
        };
      }
      const verdict = validateScratchState({
        state,
        marker,
        expected: { runId, registrySha256 },
      });
      if (!verdict.ok) {
        return {
          ok: false,
          codes: [verdict.code ?? BROWSER_SCRATCH_FAILURE.STATE],
          reason: `the consumption state is not exact: ${verdict.reasons.join(",")}`,
        };
      }
      // The IDENTITIES must AGREE: the marker, the state and the caller.
      if (state.runId !== marker.runId || state.registrySha256 !== marker.registrySha256) {
        return {
          ok: false,
          codes: [BROWSER_SCRATCH_FAILURE.STATE],
          reason: "the consumption state and the browser scratch batch marker name different identities",
        };
      }
      const entry = (state.children ?? []).find((child) => child.childId === childId) ?? null;
      if (!entry) {
        return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD], reason: "the child is not declared" };
      }
      if (entry.state !== from) {
        return {
          ok: false,
          codes: [BROWSER_SCRATCH_FAILURE.TRANSITION],
          reason: `the child is ${entry.state} and the transition requires ${from}`,
        };
      }
      const now = new Date().toISOString();
      const next = {
        ...state,
        version: Number(state.version) + 1,
        updatedAtUtc: now,
        children: state.children.map((child) => (child.childId === childId
          ? {
            ...child,
            state: to,
            consumedAtUtc: to === BROWSER_SCRATCH_STATE.CONSUMED
              ? (consumedAtUtc ?? now)
              : null,
          }
          : child)),
      };
      const written = writeScratchState({ batchRoot, state: next, fsOps: files });
      if (!written.ok) {
        return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.STATE], reason: written.reason };
      }
      return { ok: true, codes: [], reason: null };
    },
  });
}

/**
 * Begin the consumption of ONE child.
 *
 * The state moves to `closing` BEFORE the removal, so a crash between the
 * two steps still leaves a child that may never be recreated or reused. The
 * transition requires the EXACT `declared` state.
 */
export function beginScratchChildConsumption({
  batchRoot,
  childId,
  runId = null,
  registrySha256 = null,
  fsOps = null,
}) {
  return transitionScratchChild({
    batchRoot,
    childId,
    from: BROWSER_SCRATCH_STATE.DECLARED,
    to: BROWSER_SCRATCH_STATE.CLOSING,
    runId,
    registrySha256,
    fsOps,
  });
}

/**
 * Complete the consumption of ONE child.
 *
 * The state moves to `consumed` ONLY when the removal is PROVEN and the
 * current state is EXACTLY `closing`: a direct declared-to-consumed
 * transition is impossible. A failed removal leaves the child in `closing`.
 */
export function completeScratchChildConsumption({
  batchRoot,
  childId,
  runId = null,
  registrySha256 = null,
  removed = false,
  fsOps = null,
}) {
  if (removed !== true) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.CLEANUP],
      reason: "the removal was not proved: the child stays closing",
    };
  }
  return transitionScratchChild({
    batchRoot,
    childId,
    from: BROWSER_SCRATCH_STATE.CLOSING,
    to: BROWSER_SCRATCH_STATE.CONSUMED,
    runId,
    registrySha256,
    fsOps,
  });
}

/**
 * The EXACT shape of a child, by lifecycle phase.
 *
 * The child directory contains ONLY the marker, the profile directory and the
 * extension directory. Before the fixture is generated the extension
 * directory is EMPTY; afterwards it holds EXACTLY the declared generated
 * subtree. Every type is verified with `lstat`: a regular file, a FIFO or an
 * unsupported type in place of a directory is a refusal, and an unknown
 * entry is a refusal.
 */
export function inspectScratchShape({
  child,
  phase = BROWSER_SCRATCH_PHASE.PRE_FIXTURE,
  generatedSubtree = null,
  fsOps = null,
}) {
  const files = fsOps ?? fs;
  const refuse = (code, reason) => ({ ok: false, codes: [code], reason, facts: null });
  if (!child?.root) {
    return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "the browser scratch child is absent");
  }
  const lstat = (target) => {
    try {
      return files.lstatSync(target);
    } catch {
      return null;
    }
  };
  const rootStat = lstat(child.root);
  if (!rootStat) {
    return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "the browser scratch child root is absent");
  }
  if (rootStat.isSymbolicLink()) {
    return refuse(BROWSER_SCRATCH_FAILURE.SYMLINK, "the browser scratch child root is a symbolic link");
  }
  if (!rootStat.isDirectory()) {
    return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch child root is not a directory");
  }
  const markerStat = lstat(child.markerPath);
  if (!markerStat) {
    return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "the browser scratch marker is absent");
  }
  if (!markerStat.isFile()) {
    return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch marker is not a regular file");
  }
  for (const [label, directory] of [["profile", child.profileDir], ["extension", child.fixtureDir]]) {
    const stat = lstat(directory);
    if (!stat) {
      return refuse(BROWSER_SCRATCH_FAILURE.MISSING, `the browser scratch ${label} directory is absent`);
    }
    if (stat.isSymbolicLink()) {
      return refuse(BROWSER_SCRATCH_FAILURE.SYMLINK, `the browser scratch ${label} directory is a symbolic link`);
    }
    if (!stat.isDirectory()) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, `the browser scratch ${label} directory is not a directory`);
    }
  }
  // The EXACT entries of the child directory.
  let entries = [];
  try {
    entries = files.readdirSync(child.root);
  } catch {
    return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch child root cannot be read");
  }
  const expectedEntries = [...BROWSER_SCRATCH_CHILD_ENTRIES].sort();
  const actualEntries = [...entries].sort();
  if (actualEntries.length !== expectedEntries.length
    || !actualEntries.every((entry, index) => entry === expectedEntries[index])) {
    return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch child carries an unexpected entry");
  }
  // The EXACT entries of the extension directory, by lifecycle phase.
  let fixtureEntries = [];
  try {
    fixtureEntries = files.readdirSync(child.fixtureDir);
  } catch {
    return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch extension directory cannot be read");
  }
  if (phase === BROWSER_SCRATCH_PHASE.PRE_FIXTURE) {
    if (fixtureEntries.length !== 0) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch extension directory is not empty before the fixture");
    }
  } else {
    if (!generatedSubtree) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the generated subtree is not declared");
    }
    const declared = path.basename(generatedSubtree);
    if (fixtureEntries.length !== 1 || fixtureEntries[0] !== declared) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch extension directory does not carry exactly the declared subtree");
    }
    const subtreeStat = lstat(path.join(child.fixtureDir, declared));
    if (!subtreeStat) {
      return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "the declared generated subtree is absent");
    }
    if (subtreeStat.isSymbolicLink()) {
      return refuse(BROWSER_SCRATCH_FAILURE.SYMLINK, "the declared generated subtree is a symbolic link");
    }
    if (!subtreeStat.isDirectory()) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the declared generated subtree is not a directory");
    }
  }
  return {
    ok: true,
    codes: [],
    reason: null,
    facts: { phase, entries: actualEntries, fixtureEntries: [...fixtureEntries].sort() },
  };
}

/**
 * The EXACT shape of a batch root.
 *
 * The batch root carries the marker, the consumption state and the declared
 * child directories. An unknown entry is a refusal. A child that was
 * consumed is absent: the shape is a SUBSET of the declared entries.
 */
export function inspectScratchBatchShape({
  batchRoot,
  childIds = [],
  fsOps = null,
}) {
  const files = fsOps ?? fs;
  const refuse = (code, reason) => ({ ok: false, codes: [code], reason });
  let entries = [];
  try {
    entries = files.readdirSync(path.resolve(batchRoot));
  } catch {
    return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "the browser scratch batch root cannot be read");
  }
  const allowed = new Set([BROWSER_SCRATCH_MARKER, BROWSER_SCRATCH_STATE_FILE, ...childIds]);
  for (const entry of entries) {
    if (!allowed.has(entry)) {
      return refuse(BROWSER_SCRATCH_FAILURE.SHAPE, "the browser scratch batch root carries an unexpected entry");
    }
  }
  for (const required of [BROWSER_SCRATCH_MARKER, BROWSER_SCRATCH_STATE_FILE]) {
    if (!entries.includes(required)) {
      return refuse(BROWSER_SCRATCH_FAILURE.MISSING, `the browser scratch batch root is missing ${required}`);
    }
  }
  return { ok: true, codes: [], reason: null };
}

/**
 * The ONE path list of the Windows ACL policy.
 *
 * The application and the inspection build their target list HERE, so they
 * can never drift: the batch root, every child root, every profile
 * directory and every extension directory. Every target receives its own
 * PROTECTED DIRECT ACL, so no target carries an inherited entry.
 */
export function scratchAclTargets({ batchRoot, childIds = [], childId = null }) {
  const root = path.resolve(batchRoot);
  const ids = childId ? [childId] : [...childIds];
  const targets = [{ label: "batch", value: root }];
  for (const id of ids) {
    const childRoot = path.join(root, id);
    targets.push({ label: `child:${id}`, value: childRoot });
    targets.push({ label: `profile:${id}`, value: path.join(childRoot, "profile") });
    targets.push({ label: `extension:${id}`, value: path.join(childRoot, "extension") });
  }
  return targets;
}

/**
 * The canonical drive path of an owned path.
 *
 * A WSL path, a UNC path and a null-like value are refused: only a
 * canonical drive path may reach the Windows host.
 */
export function ownedWindowsPath({ value, toWindowsPath: pathAdapter = toWindowsPath }) {
  let windowsRoot = null;
  try {
    windowsRoot = pathAdapter ? pathAdapter(value) : null;
  } catch {
    windowsRoot = null;
  }
  if (!isCanonicalWindowsDrivePath(windowsRoot)) return null;
  return windowsRoot;
}

/**
 * Apply the EXACT ACL policy to EVERY target.
 *
 * The application is TRANSACTIONAL: a conversion failure or an apply
 * failure aborts the whole batch, and the caller removes it.
 */
export function applyScratchAclTargets({
  targets = [],
  applyAcl = null,
  toWindowsPath: pathAdapter = toWindowsPath,
}) {
  const applier = applyAcl ?? defaultAclApplier;
  for (const target of targets) {
    const windowsRoot = ownedWindowsPath({ value: target.value, toWindowsPath: pathAdapter });
    if (!windowsRoot) {
      return {
        ok: false,
        code: BROWSER_SCRATCH_FAILURE.PATH_CONVERSION,
        reason: `the owned ${target.label} path does not resolve to a canonical windows drive path`,
        applied: [],
      };
    }
    if (typeof applier === "function" && applier({ root: windowsRoot }) === false) {
      return {
        ok: false,
        code: BROWSER_SCRATCH_FAILURE.ACL,
        reason: `the restrictive windows acl of the owned ${target.label} path could not be applied`,
        applied: [],
      };
    }
  }
  return { ok: true, code: null, reason: null, applied: targets.map((target) => target.label) };
}

/**
 * Inspect the EXACT ACL policy on EVERY target.
 *
 * The inspection uses the SAME target list as the application and it
 * compares every target with the exact applied set. A reparse point at ANY
 * level is fatal.
 */
export function inspectScratchAclTargets({
  targets = [],
  inspectAcl = null,
  toWindowsPath: pathAdapter = toWindowsPath,
}) {
  const inspector = inspectAcl ?? defaultAclInspector;
  const facts = {};
  for (const target of targets) {
    const windowsRoot = ownedWindowsPath({ value: target.value, toWindowsPath: pathAdapter });
    if (!windowsRoot) {
      return {
        ok: false,
        code: BROWSER_SCRATCH_FAILURE.PATH_CONVERSION,
        reason: `the owned ${target.label} path does not resolve to a canonical windows drive path`,
        facts: null,
      };
    }
    const acl = typeof inspector === "function" ? inspector({ root: windowsRoot }) : null;
    if (!acl) {
      return {
        ok: false,
        code: BROWSER_SCRATCH_FAILURE.ACL,
        reason: `the windows acl of the owned ${target.label} path could not be inspected`,
        facts: null,
      };
    }
    const verdict = validateScratchAcl(acl, { currentUser: acl.currentUser ?? null });
    if (!verdict.ok) {
      return {
        ok: false,
        code: BROWSER_SCRATCH_FAILURE.ACL,
        reason: `the windows acl of the owned ${target.label} path is not exact: ${verdict.reasons.join(",")}`,
        facts: null,
      };
    }
    facts[target.label] = { windowsRoot, acl };
  }
  return { ok: true, code: null, reason: null, facts };
}

/**
 * The WINDOWS facts of the owned paths, inspected SEPARATELY.
 *
 * The child root, the profile directory and the extension directory are
 * three DIFFERENT paths: each one is converted on its own, inspected on its
 * own and compared with the exact ACL. A reparse point at ANY level is
 * fatal.
 */
export function inspectScratchWindowsFacts({
  paths = [],
  inspectAcl = null,
  toWindowsPath: pathAdapter = toWindowsPath,
}) {
  const inspector = inspectAcl ?? defaultAclInspector;
  const facts = {};
  for (const item of paths) {
    const label = item.label;
    const value = item.value;
    let windowsRoot = null;
    try {
      windowsRoot = pathAdapter ? pathAdapter(value) : null;
    } catch {
      windowsRoot = null;
    }
    if (!isCanonicalWindowsDrivePath(windowsRoot)) {
      return {
        ok: false,
        codes: [BROWSER_SCRATCH_FAILURE.PATH_CONVERSION],
        reason: `the owned ${label} path does not resolve to a canonical windows drive path`,
        facts: null,
      };
    }
    const acl = typeof inspector === "function" ? inspector({ root: windowsRoot }) : null;
    if (!acl) {
      return {
        ok: false,
        codes: [BROWSER_SCRATCH_FAILURE.ACL],
        reason: `the windows acl of the owned ${label} path could not be inspected`,
        facts: null,
      };
    }
    const verdict = validateScratchAcl(acl, { currentUser: acl.currentUser ?? null });
    if (!verdict.ok) {
      return {
        ok: false,
        codes: [BROWSER_SCRATCH_FAILURE.ACL],
        reason: `the windows acl of the owned ${label} path is not exact: ${verdict.reasons.join(",")}`,
        facts: null,
      };
    }
    facts[label] = { windowsRoot, acl };
  }
  return { ok: true, codes: [], reason: null, facts };
}

/**
 * The declaration of the children of a batch.
 *
 * The preflight child is always declared. The source children are declared
 * from the FROZEN order and never from a runtime guess.
 */
export function declareScratchChildren({ sources = [] } = {}) {
  const children = [{
    kind: BROWSER_SCRATCH_KIND.PREFLIGHT,
    childId: browserScratchChildId({ kind: BROWSER_SCRATCH_KIND.PREFLIGHT }),
    order: null,
    bvid: null,
  }];
  for (const source of sources) {
    const childId = browserScratchChildId({
      kind: BROWSER_SCRATCH_KIND.SOURCE,
      order: source.order,
      bvid: source.bvid,
    });
    if (!childId) continue;
    children.push({
      kind: BROWSER_SCRATCH_KIND.SOURCE,
      childId,
      order: String(source.order),
      bvid: source.bvid ?? null,
    });
  }
  return children;
}

/**
 * Create the OFFICIAL browser scratch BATCH of a candidate.
 *
 * The creation is TRANSACTIONAL: every failure after the first `mkdir`
 * rolls the whole batch back, so a failed preparation never retains a root.
 *
 * @returns {{ok: boolean, codes: string[], batch: object|null, reason: string|null}}
 */
export function createBrowserScratchBatch({
  runId = null,
  registrySha256 = null,
  sources = [],
  baseRoot = null,
  repositoryRoot = null,
  environment = process.env,
  platform = process.platform,
  evidenceRoots = [],
  applyAcl = null,
  inspectAcl = null,
  toWindowsPath: pathAdapter = toWindowsPath,
  mountDetector = null,
  randomSuffix = null,
  createdAtUtc = null,
  fsOps = null,
} = {}) {
  const files = fsOps ?? fs;
  const refuse = (code, text) => ({ ok: false, codes: [code], batch: null, reason: text });
  if (platform !== "linux") {
    return refuse(BROWSER_SCRATCH_FAILURE.MOUNT_INVALID, "the browser scratch is only supported on a WSL-mounted linux host");
  }
  const base = baseRoot ?? resolveScratchBaseRoot({ environment, repositoryRoot });
  if (!base) {
    return refuse(BROWSER_SCRATCH_FAILURE.MOUNT_INVALID, "the browser scratch base root could not be resolved");
  }
  const detectMount = mountDetector ?? isWindowsMountedPath;
  if (!detectMount(base)) {
    return refuse(BROWSER_SCRATCH_FAILURE.MOUNT_INVALID, "the browser scratch base must live under a WSL-mounted windows drive");
  }
  if (isDriveRoot(base)) {
    return refuse(BROWSER_SCRATCH_FAILURE.MOUNT_INVALID, "the browser scratch base may never be a bare drive root");
  }
  for (const evidenceRoot of evidenceRoots) {
    if (!evidenceRoot) continue;
    const resolvedEvidence = path.resolve(evidenceRoot);
    const resolvedBase = path.resolve(base);
    if (resolvedBase === resolvedEvidence || resolvedBase.startsWith(`${resolvedEvidence}${path.sep}`)) {
      return refuse(BROWSER_SCRATCH_FAILURE.OUTSIDE_EVIDENCE, "the browser scratch base may never live inside an evidence tree");
    }
  }
  const suffix = randomSuffix ?? randomBytes(8).toString("hex");
  const batchRoot = path.join(base, `${String(runId ?? "run").replace(/[^A-Za-z0-9._-]/g, "_")}-${suffix}`);
  if (files.existsSync(batchRoot)) {
    return refuse(BROWSER_SCRATCH_FAILURE.REUSED, "the browser scratch batch already exists: a batch is never reused");
  }

  const children = declareScratchChildren({ sources });
  const sourceChildren = children.filter((child) => child.kind === BROWSER_SCRATCH_KIND.SOURCE);
  if (sourceChildren.length !== sources.length) {
    return refuse(BROWSER_SCRATCH_FAILURE.MISSING, "a source child could not be declared");
  }

  // The TRANSACTIONAL creation: every failure after the first mkdir rolls
  // the whole batch back.
  const rollback = () => {
    try {
      files.rmSync(batchRoot, { recursive: true, force: true, maxRetries: 3 });
    } catch { /* the rollback is best effort */ }
  };

  try {
    files.mkdirSync(batchRoot, { recursive: true, mode: 0o700 });
    for (const child of children) {
      files.mkdirSync(path.join(batchRoot, child.childId), { recursive: true, mode: 0o700 });
      files.mkdirSync(path.join(batchRoot, child.childId, "profile"), { recursive: true, mode: 0o700 });
      files.mkdirSync(path.join(batchRoot, child.childId, "extension"), { recursive: true, mode: 0o700 });
    }
  } catch {
    rollback();
    return refuse(BROWSER_SCRATCH_FAILURE.PERMISSION, "the browser scratch batch could not be created");
  }

  // The restrictive WSL mode: applied and VERIFIED. A filesystem that
  // cannot carry it is recorded and the Windows ACL is then the enforcement.
  let permissionEnforcement = "wsl_mode_and_windows_acl";
  try {
    files.chmodSync(batchRoot, 0o700);
    for (const child of children) {
      files.chmodSync(path.join(batchRoot, child.childId), 0o700);
    }
  } catch {
    permissionEnforcement = "windows_acl";
  }
  const effectiveMode = (() => {
    try {
      return files.statSync(batchRoot).mode & 0o777;
    } catch {
      return null;
    }
  })();
  if (effectiveMode !== null && (effectiveMode & 0o077) !== 0) {
    permissionEnforcement = "windows_acl";
  }
  if (pathHasSymlink(batchRoot)) {
    rollback();
    return refuse(BROWSER_SCRATCH_FAILURE.SYMLINK, "the browser scratch batch traverses a symbolic link");
  }

  // The Windows ACL: the ONE policy is applied to EVERY target of the ONE
  // path list and then RE-INSPECTED on the SAME list, so the application
  // and the verification can never drift. Every target receives its own
  // protected DIRECT ACL: no target carries an inherited entry.
  //
  // The composition is TRANSACTIONAL: a conversion failure, an apply
  // failure or a re-inspection failure removes the WHOLE batch.
  const aclTargets = scratchAclTargets({
    batchRoot,
    childIds: children.map((child) => child.childId),
  });
  const applied = applyScratchAclTargets({
    targets: aclTargets,
    applyAcl,
    toWindowsPath: pathAdapter,
  });
  if (!applied.ok) {
    rollback();
    return refuse(applied.code, applied.reason);
  }
  const inspected = inspectScratchAclTargets({
    targets: aclTargets,
    inspectAcl,
    toWindowsPath: pathAdapter,
  });
  if (!inspected.ok) {
    rollback();
    return refuse(inspected.code, inspected.reason);
  }
  const batchWindowsRoot = ownedWindowsPath({ value: batchRoot, toWindowsPath: pathAdapter });
  const acl = inspected.facts?.batch?.acl ?? null;

  // The markers: the OWNER record of the batch and of every child. They
  // share the creation instant of the batch: the child timestamps are
  // inside the creation window by construction.
  const created = createdAtUtc ?? new Date().toISOString();
  const childDeclarations = children.map((child) => ({
    childId: child.childId,
    kind: child.kind,
    order: child.order,
    bvid: child.bvid,
    pathDigest: browserScratchPathDigest({
      root: path.join(batchRoot, child.childId),
      profileDir: path.join(batchRoot, child.childId, "profile"),
      fixtureDir: path.join(batchRoot, child.childId, "extension"),
    }),
    createdAtUtc: created,
  }));
  try {
    files.writeFileSync(
      path.join(batchRoot, BROWSER_SCRATCH_MARKER),
      `${JSON.stringify(buildScratchMarker({
        runId,
        registrySha256,
        kind: BROWSER_SCRATCH_KIND.BATCH,
        childId: path.basename(batchRoot),
        children: childDeclarations,
        createdAtUtc: created,
      }), null, 2)}\n`,
      { mode: 0o600 },
    );
    for (const child of children) {
      const marker = buildScratchMarker({
        runId,
        registrySha256,
        kind: child.kind,
        order: child.order,
        bvid: child.bvid,
        childId: child.childId,
        createdAtUtc: created,
      });
      files.writeFileSync(
        path.join(batchRoot, child.childId, BROWSER_SCRATCH_MARKER),
        `${JSON.stringify(marker, null, 2)}\n`,
        { mode: 0o600 },
      );
    }
  } catch {
    rollback();
    return refuse(BROWSER_SCRATCH_FAILURE.MARKER, "the browser scratch markers could not be written");
  }

  // The consumption state: the LIFECYCLE authority of the batch.
  const state = buildScratchState({
    runId,
    registrySha256,
    children: children.map((child) => ({ childId: child.childId, kind: child.kind })),
    updatedAtUtc: created,
  });
  const written = writeScratchState({ batchRoot, state, fsOps: files });
  if (!written.ok) {
    rollback();
    return refuse(BROWSER_SCRATCH_FAILURE.STATE, written.reason);
  }

  const batchChildren = {};
  for (const declaration of childDeclarations) {
    const childRoot = path.join(batchRoot, declaration.childId);
    const profileDir = path.join(childRoot, "profile");
    const fixtureDir = path.join(childRoot, "extension");
    const identity = browserScratchIdentity({
      root: childRoot,
      profileDir,
      fixtureDir,
      kind: declaration.kind,
      order: declaration.order,
      bvid: declaration.bvid,
      mountKind: "wsl_mounted_windows_drive",
      permissionEnforcement,
    });
    batchChildren[declaration.childId] = {
      childId: declaration.childId,
      kind: declaration.kind,
      order: declaration.order,
      bvid: declaration.bvid,
      root: childRoot,
      profileDir,
      fixtureDir,
      markerPath: path.join(childRoot, BROWSER_SCRATCH_MARKER),
      createdAtUtc: declaration.createdAtUtc,
      identity,
      identityDigest: browserScratchIdentityDigest(identity),
      pathDigest: declaration.pathDigest,
    };
  }

  const identity = browserScratchIdentity({
    root: batchRoot,
    profileDir: path.join(batchRoot, "profile"),
    fixtureDir: path.join(batchRoot, "extension"),
    kind: BROWSER_SCRATCH_KIND.BATCH,
    mountKind: "wsl_mounted_windows_drive",
    permissionEnforcement,
  });

  return {
    ok: true,
    codes: [],
    reason: null,
    batch: {
      root: batchRoot,
      windowsRoot: batchWindowsRoot,
      baseRoot: path.resolve(base),
      runId: runId ?? null,
      registrySha256: registrySha256 ?? null,
      identity,
      identityDigest: browserScratchIdentityDigest(identity),
      pathDigest: browserScratchBatchDigest({ root: batchRoot }),
      permissionEnforcement,
      aclPrincipals: (acl?.access ?? []).map((entry) => entry.principal),
      aclTargets: aclTargets.map((target) => target.label),
      createdAtUtc: created,
      createdAtMs: Date.parse(created),
      children: batchChildren,
      childIds: children.map((child) => child.childId),
    },
  };
}

/**
 * The child of a batch that matches a source.
 *
 * A missing child, an unknown child, a cross-source child and a stale
 * marker fail closed.
 */
export function resolveScratchChild({ batch, childId, order = null, bvid = null }) {
  if (!batch || !batch.children) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.MISSING], child: null, reason: "the browser scratch batch is absent" };
  }
  const child = batch.children[childId] ?? null;
  if (!child) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD], child: null, reason: "the browser scratch child is unknown" };
  }
  if (child.kind === BROWSER_SCRATCH_KIND.SOURCE) {
    if (order !== null && String(child.order) !== String(order)) {
      return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE], child: null, reason: "the browser scratch child belongs to another order" };
    }
    if (bvid !== null && String(child.bvid) !== String(bvid)) {
      return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE], child: null, reason: "the browser scratch child belongs to another source" };
    }
  }
  return { ok: true, codes: [], child, reason: null };
}

/**
 * The descriptor of a child that a process binds from the environment.
 *
 * It is derived from the BATCH root and the CHILD id: never from a path the
 * environment carries on its own.
 */
export function describeScratchChild({ batchRoot, childId }) {
  const root = path.join(path.resolve(batchRoot), childId);
  return {
    childId,
    root,
    profileDir: path.join(root, "profile"),
    fixtureDir: path.join(root, "extension"),
    markerPath: path.join(root, BROWSER_SCRATCH_MARKER),
  };
}

/**
 * Revalidate a child BEFORE private browser state is written.
 *
 * The SHAPE, the MARKER, the WINDOWS facts and the LIFECYCLE state are all
 * checked here, and each one of them is a separate authority.
 */
export function verifyScratchChild({
  child,
  expected = {},
  phase = BROWSER_SCRATCH_PHASE.PRE_FIXTURE,
  generatedSubtree = null,
  inspectAcl = null,
  toWindowsPath: pathAdapter = toWindowsPath,
  nowMs = Date.now(),
  fsOps = null,
}) {
  const files = fsOps ?? fs;
  const refuse = (codes, reason) => ({ ok: false, codes, reason, identity: null });
  if (!child || !child.root) {
    return refuse([BROWSER_SCRATCH_FAILURE.MISSING], "the browser scratch child is absent");
  }
  // The SHAPE authority.
  const shape = inspectScratchShape({ child, phase, generatedSubtree, fsOps: files });
  if (!shape.ok) {
    return refuse(shape.codes, shape.reason);
  }
  // The MARKER authority.
  const marker = readScratchMarker({ markerPath: child.markerPath, fsOps: files });
  if (!marker) {
    return refuse([BROWSER_SCRATCH_FAILURE.MARKER], "the browser scratch marker is absent or malformed");
  }
  const window = expected.window ?? null;
  const markerVerdict = validateScratchMarker({
    marker,
    keys: CHILD_MARKER_KEYS,
    kind: child.kind,
    expected: {
      runId: expected.runId ?? null,
      registrySha256: expected.registrySha256 ?? null,
      order: expected.order ?? null,
      bvid: expected.bvid ?? null,
      childId: child.childId,
    },
    window,
    nowMs,
  });
  if (!markerVerdict.ok) {
    return refuse(
      [markerVerdict.code ?? BROWSER_SCRATCH_FAILURE.MARKER],
      `the browser scratch marker is not exact: ${markerVerdict.reasons.join(",")}`,
    );
  }
  // The REPLAY check: the marker timestamp must be the declared one.
  if (expected.declaredCreatedAtUtc && marker.createdAtUtc !== expected.declaredCreatedAtUtc) {
    return refuse([BROWSER_SCRATCH_FAILURE.MARKER], "the browser scratch marker was replayed");
  }
  // The WINDOWS authority: the child root, the profile and the extension
  // are inspected SEPARATELY.
  const windows = inspectScratchWindowsFacts({
    paths: [
      { label: "child", value: child.root },
      { label: "profile", value: child.profileDir },
      { label: "extension", value: child.fixtureDir },
    ],
    inspectAcl,
    toWindowsPath: pathAdapter,
  });
  if (!windows.ok) {
    return refuse(windows.codes, windows.reason);
  }
  const identity = browserScratchIdentity({
    root: child.root,
    profileDir: child.profileDir,
    fixtureDir: child.fixtureDir,
    kind: child.kind,
    order: child.order ?? marker.order ?? null,
    bvid: child.bvid ?? marker.bvid ?? null,
    mountKind: "wsl_mounted_windows_drive",
    permissionEnforcement: "windows_acl",
  });
  return {
    ok: true,
    codes: [],
    reason: null,
    identity,
    identityDigest: browserScratchIdentityDigest(identity),
    shape: shape.facts,
    windows: windows.facts,
  };
}

/**
 * Remove ONE owned source child.
 *
 * Only this child is removed and its absence is proved. A failure is
 * TERMINAL: the child may hold Cookie state.
 */
export function removeScratchChild({ child, fsOps = null } = {}) {
  const files = fsOps ?? fs;
  if (!child?.root) {
    return { ok: true, removed: true, reason: null };
  }
  try {
    files.rmSync(child.root, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    return { ok: false, removed: false, reason: "the owned browser scratch child could not be removed" };
  }
  if (files.existsSync(child.root)) {
    return { ok: false, removed: false, reason: "the owned browser scratch child is still present after its removal" };
  }
  return { ok: true, removed: true, reason: null };
}

/**
 * Remove the OWNED batch root.
 *
 * Only this run's batch root is removed and its absence is proved. There is
 * never a broad directory removal.
 */
export function removeScratchBatch({ batch, fsOps = null } = {}) {
  const files = fsOps ?? fs;
  if (!batch?.root) {
    return { ok: true, removed: true, reason: null };
  }
  try {
    files.rmSync(batch.root, { recursive: true, force: true, maxRetries: 3 });
  } catch {
    return { ok: false, removed: false, reason: "the owned browser scratch batch could not be removed" };
  }
  if (files.existsSync(batch.root)) {
    return { ok: false, removed: false, reason: "the owned browser scratch batch is still present after its removal" };
  }
  return { ok: true, removed: true, reason: null };
}

/**
 * The TERMINAL decision of a scratch cleanup.
 *
 * A cleanup failure is TERMINAL: the child may hold Cookie state, so the
 * disposition becomes `failed`, the code is the canonical scratch cleanup
 * code and the exit is non-zero. The decision has ONE owner, so the runner
 * and the preparation agree.
 */
export function scratchCleanupDisposition({ removal } = {}) {
  const ok = removal?.ok === true;
  return {
    ok,
    disposition: ok ? null : "failed",
    failureCode: ok ? null : BROWSER_SCRATCH_FAILURE.CLEANUP,
    exitCode: ok ? 0 : 1,
  };
}

/**
 * The binding of the batch and of the child that a process consumes.
 *
 * The BATCH root and its digest are the PARITY TOKEN between the
 * preparation, the preflight and the source runners. The CHILD id selects
 * the one directory this process may use and may delete.
 */
export function browserScratchBindingFromEnvironment({
  environment = process.env,
  nowMs = Date.now(),
  fsOps = null,
} = {}) {
  const files = fsOps ?? fs;
  const batchRootRaw = environment[BROWSER_SCRATCH_ENV] || null;
  const expectedBatchDigest = environment[BROWSER_SCRATCH_IDENTITY_ENV] || null;
  const childId = environment[BROWSER_SCRATCH_CHILD_ENV] || null;
  if (!batchRootRaw) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.MISSING],
      binding: null,
      reason: "the browser scratch binding is absent",
    };
  }
  if (!expectedBatchDigest) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.MISSING],
      binding: null,
      reason: "the browser scratch batch digest is absent",
    };
  }
  if (!childId || !/^[A-Za-z0-9._-]+$/.test(childId)) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD],
      binding: null,
      reason: "the browser scratch child id is absent or malformed",
    };
  }
  const batchRoot = path.resolve(batchRootRaw);
  const recomputedBatchDigest = browserScratchBatchDigest({ root: batchRoot });
  if (recomputedBatchDigest !== expectedBatchDigest) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.DRIFTED],
      binding: null,
      reason: "the browser scratch batch root does not match the prepared digest",
    };
  }
  const child = describeScratchChild({ batchRoot, childId });
  const binding = {
    batchRoot,
    batchDigest: expectedBatchDigest,
    childId,
    root: child.root,
    profileDir: child.profileDir,
    fixtureDir: child.fixtureDir,
    markerPath: child.markerPath,
    childDigest: browserScratchPathDigest({
      root: child.root,
      profileDir: child.profileDir,
      fixtureDir: child.fixtureDir,
    }),
  };
  // The BATCH MARKER declares the children of this batch. An UNDECLARED
  // child, a STALE marker and a child whose declared digest does not match
  // the recomputed one are all refusals.
  const batchMarker = readScratchMarker({ markerPath: path.join(batchRoot, BROWSER_SCRATCH_MARKER), fsOps: files });
  // The LIFECYCLE state is read FIRST: a child that was already consumed
  // has no marker on disk and the batch validation must know it.
  const state = readScratchState({ batchRoot, fsOps: files });
  const batchVerdict = validateBatchMarker({
    marker: batchMarker,
    nowMs,
    batchRoot,
    state,
    fsOps,
  });
  if (!batchVerdict.ok) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.MARKER],
      binding,
      reason: `the browser scratch batch marker is not exact: ${batchVerdict.reasons.join(",")}`,
    };
  }
  const declared = (batchMarker.children ?? []).find((entry) => entry?.childId === childId) ?? null;
  if (!declared) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD],
      binding,
      reason: "the browser scratch child is not declared by this batch",
    };
  }
  if (declared.pathDigest && declared.pathDigest !== binding.childDigest) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.DRIFTED],
      binding,
      reason: "the browser scratch child does not match the declared digest",
    };
  }
  // The LIFECYCLE authority: a consumed or a closing child may never be
  // bound again, even if its directory was recreated.
  const stateVerdict = validateScratchState({
    state,
    expected: { runId: batchMarker.runId, registrySha256: batchMarker.registrySha256 },
  });
  if (!stateVerdict.ok) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.STATE],
      binding,
      reason: `the browser scratch consumption state is not exact: ${stateVerdict.reasons.join(",")}`,
    };
  }
  const stateEntry = (state.children ?? []).find((entry) => entry?.childId === childId) ?? null;
  if (!stateEntry) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD],
      binding,
      reason: "the browser scratch child is not declared by the consumption state",
    };
  }
  if (stateEntry.state !== BROWSER_SCRATCH_STATE.DECLARED) {
    return {
      ok: false,
      codes: [BROWSER_SCRATCH_FAILURE.CONSUMED],
      binding,
      reason: `the browser scratch child was already ${stateEntry.state}`,
    };
  }
  const verdict = verifyBrowserScratchBinding({ binding, identityDigest: expectedBatchDigest });
  return { ...verdict, binding };
}

/**
 * Verify the binding of a batch and of its child.
 *
 * The preflight and the source child compare the SAME batch identity: a
 * missing, stale, reused or drifted binding fails closed.
 */
export function verifyBrowserScratchBinding({ binding, identityDigest = null } = {}) {
  if (!binding || typeof binding !== "object") {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.MISSING], reason: "the browser scratch binding is absent" };
  }
  if (!binding.batchRoot || !binding.childId) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.MISSING], reason: "the browser scratch binding is incomplete" };
  }
  if (!fs.existsSync(binding.batchRoot)) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.MISSING], reason: "the browser scratch batch root is absent" };
  }
  if (pathHasSymlink(binding.batchRoot) || pathHasSymlink(binding.root)) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.SYMLINK], reason: "the browser scratch root traverses a symbolic link" };
  }
  if (identityDigest && binding.batchDigest && binding.batchDigest !== identityDigest) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.DRIFTED], reason: "the browser scratch identity does not match the prepared identity" };
  }
  // The PARITY token: the digest is recomputed from the paths the child was
  // given, so a different root is a drift.
  const recomputed = browserScratchBatchDigest({ root: binding.batchRoot });
  if (identityDigest && recomputed !== identityDigest) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.DRIFTED], reason: "the browser scratch paths do not match the prepared digest" };
  }
  if (!fs.existsSync(binding.root)) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.MISSING], reason: "the browser scratch child root is absent" };
  }
  return { ok: true, codes: [], reason: null };
}

/**
 * The environment that binds ONE child of a batch.
 *
 * Only the batch identity and the matching child id are injected: a process
 * never learns the path of another child's private state.
 */
export function scratchChildEnvironment({ batch, childId, environment = process.env } = {}) {
  const next = { ...environment };
  if (!batch?.root) return next;
  next[BROWSER_SCRATCH_ENV] = path.resolve(batch.root);
  next[BROWSER_SCRATCH_IDENTITY_ENV] = batch.pathDigest;
  next[BROWSER_SCRATCH_CHILD_ENV] = childId;
  return next;
}
