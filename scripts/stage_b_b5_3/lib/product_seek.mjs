// Private bounded bridge to the sealed Runtime's single seek digest owner.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalByteLength, parseStrictJson } from "./strict_json.mjs";

export const PRODUCT_SEEK_SOURCE = fileURLToPath(new URL("./python/product_seek.py", import.meta.url));
export const PRODUCT_SEEK_TRANSPORT = Object.freeze({
  inputBytes: 16777216, outputBytes: 65536, stderrBytes: 8192, milliseconds: 20000,
});
const VERSION = "navia-product-seek-digests/private-v1";

export class ProductSeekError extends Error {
  constructor(code) {
    super("The sealed product seek owner could not provide a bounded digest batch.");
    this.code = "B6_CAPTURE_SEEK_UNCLOSED";
    this.reason = code;
  }
}

function roots(contractRoot, runtimeSourceRoot) {
  if (typeof contractRoot !== "string" || !path.isAbsolute(contractRoot)) {
    throw new ProductSeekError("B6_SEEK_OWNER_MISSING");
  }
  let contracts = path.resolve(contractRoot);
  if (["acceptance", "product"].includes(path.basename(contracts))) contracts = path.dirname(contracts);
  if (runtimeSourceRoot !== undefined && runtimeSourceRoot !== null) {
    if (typeof runtimeSourceRoot !== "string" || !path.isAbsolute(runtimeSourceRoot)) {
      throw new ProductSeekError("B6_SEEK_OWNER_MISSING");
    }
    return { contracts, runtime: path.resolve(runtimeSourceRoot) };
  }
  const repository = path.resolve(contracts, "../../../../..");
  if (path.join(repository, "docs/active/project/contracts/gc-b6ae") !== contracts) {
    throw new ProductSeekError("B6_SEEK_OWNER_MISSING");
  }
  return { contracts, runtime: path.join(repository, "services/local-runtime") };
}

function invoke(targets, { preparedPythonPath, contractRoot, runtimeSourceRoot,
  spawnSyncImpl = spawnSync, transport = PRODUCT_SEEK_TRANSPORT } = {}) {
  if (typeof preparedPythonPath !== "string" || !path.isAbsolute(preparedPythonPath)) {
    throw new ProductSeekError("B6_SEEK_OWNER_MISSING");
  }
  const owner = roots(contractRoot, runtimeSourceRoot);
  const envelope = { version: VERSION, targets };
  let input;
  try {
    if (canonicalByteLength(envelope) > transport.inputBytes) throw new Error("limit");
    input = Buffer.from(JSON.stringify(envelope), "utf8");
    if (input.length > transport.inputBytes) throw new Error("limit");
    parseStrictJson(input);
  } catch {
    throw new ProductSeekError("B6_SEEK_INPUT_INVALID");
  }
  let result;
  try {
    // spawnSync owns timeout/pipe errors and returns only after the child is reaped.
    result = spawnSyncImpl(preparedPythonPath, ["-I", "-B", PRODUCT_SEEK_SOURCE], {
      input, timeout: transport.milliseconds, killSignal: "SIGKILL", maxBuffer: transport.outputBytes,
      env: { LC_ALL: "C.UTF-8", PYTHONDONTWRITEBYTECODE: "1", no_proxy: "*",
        NAVIA_DISPLAY_CONTRACT_ROOT: owner.contracts, NAVIA_SEEK_RUNTIME_SOURCE_ROOT: owner.runtime },
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch {
    throw new ProductSeekError("B6_SEEK_OWNER_FAILED");
  }
  if (result.error || result.signal || result.status !== 0
      || !Buffer.isBuffer(result.stdout) || result.stdout.length > transport.outputBytes
      || !Buffer.isBuffer(result.stderr) || result.stderr.length > transport.stderrBytes) {
    throw new ProductSeekError("B6_SEEK_OWNER_FAILED");
  }
  let response;
  try { response = parseStrictJson(result.stdout); }
  catch { throw new ProductSeekError("B6_SEEK_OWNER_INVALID"); }
  if (!response || Object.keys(response).sort().join(",") !== "digests,version"
      || response.version !== VERSION || !Array.isArray(response.digests)
      || response.digests.length !== targets.length
      || response.digests.some((value) => typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))) {
    throw new ProductSeekError("B6_SEEK_OWNER_INVALID");
  }
  return response.digests;
}

export function productSeekTargetDigests(targets, options) {
  if (!Array.isArray(targets) || targets.length < 2 || targets.length > 12) {
    throw new ProductSeekError("B6_SEEK_INPUT_INVALID");
  }
  return invoke(targets, options);
}

// Preserve the old import name for single-vector callers, without a local algorithm.
export function seekTargetSha256(target, options) {
  return invoke([target], options)[0];
}
