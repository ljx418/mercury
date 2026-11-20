// Sealed normal-context handoff fixture with an authored runner boundary and
// authored managed-tool/ASR/extension dependency artifacts. Real identity owners
// check those artifacts; this is not media-tool or model-capability proof.
// The owned composition's SQLite copy receives explicit metadata-only fixture
// selection (no credential, Provider call or qualification claim). Node/Python/
// software bindings, preparation, guards and snapshot sequencer remain actual.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  buildExecutionClosureManifest, executionClosureManifestDefects,
  EXECUTION_CLOSURE_ROOTS, materializeExecutionSnapshot, verifyExecutionSnapshot,
} from "../../lib/execution_closure.mjs";
import { buildCandidateLock, candidateEnvironment, prepareCandidate } from "../../lib/candidate_prepare.mjs";
import { CANDIDATE_DEPENDENCY_ENV, resolveRuntimePython } from "../../lib/candidate_dependencies.mjs";
import { BROWSER_TRANSPORT, resolveBrowserTransportAuthority, verifyBrowserTransportAuthority } from "../../lib/browser_launch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX, RESERVE_SOURCES } from "../../lib/registry.mjs";
import { createProductState } from "./b6j_dependency_fixture.mjs";


export function bootstrapHandoffProviderMetadata(database, preparedPythonPath, {
  providerId = "owned-offline-handoff-metadata",
  adapterKind = "owned-offline-metadata",
} = {}) {
  // Authored identity facts only: a Runtime with no Provider work correctly
  // leaves these settings empty. Never alter the original composition DB.
  const source = String.raw`
import json, sqlite3, sys
connection = sqlite3.connect(sys.argv[1])
with connection:
    connection.execute("CREATE TABLE IF NOT EXISTS vision_providers (id TEXT PRIMARY KEY, adapter_kind TEXT NOT NULL, name TEXT NOT NULL, base_url TEXT NOT NULL, model TEXT NOT NULL, secret_ref TEXT NOT NULL, secret_storage TEXT NOT NULL, test_status_json TEXT, enabled INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)")
    connection.execute("CREATE TABLE IF NOT EXISTS vision_provider_settings (singleton INTEGER PRIMARY KEY CHECK(singleton=1), selected_provider_id TEXT, updated_at TEXT NOT NULL)")
    provider = sys.argv[2]
    instant = "2026-01-01T00:00:00.000Z"
    connection.execute("INSERT INTO vision_providers VALUES (?,?,?,?,?,?,?,?,?,?,?)", (
        provider, sys.argv[3], "Owned handoff identity artifact",
        "https://example.invalid/never-called", "owned-offline-metadata-model",
        "owned-fixture-no-secret", "unavailable",
        json.dumps({"status": "ok", "fixture": "metadata-only-not-capability-proof"}),
        1, instant, instant,
    ))
    connection.execute("INSERT INTO vision_provider_settings VALUES (1,?,?) ON CONFLICT(singleton) DO UPDATE SET selected_provider_id=excluded.selected_provider_id,updated_at=excluded.updated_at", (provider, instant))
connection.close()
print("owned-metadata-ready")
`;
  const result = spawnSync(preparedPythonPath, ["-I", "-B", "-c", source, database, providerId, adapterKind], {
    encoding: "utf8", timeout: 10000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"],
  });
  assert.equal(result.error, undefined, "owned metadata bootstrap must terminate normally");
  assert.equal(result.signal, null, "owned metadata bootstrap must not require an outer kill");
  assert.equal(result.status, 0, "owned metadata bootstrap failed; no Provider was called");
  assert.equal(result.stdout.trim(), "owned-metadata-ready");
}

