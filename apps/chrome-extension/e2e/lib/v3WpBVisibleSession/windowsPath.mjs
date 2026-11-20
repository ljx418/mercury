/**
 * The WINDOWS PATH ADAPTER of the owned browser plane.
 *
 * ONE owner for the conversion of an owned WSL path into a Windows path and
 * for the question "is this a canonical local Windows drive path?".
 *
 * The conversion is `wslpath -w`. It is deliberately narrow and free of any
 * side effect: it starts no browser, it opens no window and it touches no
 * product state, so the acceptance harness may use it OFFLINE.
 *
 * A UNC path is NOT a canonical drive path: `wslpath -w` maps a WSL-native
 * directory (`/tmp/...`) to a UNC location, and neither a Chrome profile nor
 * an unpacked extension can live on one. A WSL path (`/mnt/c/...`) is not a
 * Windows path either, and a null-like value is no path at all.
 */

import { spawnSync } from "node:child_process";

/**
 * The variable that carries the owned Windows target to a Windows child.
 *
 * It is the ONLY channel: the target never enters the PowerShell source, a
 * shell text, a log line or an evidence file.
 */
export const WINDOWS_CHILD_TARGET_VARIABLE = "NAVIA_B6_SCRATCH_ACL_TARGET";

/**
 * The declaration of one variable in `WSLENV`.
 *
 * WSL forwards a Linux environment variable to a Windows child ONLY when
 * `WSLENV` declares it. The unrelated declarations are preserved, a
 * duplicated declaration of the SAME variable is removed, and the new
 * declaration carries NO flag: a canonical Windows drive path needs no
 * path conversion, so the `/p` conversion is never applied to it.
 *
 * @param {{variable: string, wslenv?: string}} options
 * @returns {string} the new `WSLENV` value
 */
export function declareWslEnvVariable({ variable, wslenv = "" } = {}) {
  const name = String(variable ?? "").trim();
  const existing = String(wslenv ?? "");
  if (!name) return existing;
  const entries = existing
    .split(":")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const kept = entries.filter((entry) => entry.split("/")[0] !== name);
  kept.push(name);
  return kept.join(":");
}

/**
 * The environment of a Windows child.
 *
 * It is the ONE owner of the bridge: the target variable is set AND
 * declared in `WSLENV`, so the Windows host really receives it.
 *
 * @param {{target: string, variable?: string, environment?: object}} options
 * @returns {object} the environment of the child
 */
export function buildWindowsChildEnvironment({
  target,
  variable = WINDOWS_CHILD_TARGET_VARIABLE,
  environment = process.env,
} = {}) {
  const next = { ...environment };
  const name = String(variable ?? "").trim();
  if (!name) return next;
  next[name] = target;
  next.WSLENV = declareWslEnvVariable({
    variable: name,
    wslenv: environment?.WSLENV ?? "",
  });
  return next;
}

/**
 * TRUE when a value is a canonical local Windows drive path.
 *
 * A `/mnt/...` path, a UNC path, an empty value and a null-like value are
 * all refused. Only `C:/...` (in either slash direction) is accepted.
 */
export function isCanonicalWindowsDrivePath(value) {
  if (typeof value !== "string") return false;
  const text = value.trim();
  if (!text) return false;
  const lowered = text.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return false;
  if (text.startsWith("/")) return false;
  if (text.startsWith("\\")) return false;
  return /^[A-Za-z]:\//.test(text.replaceAll("\\", "/"));
}

/**
 * Convert an owned WSL path into a Windows path.
 *
 * The result uses FORWARD slashes, so it is directly comparable with the
 * canonical drive-path shape. A conversion failure is an exception: the
 * caller maps it to a stable code and never to a message.
 */
export function toWindowsPath(filePath) {
  const result = spawnSync("wslpath", ["-w", String(filePath)], { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`wslpath failed for the owned path: ${result.stderr || result.stdout}`);
  }
  return String(result.stdout).trim().replaceAll("\\", "/");
}
