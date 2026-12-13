// The PRE-GRANTED extension fixture.
//
// The product extension declares its host permissions and the `cookies`
// permission as OPTIONAL, so the product asks for them through a NATIVE
// Chrome prompt that no automation can answer. The visible canary has always
// solved this with a test fixture: a copy of the built bundle whose manifest
// carries the same permissions as REQUIRED ones.
//
// This module is that fixture builder. It is the CANARY's own logic, moved
// here so the B-5 runner and the canary share ONE implementation.
//
// The promotion is FROZEN and narrow:
//   * every `optional_host_permissions` entry becomes a `host_permissions`
//     entry — the same origins, nothing new;
//   * only `cookies` is promoted out of `optional_permissions`;
//   * no bogus permission name is ever added.
//
// The product bundle on disk is NEVER modified: the fixture is an owned copy.

import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** The ONE permission that is promoted out of `optional_permissions`. */
export const PROMOTED_PERMISSION = "cookies";

function assertOwnedDirectory(current, owner, exact = false) {
  if (!current.isDirectory() || current.dev !== owner.dev || current.uid !== owner.uid
      || (exact && current.ino !== owner.ino)) {
    throw new Error("fixture directory ownership changed");
  }
}

function makeCopyRemovable(directory, owner, exact = false) {
  const before = fs.lstatSync(directory, { bigint: true });
  assertOwnedDirectory(before, owner, exact);
  const fd = fs.openSync(directory, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
  try {
    const current = fs.fstatSync(fd, { bigint: true });
    assertOwnedDirectory(current, before, true);
    if ((current.mode & 0o700n) !== 0o700n) fs.fchmodSync(fd, 0o700);
    // Sealed directories may retain their read-only modes in the copy. Only
    // unlock copied directories here; symlink entries are removed as links.
    const anchored = process.platform === "linux" ? `/proc/self/fd/${fd}` : directory;
    for (const entry of fs.readdirSync(anchored, { withFileTypes: true })) {
      if (entry.isDirectory()) makeCopyRemovable(path.join(anchored, entry.name), owner);
    }
  } finally {
    fs.closeSync(fd);
  }
}

function readCopiedManifest(manifestPath) {
  const fd = fs.openSync(manifestPath, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error("fixture manifest is not an owned regular file");
    return { bytes: fs.readFileSync(fd), mode: stat.mode & 0o777 };
  } finally {
    fs.closeSync(fd);
  }
}

function permissions(manifest, field) {
  const entries = manifest[field];
  if (entries === undefined) return [];
  if (!Array.isArray(entries) || entries.some(entry => typeof entry !== "string")) {
    throw new Error(`invalid fixture manifest ${field}`);
  }
  return entries;
}

/**
 * Build the pre-granted fixture of the built extension bundle.
 *
 * @param {string} srcDir the built bundle (read-only)
 * @param {string} parentDir the owned parent directory
 * @returns {{fixturePath: string, originalSha: string, modifiedSha: string, merged: string[]}}
 */
export function buildPregrantedFixture(srcDir, parentDir = os.tmpdir()) {
  fs.mkdirSync(parentDir, { recursive: true, mode: 0o700 });
  const dst = fs.mkdtempSync(path.join(parentDir, "navia-b5-3-ext-"));
  const owner = fs.lstatSync(dst, { bigint: true });
  const checkRoot = () => {
    const current = fs.lstatSync(dst, { bigint: true });
    assertOwnedDirectory(current, owner, true);
    return current;
  };
  try {
    execFileSync("cp", ["-r", "--", `${srcDir}/.`, dst]);
    if ((checkRoot().mode & 0o777n) !== 0o700n) {
      const rootFd = fs.openSync(dst, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
      try {
        assertOwnedDirectory(fs.fstatSync(rootFd, { bigint: true }), owner, true);
        fs.fchmodSync(rootFd, 0o700);
      } finally {
        fs.closeSync(rootFd);
      }
    }
    const manifestPath = path.join(dst, "manifest.json");
    if (!fs.lstatSync(manifestPath, { throwIfNoEntry: false })) {
      throw new Error(`fixture source missing manifest: ${srcDir}`);
    }
    const { bytes, mode } = readCopiedManifest(manifestPath);
    const originalSha = createHash("sha256").update(bytes).digest("hex");
    const original = JSON.parse(bytes.toString("utf8"));
    if (!original || typeof original !== "object" || Array.isArray(original)) {
      throw new Error("invalid fixture manifest object");
    }
    const required = permissions(original, "permissions");
    const optional = permissions(original, "optional_permissions");
    if (!required.includes(PROMOTED_PERMISSION) && !optional.includes(PROMOTED_PERMISSION)) {
      throw new Error("fixture source does not declare cookies");
    }
    const merged = Array.from(new Set([
      ...permissions(original, "host_permissions"),
      ...permissions(original, "optional_host_permissions"),
    ]));
    delete original.optional_host_permissions;
    original.host_permissions = merged;

    const filteredOptional = optional.filter(permission => permission !== PROMOTED_PERMISSION);
    if (filteredOptional.length === 0) {
      delete original.optional_permissions;
    } else {
      original.optional_permissions = filteredOptional;
    }
    original.permissions = Array.from(new Set([...required, PROMOTED_PERMISSION]));

    const replacement = path.join(dst, `.manifest-${randomUUID()}.tmp`);
    const fd = fs.openSync(replacement, "wx", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(original, null, 2));
      fs.fchmodSync(fd, mode);
    } finally {
      fs.closeSync(fd);
    }
    checkRoot();
    fs.renameSync(replacement, manifestPath);
    const modifiedSha = createHash("sha256").update(readCopiedManifest(manifestPath).bytes).digest("hex");
    return { fixturePath: dst, originalSha, modifiedSha, merged };
  } catch (error) {
    try {
      makeCopyRemovable(dst, owner, true);
      checkRoot();
      fs.rmSync(dst, { recursive: true, force: false });
    } catch (cleanupError) {
      throw new AggregateError([error, cleanupError], "fixture construction and owned cleanup failed");
    }
    throw error;
  }
}

/**
 * Prove that a fixture manifest carries the promoted permissions.
 *
 * It is the OFFLINE proof that the visible run needs no native prompt.
 */
export function inspectPregrantedManifest(manifestPath) {
  if (!fs.existsSync(manifestPath)) {
    return { present: false, cookiesRequired: false, optionalHostPermissions: 0 };
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  return {
    present: true,
    cookiesRequired: (manifest.permissions || []).includes(PROMOTED_PERMISSION),
    cookiesOptional: (manifest.optional_permissions || []).includes(PROMOTED_PERMISSION),
    optionalHostPermissions: (manifest.optional_host_permissions || []).length,
    hostPermissions: (manifest.host_permissions || []).length,
  };
}
