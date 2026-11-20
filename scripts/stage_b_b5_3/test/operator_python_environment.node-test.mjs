// The bounded test of the ONE Node to Python environment owner.
//
// The operator authority is READ from the independently bound operator
// environment (normally process.env) and NEVER from the authored child
// environment.  The test never installs a replacement guard: the actual
// observation loads whatever the operator bound and reports it.
//
// The genuine child has TWO modes and it BRANCHES BEFORE ANY native import
// or call:
//
//   * the ordinary mode reports METADATA ONLY.  No native store is imported,
//     no native constructor is called and no operator marker or version is
//     claimed.  A stock distribution sitecustomize may exist and is not the
//     operator guard;
//   * the verified mode proves the genuine loaded guard FIRST (the module
//     type, the bound root and source digest, the version, the marker and the
//     EXACT finder type with the guard's own globals) and only THEN imports
//     the REAL native store classes, proves that their guarded constructors
//     belong to that guard and calls their guarded defaults to observe the
//     refusal BEFORE any operating system delegate.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  OPERATOR_AUTHORITY_VARIABLES,
  OPERATOR_GUARD_MARKER_VARIABLE,
  OPERATOR_GUARD_ROOT_VARIABLE,
  OPERATOR_GUARD_SOURCE_VARIABLE,
  OPERATOR_GUARD_VERSION,
  OPERATOR_PROTOCOL_FILENAME,
  OPERATOR_TRAMPOLINE_SOURCE_VARIABLE,
  OPERATOR_VALIDATION_ROOT_VARIABLE,
  buildOperatorPythonEnvironment
} from "./_fixtures/operator_python_environment.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const RUNTIME_ROOT = path.join(REPO_ROOT, "services/local-runtime");
const RUNTIME_PYTHON = path.join(RUNTIME_ROOT, ".venv/bin/python");

function ownedRoot(label) {
  return fs.mkdtempSync(path.join(os.tmpdir(), `navia-operator-env-${label}-`));
}

function syntheticGuardRoot(label) {
  const root = ownedRoot(label);
  fs.writeFileSync(
    path.join(root, "sitecustomize.py"),
    "# an owned synthetic guard source\nGUARD_VERSION = \"codex-operational-v2\"\n",
    { mode: 0o600 }
  );
  // The EXPLICIT operator protocol file: the same constant the builder
  // verifies, and the digest is taken from THIS file.
  fs.writeFileSync(
    path.join(root, OPERATOR_PROTOCOL_FILENAME),
    "# an owned synthetic operator protocol\n",
    { mode: 0o600 }
  );
  return {
    root,
    source: createHash("sha256")
      .update(fs.readFileSync(path.join(root, "sitecustomize.py")))
      .digest("hex"),
    trampoline: createHash("sha256")
      .update(fs.readFileSync(path.join(root, OPERATOR_PROTOCOL_FILENAME)))
      .digest("hex")
  };
}

function authorityFor(guard) {
  return {
    [OPERATOR_GUARD_ROOT_VARIABLE]: guard.root,
    [OPERATOR_GUARD_SOURCE_VARIABLE]: guard.source,
    [OPERATOR_TRAMPOLINE_SOURCE_VARIABLE]: guard.trampoline,
    [OPERATOR_VALIDATION_ROOT_VARIABLE]: guard.root,
    NAVIA_VALIDATION_RUN_ID: "owned-operator-run",
    NAVIA_VALIDATION_NETWORK_ROOT: guard.root
  };
}

// The MINIMAL authored child environment.  It is authored, it is small and
// the builder result is consumed DIRECTLY: there is no outside merge and the
// inherited environment is never used to mask the operator authority.
const AUTHORED_CHILD_ENVIRONMENT = { PYTHONPATH: RUNTIME_ROOT };

test("the ordinary mode preserves the authored environment exactly", () => {
  const child = { NAVIA_MEDIA_TASK_ROOT: "/owned/task-root", PYTHONPATH: "." };
  const built = buildOperatorPythonEnvironment({
    operatorEnvironment: {},
    childEnvironment: child,
    runtimeImportRoot: RUNTIME_ROOT
  });
  // Nothing is invented: the AUTHORED child environment is preserved
  // exactly, including its own PYTHONPATH.
  assert.deepEqual(built, child);
});