/** Owned prerequisite identities, never a model or Provider qualification. */
export function createOwnedPrerequisiteState({ repoRoot, environment = process.env, readiness = false } = {}) {
  const state = createProductState("navia-owned-prerequisites-");
  // makeTempRoot registered this root before any operation below may fail.
  const interpreter = resolveRuntimePython({ toolRoot: repoRoot, environment });
  assert.equal(interpreter.identity.present, true, "the explicitly prepared interpreter must exist");
  assert.equal(interpreter.identity.executable, true);
  fs.unlinkSync(state.database); // createProductState deliberately defaults to a text identity artifact.
  bootstrapHandoffProviderMetadata(state.database, interpreter.path, {
    providerId: "minimax-cn-openai-vision", adapterKind: "minimax_chat_completions",
  });
  const modelRoot = path.join(state.asr, "models", "funasr-sensevoice-small-q8");
  fs.mkdirSync(modelRoot, { recursive: true, mode: 0o700 });
  for (const name of ["llama-funasr-sensevoice", "sensevoice-small-q8.gguf", "fsmn-vad.gguf"]) {
    fs.writeFileSync(path.join(modelRoot, name), "identity-only; not executable model capability\n", {
      mode: name === "llama-funasr-sensevoice" ? 0o700 : 0o600,
    });
  }
  const next = {
    ...environment, ...state.environment,
    NAVIA_RUNTIME_PYTHON: interpreter.path,
    NAVIA_VISION_PROVIDER_DB_PATH: state.database,
    NAVIA_WP_B_EXTENSION_ROOT: path.join(repoRoot, "apps/chrome-extension/chrome-mv3-unpacked"),
  };
  if (readiness) {
    // Only the operator supplies catalog-verified owned bytes. No host fallback,
    // installation or synthetic ready state is permitted in this stronger case.
    const root = environment.NAVIA_TEST_PREFLIGHT_ASR_ROOT;
    const owned = environment.NAVIA_VALIDATION_ROOT;
    assert.ok(root && owned, "real readiness requires explicit owned verified ASR assets");
    const realRoot = fs.realpathSync(root);
    assert.ok(realRoot.startsWith(fs.realpathSync(owned) + path.sep), "ASR readiness assets must be owned");
    assert.ok(environment.NAVIA_MEDIA_TOOL_ROOT, "real readiness requires the verified managed tool root");
    next.NAVIA_ASR_ROOT = realRoot;
    next.NAVIA_MEDIA_TOOL_ROOT = environment.NAVIA_MEDIA_TOOL_ROOT;
  }
  return { ...state, environment: next };
}