test("a partial operator authority refuses before the spawn", () => {
  const guard = syntheticGuardRoot("partial");
  const authority = authorityFor(guard);
  for (const variable of OPERATOR_AUTHORITY_VARIABLES) {
    const partial = { ...authority };
    delete partial[variable];
    assert.throws(
      () =>
        buildOperatorPythonEnvironment({
          operatorEnvironment: partial,
          childEnvironment: {},
          runtimeImportRoot: RUNTIME_ROOT
        }),
      /PARTIAL/,
      variable
    );
  }
});

test("a malformed or wrong binding refuses before the spawn", () => {
  const guard = syntheticGuardRoot("malformed");
  const authority = authorityFor(guard);
  const malformed = { ...authority, [OPERATOR_GUARD_SOURCE_VARIABLE]: "not-a-digest" };
  assert.throws(
    () =>
      buildOperatorPythonEnvironment({
        operatorEnvironment: malformed,
        childEnvironment: {},
        runtimeImportRoot: RUNTIME_ROOT
      }),
    /malformed/
  );
  const wrong = { ...authority, [OPERATOR_GUARD_SOURCE_VARIABLE]: "0".repeat(64) };
  assert.throws(
    () =>
      buildOperatorPythonEnvironment({
        operatorEnvironment: wrong,
        childEnvironment: {},
        runtimeImportRoot: RUNTIME_ROOT
      }),
    /does not match/
  );
  const wrongMarker = { ...authority, [OPERATOR_GUARD_MARKER_VARIABLE]: "codex-operational-v1" };
  assert.throws(
    () =>
      buildOperatorPythonEnvironment({
        operatorEnvironment: wrongMarker,
        childEnvironment: {},
        runtimeImportRoot: RUNTIME_ROOT
      }),
    /supported version/
  );
});

test("a per-child override never becomes its own authority", () => {
  const guard = syntheticGuardRoot("override");
  const authority = authorityFor(guard);
  assert.throws(
    () =>
      buildOperatorPythonEnvironment({
        operatorEnvironment: authority,
        childEnvironment: { [OPERATOR_GUARD_ROOT_VARIABLE]: ownedRoot("child") },
        runtimeImportRoot: RUNTIME_ROOT
      }),
    /replace the operator authority/
  );
});

test("the verified case binds exactly the guard root and the Runtime import root", () => {
  const guard = syntheticGuardRoot("verified");
  const built = buildOperatorPythonEnvironment({
    operatorEnvironment: authorityFor(guard),
    childEnvironment: { NAVIA_MEDIA_TASK_ROOT: "/owned/task-root" },
    runtimeImportRoot: RUNTIME_ROOT
  });
  assert.equal(
    built.PYTHONPATH,
    [guard.root, RUNTIME_ROOT].join(path.delimiter),
    "the verified PYTHONPATH is exactly the guard root and the Runtime import root"
  );
  // The authored per-test override wins and the operator authority is
  // CARRIED when the child omits it.
  assert.equal(built.NAVIA_MEDIA_TASK_ROOT, "/owned/task-root");
  assert.equal(built[OPERATOR_GUARD_ROOT_VARIABLE], guard.root);
});

// The two modes of the genuine child probe.  The ordinary mode BRANCHES
// BEFORE any native import or call.
const ORDINARY_PROBE = [
  "import json, os, sys",
  "module = sys.modules.get('sitecustomize')",
  "print(json.dumps({",
  "    'mode': sys.argv[1],",
  "    'sitecustomizePresent': module is not None,",
  "    'sitecustomizeSource': getattr(module, '__file__', None) if module is not None else None,",
  "    'operatorMarker': os.environ.get('NAVIA_VALIDATION_GUARD_ACTIVE'),",
  "    'nativeImports': 0,",
  "    'refusals': {},",
  "}))",
].join("\n");

// The verified mode of the genuine child probe.  EVERY identity fact is
// PROVED INSIDE THE CHILD, fail closed, BEFORE the native store classes are
// imported, and the guarded constructor ownership is proved BEFORE EACH
// constructor call.  A fact that is only RECORDED after the spawn cannot
// provide that boundary.
const VERIFIED_PROBE = [
  "import hashlib, json, os, sys, types",
  `EXPECTED_VERSION = ${JSON.stringify(OPERATOR_GUARD_VERSION)}`,
  "# The operator marker is the FIRST fact: without it there is no operator",
  "# authority at all.  The refusal is then exact and it never depends on",
  "# whether a stock distribution sitecustomize happens to be loaded.",
  "marker = os.environ.get('NAVIA_VALIDATION_GUARD_ACTIVE')",
  "if marker is None:",
  "    raise SystemExit('the operator guard marker is absent')",
  "if marker != EXPECTED_VERSION:",
  "    raise SystemExit('the operator guard marker does not carry the bound version')",
  "module = sys.modules.get('sitecustomize')",
  "if not isinstance(module, types.ModuleType):",
  "    raise SystemExit('the operator guard is not a genuine module')",
  "if getattr(module, 'GUARD_VERSION', None) != EXPECTED_VERSION:",
  "    raise SystemExit('the operator guard does not carry the bound version')",
  "expected_digest = os.environ.get('NAVIA_VALIDATION_GUARD_SOURCE_SHA256')",
  "if not isinstance(expected_digest, str) or len(expected_digest) != 64:",
  "    raise SystemExit('the bound guard source identity is absent')",
  "source = getattr(module, '__file__', None)",
  "if not isinstance(source, str) or not source:",
  "    raise SystemExit('the operator guard has no source file')",
  "digest = hashlib.sha256(open(source, 'rb').read()).hexdigest()",
  "if digest != expected_digest:",
  "    raise SystemExit('the loaded guard source does not match the bound identity')",
  "root = os.environ.get('NAVIA_VALIDATION_GUARD_ROOT')",
  "if not isinstance(root, str) or not root:",
  "    raise SystemExit('the bound guard root is absent')",
  "if os.path.dirname(os.path.realpath(source)) != os.path.realpath(root):",
  "    raise SystemExit('the bound guard root does not own the loaded guard source')",
  "finder = None",
  "for entry in sys.meta_path:",
  "    if type(entry) is getattr(module, '_GuardFinder', None):",
  "        function = getattr(getattr(entry, 'find_spec', None), '__func__', None)",
  "        if function is not None and getattr(function, '__globals__', None) is getattr(module, '__dict__', None):",
  "            finder = type(entry).__name__",
  "            break",
  "if finder is None:",
  "    raise SystemExit('the operator guard has no exact active finder')",
  "# ONLY NOW the REAL native store classes are imported.",
  "from navia_runtime.modules.media_companion.vision.provider_settings import (",
  "    KeyringSecretStore, WindowsCredentialVaultSecretStore,",
  ")",
  "refusals = {}",
  "guarded = {}",
  "for name, owner in (('keyring', KeyringSecretStore), ('windows', WindowsCredentialVaultSecretStore)):",
  "    constructor = owner.__init__",
  "    function = getattr(constructor, '__func__', constructor)",
  "    if getattr(function, '__globals__', None) is not module.__dict__:",
  "        raise SystemExit('the guarded constructor is not owned by the genuine guard')",
  "    guarded[name] = True",
  "    try:",
  "        owner()",
  "        refusals[name] = 'not-refused'",
  "    except AssertionError:",
  "        refusals[name] = 'refused'",
  "    except Exception as error:",
  "        refusals[name] = type(error).__name__",
  "print(json.dumps({",
  "    'mode': sys.argv[1],",
  "    'genuineModule': True,",
  "    'version': EXPECTED_VERSION,",
  "    'marker': marker,",
  "    'digest': digest,",
  "    'rootIsParent': True,",
  "    'finder': finder,",
  "    'guardedConstructors': guarded,",
  "    'refusals': refusals,",
  "}))",
].join("\n");