export function prepareSealedV2Handoff({ repoRoot, composition, environment, preparedPythonPath, onCleanup }) {
  assert.equal(process.platform, "linux", "this owned offline fixture requires the approved Linux plan");
  assert.equal(typeof onCleanup, "function", "the caller must own cleanup even when preparation refuses");
  assert.ok(path.isAbsolute(preparedPythonPath), "an explicit prepared interpreter is required");
  const cloneRoot = path.join(composition.root, "handoff-repository");
  const original = buildExecutionClosureManifest({ repoRoot, runId: composition.lock.runId });
  assert.deepEqual(executionClosureManifestDefects(original), { ok: true, codes: [] });
  const cloned = materializeExecutionSnapshot({
    manifest: original, repoRoot, toolRoot: repoRoot, snapshotRoot: cloneRoot,
  });
  assert.equal(cloned.ok, true, `owned source clone refused: ${cloned.codes.join(",")}`);
  // Third-party software remains an identified tool binding, never copied
  // historical product state. The execution owner excludes .venv from code.
  fs.symlinkSync(path.join(repoRoot, "services/local-runtime/.venv"),
    path.join(cloneRoot, "services/local-runtime/.venv"), "dir");
  for (const entry of EXECUTION_CLOSURE_ROOTS) {
    fs.mkdirSync(path.join(cloneRoot, entry.relative), { recursive: true, mode: 0o700 });
  }
  const runnerRelative = "scripts/stage_b_b5_3/run_one_bvid.mjs";
  const authoredPath = path.join(repoRoot, "scripts/stage_b_b5_3/test/_fixtures/v2_sequencer_source.mjs");
  const authored = fs.readFileSync(authoredPath, "utf8");
  assert.equal((authored.match(/from "\.\.\/\.\.\/lib\//g) ?? []).length, 3);
  const runnerBytes = Buffer.from(authored.replaceAll('from "../../lib/', 'from "./lib/'), "utf8");
  fs.writeFileSync(path.join(cloneRoot, runnerRelative), runnerBytes, { mode: 0o600 });
  const sequencerRelative = "scripts/stage_b_b5_3/sequencer.mjs";
  const sequencerBytes = fs.readFileSync(path.join(repoRoot, sequencerRelative));
  assert.deepEqual(fs.readFileSync(path.join(cloneRoot, sequencerRelative)), sequencerBytes);

  // These are identity-test artifacts, not functioning media tools/models.
  const state = createProductState("navia-b6ae-handoff-dependencies-");
  onCleanup(() => fs.rmSync(state.root, { recursive: true, force: true }));
  const providerSource = composition.environment.NAVIA_WP_B_VISION_PROVIDER_DB;
  assert.ok(providerSource && path.resolve(providerSource).startsWith(composition.root + path.sep),
    "only this composition's authored SQLite metadata may be consumed");
  const originalMetadata = fs.readFileSync(providerSource);
  fs.copyFileSync(providerSource, state.database);
  fs.chmodSync(state.database, 0o600);
  bootstrapHandoffProviderMetadata(state.database, preparedPythonPath);
  assert.deepEqual(fs.readFileSync(providerSource), originalMetadata,
    "metadata bootstrap must not change the original composition database");
  const baseEnvironment = {
    ...environment, ...state.environment,
    [CANDIDATE_DEPENDENCY_ENV.RUNTIME_PYTHON]: preparedPythonPath,
    NAVIA_VISION_PROVIDER_DB_PATH: state.database,
  };
  // The caller removes ambient Cookie/authorization/browser authority bindings.
  // Both Provider DB variables above are replaced with the owned SQLite copy;
  // an ambient browser executable cannot select a historical browser plan.
  delete baseEnvironment.NAVIA_BROWSER_EXECUTABLE;
  const linux = resolveBrowserTransportAuthority({ environment: baseEnvironment, platform: process.platform });
  assert.equal(linux.ok, true);
  assert.equal(linux.authority.transportClass, BROWSER_TRANSPORT.LINUX_PLAYWRIGHT);
  assert.equal(linux.authority.scratchRequired, false);
  const prepared = prepareCandidate({
    repoRoot: cloneRoot, toolRoot: cloneRoot, privateRoot: composition.privateRoot,
    runId: composition.lock.runId, registrySha256: ACTIVE_REGISTRY_SHA256,
    sources: FROZEN_SIX, environment: baseEnvironment,
    // No providerMetadataProbe override: preparation and children must load
    // this explicit metadata-only SQLite artifact through the real probe.
  });
  assert.equal(prepared.ok, true, `sealed handoff identity preparation refused (not tool/model capability proof): ${prepared.codes.join(",")}`);
  assert.equal(prepared.contractProbe.ok, true);
  assert.equal(prepared.batch, null);
  assert.deepEqual(prepared.browserAuthority, linux.authority);
  assert.deepEqual(prepared.contractInputs, composition.contractInputs);
  assert.deepEqual(fs.readFileSync(path.join(prepared.snapshotRoot, sequencerRelative)), sequencerBytes);
  assert.deepEqual(fs.readFileSync(path.join(prepared.snapshotRoot, runnerRelative)), runnerBytes);
  assert.notDeepEqual(runnerBytes, fs.readFileSync(path.join(repoRoot, runnerRelative)),
    "the authored runner boundary is explicit, not a claim of actual-runner T23 proof");
  const lock = buildCandidateLock({
    runId: composition.lock.runId, registrySha256: ACTIVE_REGISTRY_SHA256,
    registryOrder: FROZEN_SIX, reserves: RESERVE_SOURCES.map((source) => source.bvid),
    manifest: prepared.manifest,
    registryPath: prepared.manifest.contractFiles.find((entry) => entry.key === "registry").relative,
    dependencies: prepared.dependencies, contractProbe: prepared.contractProbe,
    browserAuthority: prepared.browserAuthority, displayMode: "v2",
  });

  const verify = () => {
    const verdict = verifyExecutionSnapshot({
      manifest: prepared.manifest, snapshotRoot: prepared.snapshotRoot, toolRoot: cloneRoot,
    });
    assert.equal(verdict.ok, true, `sealed handoff bytes drifted: ${verdict.codes.join(",")}`);
  };
  verify();
  return {
    path: path.join(prepared.snapshotRoot, sequencerRelative),
    lock, prepared, cloneRoot, verify,
    environment(stageRoot) {
      const next = candidateEnvironment({
        environment: baseEnvironment, repoRoot: cloneRoot, toolRoot: cloneRoot,
        snapshotRoot: prepared.snapshotRoot, manifestPath: prepared.manifestPath,
        privateRoot: composition.privateRoot, stageRoot, dependencies: prepared.dependencies,
        dependencyFile: prepared.dependencyFile, browserAuthority: prepared.browserAuthority,
        batch: prepared.batch, runId: composition.lock.runId, registrySha256: ACTIVE_REGISTRY_SHA256,
      });
      const browser = verifyBrowserTransportAuthority({ environment: next, platform: process.platform });
      assert.equal(browser.ok, true, `prepared Linux browser authority refused: ${browser.codes.join(",")}`);
      return next;
    },
  };
}