test("the genuine child observes the loaded pinned identity", () => {
  const present = OPERATOR_AUTHORITY_VARIABLES.filter((name) => name in process.env).length;
  const mode = present === 0 ? "ordinary" : "verified";
  // The builder refuses a PARTIAL or an UNKNOWN identity BEFORE the spawn:
  // the build itself is the fail-closed gate.
  const built = buildOperatorPythonEnvironment({
    operatorEnvironment: process.env,
    childEnvironment: AUTHORED_CHILD_ENVIRONMENT,
    runtimeImportRoot: RUNTIME_ROOT
  });
  const probe = mode === "ordinary" ? ORDINARY_PROBE : VERIFIED_PROBE;
  const child = spawnSync(RUNTIME_PYTHON, ["-c", probe, mode], {
    cwd: RUNTIME_ROOT,
    encoding: "utf8",
    // The builder result is consumed DIRECTLY: there is no outside merge.
    env: built
  });
  assert.equal(child.status, 0, `the probe must succeed: ${child.stderr}`);
  const observed = JSON.parse(String(child.stdout).trim().split("\n").pop());
  assert.equal(observed.mode, mode);
  if (mode === "ordinary") {
    // No OPERATOR guard and no marker are installed.  A stock distribution
    // sitecustomize may exist and is NOT the operator guard, so its presence
    // is never asserted away.
    assert.equal(observed.operatorMarker, null, "no operator marker may be installed");
    assert.equal(observed.nativeImports, 0, "the ordinary mode imports no native store");
    assert.deepEqual(observed.refusals, {}, "the ordinary mode calls no native constructor");
  } else {
    // The REAL pinned guard is loaded: the module is genuine, it carries the
    // supported version and the ACTIVE marker, its source bytes equal the
    // BOUND identity, the bound root owns it and the EXACT finder type with
    // the guard's own globals is installed.
    assert.equal(observed.genuineModule, true, "the pinned guard must be a genuine module");
    assert.equal(observed.version, OPERATOR_GUARD_VERSION);
    assert.equal(observed.marker, OPERATOR_GUARD_VERSION);
    assert.equal(observed.digest, process.env[OPERATOR_GUARD_SOURCE_VARIABLE]);
    assert.equal(observed.rootIsParent, true, "the bound root must own the loaded guard source");
    assert.ok(observed.finder, "the ACTIVE finder of the loaded guard must be found");
    // The guarded constructors belong to that guard and the refusal happens
    // BEFORE any operating system delegate.
    assert.equal(observed.guardedConstructors.keyring, true);
    assert.equal(observed.guardedConstructors.windows, true);
    assert.equal(observed.refusals.keyring, "refused");
    assert.equal(observed.refusals.windows, "refused");
  }
});

test("the wrong-source negative is refused by the exact boundary of its mode", () => {
  // A DELIBERATE negative: the bound source identity of the CHILD is
  // replaced AFTER the build.  The refusal belongs to the boundary of the
  // ACTUAL mode and it is asserted EXACTLY: an arbitrary non-zero exit and
  // a broadened regex are NOT accepted.
  const present = OPERATOR_AUTHORITY_VARIABLES.filter((name) => name in process.env).length;
  const mode = present === 0 ? "ordinary" : "verified";
  const built = buildOperatorPythonEnvironment({
    operatorEnvironment: process.env,
    childEnvironment: AUTHORED_CHILD_ENVIRONMENT,
    runtimeImportRoot: RUNTIME_ROOT
  });
  const tampered = { ...built, NAVIA_VALIDATION_GUARD_SOURCE_SHA256: "0".repeat(64) };
  const child = spawnSync(RUNTIME_PYTHON, ["-c", VERIFIED_PROBE, "verified"], {
    cwd: RUNTIME_ROOT,
    encoding: "utf8",
    env: tampered
  });
  // The payload never ran: it printed nothing, so it never reached the
  // native store classes.
  assert.equal(child.stdout, "", "the payload must not run");
  if (mode === "verified") {
    // The VERIFIED operator mode refuses EARLIER: the pinned sitecustomize
    // STARTUP itself refuses the mismatched binding with its own exit code
    // and the exact safe diagnostic.  It is NOT the payload's later identity
    // check and there is no native fallback.
    assert.equal(child.status, 75, "the pinned startup must refuse the mismatched binding");
    assert.equal(child.stderr, "validation operator bootstrap refused\n");
  } else {
    // The ordinary mode has no operator at all: the PAYLOAD refuses on its
    // own FIRST identity fact, the missing operator marker.  The refusal is
    // exact and it never depends on whether a stock distribution
    // sitecustomize happens to be loaded.
    assert.equal(child.status, 1, "the payload must refuse the missing operator authority");
    assert.equal(child.stderr, "the operator guard marker is absent\n");
  }
});
