// The EXECUTION CLOSURE of a GC-B6 candidate.
//
// ONE owner for the executed bytes of a candidate.
//
// The closure is the SET of bytes the candidate actually executes: the
// Runtime package tree, the built extension bundle, the extension source,
// the extension entrypoints and public assets, the harness and the frozen
// contracts and configuration. The third-party dependency trees are not
// copied: they are declared as TOOL BINDINGS and pinned by their identity.
//
// A candidate is prepared by MATERIALIZING the closure into an exclusive,
// repository-external snapshot. The snapshot is the EXECUTION ROOT: the
// Runtime, the extension and the child harness run its bytes, and the
// manifest is verified against the SNAPSHOT before the authorization is
// consumed, after every source and at the closeout.
//
// A missing file, an extra executed file, a symbolic link, a mutable path, a
// digest drift, an unresolved import, an absent tool identity or a broken
// tool binding invalidates the candidate.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";

import { V21_SCHEMA_KEY, V21_SCHEMA_RELATIVE } from "./v21_artifact.mjs";

/** The execution-closure manifest schema. */
export const EXECUTION_CLOSURE_SCHEMA = "v3-5.10-b6-execution-closure/v2";

/** The stable closure defect codes. */
export const EXECUTION_CLOSURE_FAILURE = Object.freeze({
  SCHEMA: "EXECUTION_CLOSURE_SCHEMA_INVALID",
  MISSING_FILE: "EXECUTION_CLOSURE_FILE_MISSING",
  EXTRA_FILE: "EXECUTION_CLOSURE_FILE_EXTRA",
  DRIFT: "EXECUTION_CLOSURE_FILE_DRIFT",
  SYMLINK: "EXECUTION_CLOSURE_SYMLINK",
  MUTABLE: "EXECUTION_CLOSURE_MUTABLE_PATH",
  OUTSIDE: "EXECUTION_CLOSURE_PATH_OUTSIDE",
  TOOL: "EXECUTION_CLOSURE_TOOL_IDENTITY_DRIFT",
  TOOL_MISSING: "EXECUTION_CLOSURE_TOOL_IDENTITY_MISSING",
  MISSING_ROOT: "EXECUTION_CLOSURE_ROOT_MISSING",
  UNRESOLVED: "EXECUTION_CLOSURE_UNRESOLVED_IMPORT",
  TOOL_BINDING: "EXECUTION_CLOSURE_TOOL_BINDING_INVALID",
  SNAPSHOT_EXTRA: "EXECUTION_CLOSURE_SNAPSHOT_EXTRA_FILE",
  // GC-B6O: the DECLARATION defects. A manifest may never weaken the owner
  // constants: the declared roots, contract files and tool bindings are an
  // exact-shape declaration.
  DECLARATION: "EXECUTION_CLOSURE_DECLARATION_INVALID",
  CONTRACT_UNREPRESENTED: "EXECUTION_CLOSURE_CONTRACT_UNREPRESENTED",
});

/**
 * The EXECUTED roots of a candidate.
 *
 * Every root is an executed input: the Runtime package tree, the exact
 * built extension bytes, the extension source, the extension entrypoints and
 * public assets, and the harness.
 */
export const EXECUTION_CLOSURE_ROOTS = Object.freeze([
  { key: "runtime", relative: "services/local-runtime/navia_runtime", kind: "runtime" },
  { key: "extensionSource", relative: "apps/chrome-extension/src", kind: "extension-source" },
  { key: "extensionEntrypoints", relative: "apps/chrome-extension/entrypoints", kind: "extension-entrypoints" },
  { key: "extensionPublic", relative: "apps/chrome-extension/public", kind: "extension-public" },
  { key: "extensionBuild", relative: "apps/chrome-extension/chrome-mv3-unpacked", kind: "extension-build" },
  { key: "extensionSessionLib", relative: "apps/chrome-extension/e2e/lib/v3WpBVisibleSession", kind: "extension-session-lib" },
  { key: "harness", relative: "scripts/stage_b_b5_3", kind: "harness" },
]);

const C3_SCOPED_CONTRACT_PREFIX = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v";
const NODE_ROWS_CONTRACT_ROOT = `${C3_SCOPED_CONTRACT_PREFIX}8`;
const c3PromptCorrectionFiles = version => [
  "candidate.schema.json", "contract.md", "definitions.schema.json", "error.schema.json",
  "graph.schema.json", "independent-review.json", "journal-continuity.schema.json",
  "layout-request.schema.json", "layout.schema.json", "operation.schema.json", "policy.json",
  "README.md", "receipt.schema.json", "request.schema.json", "status.schema.json",
  "transport.schema.json", "wire.schema.json", "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ...(version === 7 ? ["operation-scope.json"] : []),
].map(name => ({
  key: `gcC3PromptCorrectionV${version}:${name}`,
  relative: `${C3_SCOPED_CONTRACT_PREFIX}${version}/${name}`,
  kind: "contract",
}));

/** The executed CONTRACT and CONFIGURATION inputs (files, not trees). */
export const EXECUTION_CLOSURE_FILES = Object.freeze([
  // C3 loads this approved DATA package at Runtime startup, outside imports.
  ...[
    "candidate.schema.json", "contract.md", "definitions.schema.json",
    "error.schema.json", "graph.schema.json", "independent-review.json",
    "journal-continuity.schema.json", "layout-request.schema.json",
    "layout.schema.json", "operation.schema.json", "policy.json", "README.md",
    "receipt.schema.json", "request.schema.json", "status.schema.json",
    "transport.schema.json", "wire.schema.json", "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ].map((name) => ({
    key: `gcC3ConceptGraph:${name}`,
    relative: `docs/active/project/contracts/gc-c3-concept-graph/${name}`,
    kind: "contract",
  })),
  // The Runtime prompt profile is versioned; the original schemas remain inputs
  // of the preview receipt projector and must also stay in the sealed closure.
  ...[
    "candidate.schema.json", "contract.md", "definitions.schema.json",
    "error.schema.json", "graph.schema.json", "independent-review.json",
    "journal-continuity.schema.json", "layout-request.schema.json",
    "layout.schema.json", "operation.schema.json", "policy.json", "README.md",
    "receipt.schema.json", "request.schema.json", "status.schema.json",
    "transport.schema.json", "wire.schema.json", "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ].map((name) => ({
    key: `gcC3ConceptGraphPromptV2:${name}`,
    relative: `docs/active/project/contracts/gc-c3-concept-graph-prompt-v2/${name}`,
    kind: "contract",
  })),
  ...[
    "candidate.schema.json", "contract.md", "definitions.schema.json",
    "error.schema.json", "graph.schema.json", "independent-review.json",
    "journal-continuity.schema.json", "layout-request.schema.json",
    "layout.schema.json", "operation.schema.json", "policy.json", "README.md",
    "receipt.schema.json", "request.schema.json", "status.schema.json",
    "transport.schema.json", "wire.schema.json", "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ].map((name) => ({
    key: `gcC3ConceptGraphGuidedV3:${name}`,
    relative: `docs/active/project/contracts/gc-c3-concept-graph-guided-v3/${name}`,
    kind: "contract",
  })),
  ...[
    "candidate.schema.json", "contract.md", "definitions.schema.json",
    "error.schema.json", "graph.schema.json", "independent-review.json",
    "journal-continuity.schema.json", "layout-request.schema.json",
    "layout.schema.json", "operation.schema.json", "policy.json", "README.md",
    "receipt.schema.json", "request.schema.json", "status.schema.json",
    "transport.schema.json", "wire.schema.json", "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ].map((name) => ({
    key: `gcC3ConceptGraphScopedV4:${name}`,
    relative: `docs/active/project/contracts/gc-c3-concept-graph-scoped-v4/${name}`,
    kind: "contract",
  })),
  ...[
    "candidate.schema.json", "contract.md", "definitions.schema.json",
    "error.schema.json", "graph.schema.json", "independent-review.json",
    "journal-continuity.schema.json", "layout-request.schema.json",
    "layout.schema.json", "operation.schema.json", "operation-scope.json",
    "policy.json", "README.md", "receipt.schema.json", "request.schema.json",
    "status.schema.json", "transport.schema.json", "wire.schema.json",
    "freeze.json", "PAYLOAD_MANIFEST.sha256",
  ].map((name) => ({
    key: `gcC3ConceptGraphScopedV5:${name}`,
    relative: `docs/active/project/contracts/gc-c3-concept-graph-scoped-v5/${name}`,
    kind: "contract",
  })),
  { key: "hpreviewV5ScopeApproval", relative: "docs/active/project/design/gc-stage-c-visual-workspace/242-v5-user-scope-approval-2026-12-03.md", kind: "contract" },
  ...[6, 7].flatMap(c3PromptCorrectionFiles),
  { key: "hpreviewV5Order5Selection", relative: "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json", kind: "contract" },
  { key: "hpreviewV5Order6Route", relative: "docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-core-route-A.md", kind: "contract" },
  { key: "registry", relative: "docs/active/project/evidence/v3_media_companion/v3-completion/gc-b5r-source-set-rebaseline-2026-10-24/02-stage-b-six-video-registry-v2.json", kind: "contract" },
  ...["mapping-receipt.schema.json", "policy.json", "semantics.md", "independent-review.json", "freeze.json", "PAYLOAD_MANIFEST.sha256"].map((name) => ({
    key: `boundedAudioTiming:${name}`,
    relative: `docs/active/project/contracts/gc-audio-timing-bounded/${name}`,
    kind: "contract",
  })),
  ...["mapping-receipt.schema.json", "policy.json", "semantics.md", "independent-review.json", "freeze.json", "PAYLOAD_MANIFEST.sha256"].map((name) => ({
    key: `boundedAudioTimingV2:${name}`,
    relative: `docs/active/project/contracts/gc-audio-timing-bounded-v2/${name}`,
    kind: "contract",
  })),
  ...["mapping-receipt.schema.json", "policy.json", "semantics.md", "independent-review.json", "freeze.json", "PAYLOAD_MANIFEST.sha256"].map((name) => ({
    key: `boundedAudioTimingV3:${name}`,
    relative: `docs/active/project/contracts/gc-audio-timing-bounded-v3/${name}`,
    kind: "contract",
  })),
  { key: "extensionPackage", relative: "apps/chrome-extension/package.json", kind: "config" },
  { key: "extensionLock", relative: "apps/chrome-extension/pnpm-lock.yaml", kind: "config" },
  { key: "extensionWxtConfig", relative: "apps/chrome-extension/wxt.config.ts", kind: "config" },
  { key: "extensionTsConfig", relative: "apps/chrome-extension/tsconfig.json", kind: "config" },
  { key: "extensionToolkit", relative: "apps/chrome-extension/e2e/chrome-v2-t01-r1-frontend.mjs", kind: "harness" },
  { key: "runtimePackage", relative: "services/local-runtime/navia_runtime/__init__.py", kind: "contract" },
  // GC-B6O: the RUNTIME-LOADED frozen contract. It is a DATA dependency of
  // the validator: the import graph cannot discover it, so it is declared
  // explicitly and its path comes from the ONE owner in v21_artifact.mjs.
  { key: V21_SCHEMA_KEY, relative: V21_SCHEMA_RELATIVE, kind: "contract" },
  // GC-B6AE: the APPROVED contract package of the display generation. It is
  // a RUNTIME-LOADED data dependency of the product (the schema registry)
  // and of the acceptance harness (the prepared Python validation child),
  // so the import graph cannot discover it: every file of the approved
  // package is declared explicitly.
  { key: "gcB6aeAdjudicationMd", relative: "docs/active/project/contracts/gc-b6ae/ADJUDICATION.md", kind: "contract" },
  { key: "gcB6aeAcceptanceEncodingMd", relative: "docs/active/project/contracts/gc-b6ae/acceptance/ENCODING.md", kind: "contract" },
  { key: "gcB6aeAcceptanceReadmeMd", relative: "docs/active/project/contracts/gc-b6ae/acceptance/README.md", kind: "contract" },
  { key: "gcB6aeAcceptanceActionLedgerV3SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/action-ledger.v3.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceAuthorityV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/authority.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceBlindProjectionV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/blind-projection.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceCaptureManifestV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/capture-manifest.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceCaptureReceiptV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/capture-receipt.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceCasesJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/cases.json", kind: "contract" },
  { key: "gcB6aeAcceptanceCoordinatorOnlyV2Md", relative: "docs/active/project/contracts/gc-b6ae/acceptance/coordinator-only.v2.md", kind: "contract" },
  { key: "gcB6aeAcceptanceDefinitionsV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/definitions.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptancePublicDisplayProjectionV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/public-display-projection.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceReviewBindingV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/review-binding.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceReviewBundleV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/review-bundle.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceReviewPromptV2Md", relative: "docs/active/project/contracts/gc-b6ae/acceptance/review-prompt.v2.md", kind: "contract" },
  { key: "gcB6aeAcceptanceReviewRubricV2Md", relative: "docs/active/project/contracts/gc-b6ae/acceptance/review-rubric.v2.md", kind: "contract" },
  { key: "gcB6aeAcceptanceSeekMapV2SchemaJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/seek-map.v2.schema.json", kind: "contract" },
  { key: "gcB6aeAcceptanceSemanticObligationsJson", relative: "docs/active/project/contracts/gc-b6ae/acceptance/semantic-obligations.json", kind: "contract" },
  { key: "gcB6aeFreezeJson", relative: "docs/active/project/contracts/gc-b6ae/freeze.json", kind: "contract" },
  { key: "gcB6aeIndependentReviewJson", relative: "docs/active/project/contracts/gc-b6ae/independent-review.json", kind: "contract" },
  { key: "gcB6aePolicyJson", relative: "docs/active/project/contracts/gc-b6ae/policy.json", kind: "contract" },
  { key: "gcB6aeProductReadmeMd", relative: "docs/active/project/contracts/gc-b6ae/product/README.md", kind: "contract" },
  { key: "gcB6aeProductBindingSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/binding.schema.json", kind: "contract" },
  { key: "gcB6aeProductCasesJson", relative: "docs/active/project/contracts/gc-b6ae/product/cases.json", kind: "contract" },
  { key: "gcB6aeProductChapterSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/chapter.schema.json", kind: "contract" },
  { key: "gcB6aeProductCountersSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/counters.schema.json", kind: "contract" },
  { key: "gcB6aeProductDefinitionsSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/definitions.schema.json", kind: "contract" },
  { key: "gcB6aeProductDisplayErrorSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/display-error.schema.json", kind: "contract" },
  { key: "gcB6aeProductFrameSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/frame.schema.json", kind: "contract" },
  { key: "gcB6aeProductManifestSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/manifest.schema.json", kind: "contract" },
  { key: "gcB6aeProductMappingReceiptSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/mapping-receipt.schema.json", kind: "contract" },
  { key: "gcB6aeProductOperationSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/operation.schema.json", kind: "contract" },
  { key: "gcB6aeProductRationalSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/rational.schema.json", kind: "contract" },
  { key: "gcB6aeProductRequestSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/request.schema.json", kind: "contract" },
  { key: "gcB6aeProductSeekReceiptSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/seek-receipt.schema.json", kind: "contract" },
  { key: "gcB6aeProductSemanticObligationsJson", relative: "docs/active/project/contracts/gc-b6ae/product/semantic-obligations.json", kind: "contract" },
  { key: "gcB6aeProductSemanticProjectionSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/semantic-projection.schema.json", kind: "contract" },
  { key: "gcB6aeProductSourceConsumptionReceiptSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/source-consumption-receipt.schema.json", kind: "contract" },
  { key: "gcB6aeProductTimelineMappingSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/timeline-mapping.schema.json", kind: "contract" },
  { key: "gcB6aeProductWorkspaceSchemaJson", relative: "docs/active/project/contracts/gc-b6ae/product/workspace.schema.json", kind: "contract" },
  // GC-B6B P1/P2: the APPROVED source-proof policy package. It is a
  // RUNTIME-LOADED data dependency of the product (the sealed policy
  // loader) and of the harness (the policy checker), so the import graph
  // cannot discover it: every file of the approved package is declared
  // explicitly. These are DATA declarations only.
  { key: "gcB6bSourceProofAdjudicationMd", relative: "docs/active/project/contracts/gc-b6b-source-proof/ADJUDICATION.md", kind: "contract" },
  { key: "gcB6bSourceProofPayloadManifestSha256", relative: "docs/active/project/contracts/gc-b6b-source-proof/PAYLOAD_MANIFEST.sha256", kind: "contract" },
  { key: "gcB6bSourceProofBaselineSourceInputsJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/baseline-source-inputs.json", kind: "contract" },
  { key: "gcB6bSourceProofFreezeJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/freeze.json", kind: "contract" },
  { key: "gcB6bSourceProofIndependentReviewJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/independent-review.json", kind: "contract" },
  { key: "gcB6bSourceProofLocalProcessingHandoffSchemaJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/local-processing-handoff.schema.json", kind: "contract" },
  { key: "gcB6bSourceProofPolicyJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/policy.json", kind: "contract" },
  { key: "gcB6bSourceProofProcessingOwnerMessageSchemaJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/processing-owner-message.schema.json", kind: "contract" },
  { key: "gcB6bSourceProofReviewInputsJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/review-inputs.json", kind: "contract" },
  { key: "gcB6bSourceProofShapeFixturesJson", relative: "docs/active/project/contracts/gc-b6b-source-proof/shape-fixtures.json", kind: "contract" },
  // GC-B6B-OWNER-DIAGNOSTIC-V6: the SHARED runtime refusal catalog.  It
  // is the ONE finite map of the refusing conditions and the runner
  // reads it as an EXPLICIT data input: the import traversal cannot
  // discover a data read and the catalog is never discovered by
  // accident.
  { key: "timelineRefusalPredicatesJson", relative: "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json", kind: "contract" },
]);

/**
 * The EXACT key set of ONE declaration.
 *
 * A declaration is a KEY, a repository-RELATIVE path and a KIND. It never
 * carries a digest, a size or an absolute path: the manifest owns those.
 */
export const EXECUTION_CLOSURE_DECLARATION_KEYS = Object.freeze(["key", "relative", "kind"]);

/**
 * The declaration kinds of the closure.
 *
 * A CONTRACT is a frozen input of the candidate: it is a byte-exact input of
 * the executed product or of the acceptance harness. A CONFIG is a build or
 * a tool configuration. A HARNESS is an executed harness file.
 */
export const EXECUTION_CLOSURE_DECLARATION_KINDS = Object.freeze(["contract", "config", "harness"]);

const EXECUTION_CLOSURE_PROFILES = Object.freeze({
  legacy: EXECUTION_CLOSURE_FILES,
  nodeRows: Object.freeze([...EXECUTION_CLOSURE_FILES, ...c3PromptCorrectionFiles(8)]),
});

function declarationsMatch(declared, expected) {
  return Array.isArray(declared) && declared.length === expected.length
    && expected.every((entry, index) => {
      const value = declared[index];
      return value && typeof value === "object" && !Array.isArray(value)
        && Object.keys(value).length === EXECUTION_CLOSURE_DECLARATION_KEYS.length
        && EXECUTION_CLOSURE_DECLARATION_KEYS.every(key => Object.hasOwn(value, key) && value[key] === entry[key])
        && isSafeClosureRelative(value.relative);
    });
}

function declaredClosureProfile(manifest) {
  if (!declarationsMatch(manifest?.roots, EXECUTION_CLOSURE_ROOTS)
      || !declarationsMatch(manifest.toolBindings, EXECUTION_CLOSURE_TOOL_BINDINGS)) return null;
  return Object.keys(EXECUTION_CLOSURE_PROFILES)
    .find(key => declarationsMatch(manifest.contractFiles, EXECUTION_CLOSURE_PROFILES[key])) ?? null;
}

/**
 * The TOOL BINDINGS of a candidate.
 *
 * A tool binding is a third-party dependency tree that the executed bytes
 * need at RUN time. It is not copied into the snapshot: the snapshot carries
 * a BINDING (a symbolic link to the pinned tree) and the manifest carries
 * the tree's IDENTITY. A broken or unidentifiable binding fails closed.
 */
export const EXECUTION_CLOSURE_TOOL_BINDINGS = Object.freeze([
  { key: "extensionNodeModules", relative: "apps/chrome-extension/node_modules", kind: "node-modules" },
]);

/**
 * The files that are NEVER part of a closure (a machine-independent list).
 *
 * The list is a rule about the FILE KIND, never about a file name: a build
 * cache, a dependency tree, a byte-code cache and a test corpus are not
 * executed product bytes.
 */
const EXCLUDED_DIRECTORIES = new Set([
  ".git", "node_modules", "__pycache__", ".pytest_cache", ".mypy_cache",
  ".venv", "venv", "dist", "build", ".next", ".cache",
  "test", "tests", "testdata", "__tests__",
]);

/** The Python package roots: an absolute import is resolved against them. */
const PYTHON_PACKAGE_ROOTS = Object.freeze(["services/local-runtime"]);

// The JavaScript import forms. The `from` of a CALL (`Buffer.from(...)`) is
// never an import: the keyword must not be preceded by an identifier
// character or a dot.
const JS_FROM_IMPORT = /(?:^|[^\w.$])(?:import|export)\s[^'"();]*?from\s*["']([^"']+)["']/g;
const JS_BARE_IMPORT = /(?:^|[^\w.$])import\s*["']([^"']+)["']/g;
const JS_DYNAMIC_IMPORT = /(?:^|[^\w.$])import\s*\(\s*["']([^"']+)["']\s*\)/g;
const PY_FROM_IMPORT = /(?:^|\n)\s*from\s+([A-Za-z0-9_.]+)\s+import\s/g;
const PY_IMPORT = /(?:^|\n)\s*import\s+([A-Za-z0-9_.]+)/g;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function isExcluded(relative) {
  return relative.split("/").some((part) => EXCLUDED_DIRECTORIES.has(part));
}

function walkTree(root, relative, out) {
  const absolute = path.join(root, relative);
  if (!fs.existsSync(absolute)) return;
  const stack = [absolute];
  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const child = path.join(current, entry.name);
      const childRelative = path.relative(root, child).split(path.sep).join("/");
      if (isExcluded(childRelative)) continue;
      if (entry.isSymbolicLink()) {
        // A symbolic link inside an executed tree is a MUTABLE PATH: it is
        // recorded and the verifier refuses it.
        out.push({ relative: childRelative, kind: "symlink" });
        continue;
      }
      if (entry.isDirectory()) {
        stack.push(child);
        continue;
      }
      if (entry.isFile()) {
        out.push({ relative: childRelative, kind: "file" });
      }
    }
  }
}

/** The JavaScript import specifiers of ONE file. */
function jsImportSpecifiers(text) {
  const specifiers = [];
  for (const pattern of [JS_FROM_IMPORT, JS_BARE_IMPORT, JS_DYNAMIC_IMPORT]) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) specifiers.push(match[1]);
  }
  return specifiers;
}

/** The Python import specifiers of ONE file. */
function pythonImportSpecifiers(text) {
  const specifiers = [];
  for (const pattern of [PY_FROM_IMPORT, PY_IMPORT]) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      if (match[1]) specifiers.push(match[1]);
    }
  }
  return specifiers;
}

/**
 * Resolve ONE local import target.
 *
 * The resolution is MECHANICAL: a JavaScript specifier is probed against the
 * contracted extensions and the index forms, a Python specifier against the
 * module form and the package form. An absent target is UNRESOLVED: the
 * closure may never hide it.
 */
function resolveLocalTarget(root, candidates) {
  for (const candidate of candidates) {
    if (!candidate) continue;
    const absolute = path.join(root, candidate);
    if (!fs.existsSync(absolute)) continue;
    const stat = fs.lstatSync(absolute);
    if (stat.isDirectory()) {
      for (const index of ["__init__.py", "index.mjs", "index.js"]) {
        const nested = path.posix.join(candidate, index);
        if (fs.existsSync(path.join(root, nested))) return nested;
      }
      continue;
    }
    return candidate;
  }
  return null;
}

/**
 * The LOCAL imports of ONE file.
 *
 * The JavaScript and the Python imports are resolved mechanically. A bare
 * package import is NOT a local file: it belongs to the dependency identity.
 */
function localImports(relative, text, root) {
  const imports = [];
  if (relative.endsWith(".mjs") || relative.endsWith(".js")) {
    for (const specifier of jsImportSpecifiers(text)) {
      if (!specifier.startsWith(".")) continue;
      const joined = path.posix.normalize(path.posix.join(path.posix.dirname(relative), specifier));
      imports.push({
        candidates: [
          joined,
          `${joined}.mjs`,
          `${joined}.js`,
          path.posix.join(joined, "index.mjs"),
          path.posix.join(joined, "index.js"),
        ],
        label: joined,
      });
    }
    return imports;
  }
  if (relative.endsWith(".py")) {
    const packageParts = path.posix.dirname(relative).split("/");
    for (const specifier of pythonImportSpecifiers(text)) {
      if (specifier.startsWith(".")) {
        // The LEVEL is the number of LEADING dots: one dot is the package
        // itself, two dots its parent, and so on.
        const levels = (specifier.match(/^\.+/)?.[0] ?? "").length;
        const base = packageParts.slice(0, Math.max(0, packageParts.length - levels + 1));
        const tail = specifier.replace(/^\.+/, "").split(".").filter(Boolean);
        if (tail.length === 0) continue;
        const moduleBase = [...base, ...tail].join("/");
        imports.push({
          candidates: [`${moduleBase}.py`, path.posix.join(moduleBase, "__init__.py")],
          label: moduleBase,
        });
        continue;
      }
      // An ABSOLUTE import is local only when it names a package under one
      // of the declared Python package roots.
      const tail = specifier.split(".").filter(Boolean);
      if (tail.length === 0) continue;
      for (const packageRoot of PYTHON_PACKAGE_ROOTS) {
        const top = path.posix.join(packageRoot, tail[0]);
        if (!fs.existsSync(path.join(root, top))) continue;
        const moduleBase = path.posix.join(packageRoot, ...tail);
        imports.push({
          candidates: [`${moduleBase}.py`, path.posix.join(moduleBase, "__init__.py")],
          label: moduleBase,
        });
        break;
      }
    }
  }
  return imports;
}

/**
 * Resolve the transitive local import closure of the executed roots.
 *
 * @returns {{files: Array<{relative: string, sha256: string, byteCount: number}>, unresolved: string[]}}
 */
export function resolveExecutionClosure({ repoRoot, includeNodeRows = false } = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const collected = new Map();
  const unresolved = new Set();
  const queue = [];
  for (const entry of EXECUTION_CLOSURE_ROOTS) {
    const absolute = path.join(root, entry.relative);
    if (!fs.existsSync(absolute)) {
      unresolved.add(`${entry.key}:${entry.relative}`);
      continue;
    }
    queue.push(entry.relative);
  }
  for (const entry of EXECUTION_CLOSURE_PROFILES[includeNodeRows === true ? "nodeRows" : "legacy"]) {
    const absolute = path.join(root, entry.relative);
    if (!fs.existsSync(absolute)) {
      unresolved.add(`${entry.key}:${entry.relative}`);
      continue;
    }
    // GC-B6O: a DECLARED contract may never be a symbolic link: the seal is
    // a byte identity and a link is a mutable path.
    const stat = fs.lstatSync(absolute);
    if (stat.isSymbolicLink()) {
      collected.set(entry.relative, { relative: entry.relative, sha256: null, byteCount: 0, symlink: true });
      continue;
    }
    const bytes = fs.readFileSync(absolute);
    collected.set(entry.relative, {
      relative: entry.relative,
      sha256: sha256(bytes),
      byteCount: bytes.length,
    });
  }
  const seen = new Set();
  while (queue.length > 0) {
    const relative = queue.pop();
    if (seen.has(relative)) continue;
    seen.add(relative);
    const absolute = path.join(root, relative);
    let stat = null;
    try {
      stat = fs.lstatSync(absolute);
    } catch {
      unresolved.add(relative);
      continue;
    }
    if (stat.isSymbolicLink()) {
      // A symbolic link is recorded and the verifier refuses it.
      collected.set(relative, { relative, sha256: null, byteCount: 0, symlink: true });
      continue;
    }
    if (stat.isDirectory()) {
      const members = [];
      walkTree(root, relative, members);
      for (const member of members) {
        if (member.kind === "symlink") {
          collected.set(member.relative, { relative: member.relative, sha256: null, byteCount: 0, symlink: true });
          continue;
        }
        const memberBytes = fs.readFileSync(path.join(root, member.relative));
        collected.set(member.relative, {
          relative: member.relative,
          sha256: sha256(memberBytes),
          byteCount: memberBytes.length,
        });
        if (member.relative.endsWith(".mjs") || member.relative.endsWith(".js") || member.relative.endsWith(".py")) {
          queue.push(member.relative);
        }
      }
      continue;
    }
    const bytes = fs.readFileSync(absolute);
    collected.set(relative, {
      relative,
      sha256: sha256(bytes),
      byteCount: bytes.length,
    });
    if (relative.endsWith(".mjs") || relative.endsWith(".js") || relative.endsWith(".py")) {
      const text = bytes.toString("utf8");
      for (const imported of localImports(relative, text, root)) {
        const resolved = resolveLocalTarget(root, imported.candidates);
        if (!resolved) {
          unresolved.add(imported.label);
          continue;
        }
        queue.push(resolved);
      }
    }
  }
  const files = [...collected.values()].sort((left, right) => left.relative.localeCompare(right.relative));
  return { files, unresolved: [...unresolved].sort() };
}

/**
 * The IDENTITY of the installed extension dependency tree.
 *
 * It is an identity, not a copy: the tree stays where it is and the
 * snapshot binds to it.
 */
const BYTE_TREE_CACHE = new Map();

function reportIdentityDiagnostic(callback, event) {
  if (typeof callback !== "function") return;
  try { callback(event); } catch { /* Diagnostics never change the verifier result. */ }
}

function identityProbeFailure(error) {
  const exitCode = Number.isInteger(error?.status) && error.status >= 0 && error.status <= 255 ? error.status : null;
  return { exitCode, errorClass: exitCode !== null ? "process_exit"
    : ["ENOENT", "EACCES", "EIO", "ENOEXEC"].includes(error?.code) ? error.code : "unknown",
    signal: ["SIGTERM", "SIGKILL", "SIGINT"].includes(error?.signal) ? error.signal : null };
}

function byteTreeIdentity({ roots = [], hashContents = () => true, onDiagnostic = null } = {}) {
  const normalizedRoots = roots
    .map(({ key, root }) => ({ key, root: path.resolve(root) }))
    .sort((left, right) => left.key.localeCompare(right.key));
  const cacheKey = JSON.stringify(normalizedRoots);
  const previous = BYTE_TREE_CACHE.get(cacheKey) ?? new Map();
  const next = new Map();
  const entries = [];

  const visit = (base, current, prefix) => {
    const names = fs.readdirSync(current).sort();
    for (const name of names) {
      const absolute = path.join(current, name);
      const relative = path.posix.join(prefix, path.relative(base, absolute).split(path.sep).join("/"));
      const stat = fs.lstatSync(absolute, { bigint: true });
      if (stat.isDirectory()) {
        visit(base, absolute, prefix);
        continue;
      }
      if (stat.isSymbolicLink()) {
        entries.push(`${relative}\tlink\t${fs.readlinkSync(absolute)}`);
        continue;
      }
      if (!stat.isFile()) continue;
      const signature = `${stat.size}:${stat.mtimeNs}:${stat.ctimeNs}`;
      const cached = previous.get(relative);
      const contentRequired = hashContents(relative);
      const digest = !contentRequired
        ? "metadata-sealed"
        : (cached?.signature === signature
          ? cached.digest
          : sha256(fs.readFileSync(absolute)));
      next.set(relative, { signature, digest });
      entries.push(`${relative}\tfile\t${signature}\t${digest}`);
    }
  };

  try {
    for (const { key, root } of normalizedRoots) {
      const real = fs.realpathSync(root);
      visit(real, real, key);
    }
  } catch (error) {
    reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "extension-tree", outcome: "unavailable", ...identityProbeFailure(error) });
    return null;
  }
  reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "extension-tree", outcome: "complete", exitCode: null, errorClass: null, signal: null });
  BYTE_TREE_CACHE.set(cacheKey, next);
  return {
    fileCount: entries.length,
    treeSha256: sha256(entries.join("\n")),
  };
}

function extensionDependencyTreeIdentity({ repoRoot, onDiagnostic = null }) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const nodeModules = path.join(root, "apps/chrome-extension/node_modules");
  const playwrightRoot = path.join(nodeModules, "playwright");
  if (!fs.existsSync(playwrightRoot)) {
    reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "extension-tree", outcome: "unavailable", exitCode: null, errorClass: "unavailable", signal: null });
    return null;
  }
  const playwrightReal = fs.realpathSync(playwrightRoot);
  const directCore = path.join(nodeModules, "playwright-core");
  const siblingCore = path.join(path.dirname(playwrightReal), "playwright-core");
  const coreRoot = fs.existsSync(directCore) ? directCore : siblingCore;
  const packageRoots = [
    { key: "playwright", root: playwrightRoot },
    { key: "playwright-core", root: coreRoot },
  ].filter((entry) => fs.existsSync(entry.root));
  if (packageRoots.length !== 2) return null;
  return byteTreeIdentity({ roots: packageRoots, onDiagnostic });
}

function metadataTreeIdentity({ roots = [], hashContents = () => false, onDiagnostic = null } = {}) {
  const entries = [];
  try {
    for (const { key, root } of roots.sort((left, right) => left.key.localeCompare(right.key))) {
      const real = fs.realpathSync(root);
      const output = execFileSync("find", [
        real,
        "-printf",
        "%P\t%s\t%T@\t%C@\t%y\t%l\n",
      ], { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
      const records = output.toString("utf8").split("\n");
      for (const record of records) {
        const [relativeRaw, size, mtime, ctime, type, link = ""] = record.split("\t");
        if (!relativeRaw || type === "d") continue;
        const relative = `${key}/${relativeRaw.split(path.sep).join("/")}`;
        const digest = type === "f" && hashContents(relative)
          ? sha256(fs.readFileSync(path.join(real, relativeRaw)))
          : "metadata-sealed";
        entries.push(`${relative}\t${type}\t${size}\t${mtime}\t${ctime}\t${link}\t${digest}`);
      }
    }
  } catch (error) {
    reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "runtime-tree", outcome: "unavailable", ...identityProbeFailure(error) });
    return null;
  }
  entries.sort();
  const result = { fileCount: entries.length, treeSha256: sha256(entries.join("\n")) };
  reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "runtime-tree", outcome: "complete", exitCode: 0, errorClass: null, signal: null });
  return result;
}

/**
 * The IDENTITY of the installed Runtime dependency tree.
 *
 * The installed distributions are read from the virtual environment: the
 * tree stays where it is and the snapshot binds to it.
 */
function runtimeDependencyTreeIdentity({ repoRoot, onDiagnostic = null }) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const sitePackages = path.join(root, "services/local-runtime/.venv/lib/python3.12/site-packages");
  const python = path.join(root, "services/local-runtime/.venv/bin/python");
  if (!fs.existsSync(sitePackages) || !fs.existsSync(python)) {
    reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "runtime-tree", outcome: "unavailable", exitCode: null, errorClass: "unavailable", signal: null });
    return null;
  }
  return metadataTreeIdentity({
    roots: [
      { key: "python", root: path.dirname(python) },
      { key: "site-packages", root: sitePackages },
    ],
    // Installed Python distributions already carry RECORD content hashes.
    // Hash those authorities and every executable in bin; seal all remaining
    // files by path/size/mtime/ctime so an in-stage byte change cannot be
    // hidden by preserving a package version.
    hashContents: (relative) => relative.startsWith("python/")
      || /\.dist-info\/(?:RECORD|METADATA|WHEEL|entry_points\.txt)$/.test(relative),
    onDiagnostic,
  });
}

/**
 * The tool and dependency identities of a candidate.
 *
 * They are IDENTITIES, not bytes: the third-party dependency trees are
 * pinned by their lockfile and their resolved versions, and they are not
 * copied into the snapshot.
 */
export function resolveToolIdentities({ repoRoot, onDiagnostic = null } = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const version = (command, args) => {
    try {
      const result = execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim().split("\n")[0] ?? null;
      reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "python-version", outcome: "complete", exitCode: 0, errorClass: null, signal: null });
      return result;
    } catch (error) {
      reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "python-version", outcome: "unavailable", ...identityProbeFailure(error) });
      return null;
    }
  };
  const pythonVersion = (() => {
    const venv = path.join(root, "services/local-runtime/.venv/bin/python");
    if (!fs.existsSync(venv)) {
      reportIdentityDiagnostic(onDiagnostic, { kind: "probe", probe: "python-version", outcome: "unavailable", exitCode: null, errorClass: "unavailable", signal: null });
      return null;
    }
    return version(venv, ["--version"]);
  })();
  const extensionTree = extensionDependencyTreeIdentity({ repoRoot: root, onDiagnostic });
  const runtimeTree = runtimeDependencyTreeIdentity({ repoRoot: root, onDiagnostic });
  return {
    node: process.version,
    python: pythonVersion,
    platform: `${process.platform}-${process.arch}`,
    playwright: (() => {
      const file = path.join(root, "apps/chrome-extension/node_modules/playwright/package.json");
      if (!fs.existsSync(file)) return null;
      try {
        return JSON.parse(fs.readFileSync(file, "utf8")).version ?? null;
      } catch {
        return null;
      }
    })(),
    extensionDependencyTreeSha256: extensionTree?.treeSha256 ?? null,
    extensionDependencyCount: extensionTree?.fileCount ?? null,
    runtimeDependencyTreeSha256: runtimeTree?.treeSha256 ?? null,
    runtimeDependencyCount: runtimeTree?.fileCount ?? null,
  };
}

/** The tool identity fields that may never be absent. */
export const EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS = Object.freeze([
  "node", "python", "platform", "playwright",
  "extensionDependencyTreeSha256", "extensionDependencyCount",
  "runtimeDependencyTreeSha256", "runtimeDependencyCount",
]);

function installedToolIdentityDefects(manifest, root, onDiagnostic = null) {
  const observed = resolveToolIdentities({ repoRoot: root, onDiagnostic });
  for (const field of EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS) {
    reportIdentityDiagnostic(onDiagnostic, { kind: "identity-field", field,
      outcome: manifest.toolIdentities[field] === observed[field] ? "match" : observed[field] == null ? "unavailable" : "mismatch" });
  }
  return EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS.some((key) => manifest.toolIdentities[key] !== observed[key])
    ? [EXECUTION_CLOSURE_FAILURE.TOOL] : [];
}

/**
 * Build the execution-closure manifest of a candidate.
 */
export function buildExecutionClosureManifest({ repoRoot, runId = null, includeNodeRows = false } = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const closure = resolveExecutionClosure({ repoRoot: root, includeNodeRows });
  const contractFiles = EXECUTION_CLOSURE_PROFILES[includeNodeRows === true ? "nodeRows" : "legacy"];
  return {
    schemaVersion: EXECUTION_CLOSURE_SCHEMA,
    batch: "GC-B6 CANDIDATE EXECUTION CLOSURE",
    runId: runId ?? null,
    createdAtUtc: new Date().toISOString(),
    roots: EXECUTION_CLOSURE_ROOTS.map((entry) => ({ ...entry })),
    contractFiles: contractFiles.map((entry) => ({ ...entry })),
    toolBindings: EXECUTION_CLOSURE_TOOL_BINDINGS.map((entry) => ({ ...entry })),
    toolIdentities: resolveToolIdentities({ repoRoot: root }),
    fileCount: closure.files.length,
    files: closure.files,
    unresolved: closure.unresolved,
  };
}

/**
 * TRUE when a declared relative path is a safe repository-relative path.
 *
 * A declaration may never be absolute, may never escape the repository and
 * may never carry a platform separator: the manifest is portable.
 */
export function isSafeClosureRelative(relative) {
  if (typeof relative !== "string" || !relative) return false;
  if (relative.startsWith("/")) return false;
  if (relative.includes("\\")) return false;
  if (relative.includes("..")) return false;
  if (relative.split("/").some((part) => part === "")) return false;
  return true;
}

/**
 * The defects of the DECLARATIONS of a manifest.
 *
 * GC-B6O: the roots, the contract files and the tool bindings are an
 * EXACT-SHAPE declaration. A missing, an extra, a duplicated, a reordered,
 * a re-keyed, a re-kinded, an outside-root or a symlinked declaration is a
 * defect: a caller may never weaken the owner constants.
 */
export function executionClosureDeclarationDefects(manifest) {
  const ok = declaredClosureProfile(manifest) !== null;
  return { ok, codes: ok ? [] : [EXECUTION_CLOSURE_FAILURE.DECLARATION] };
}

/**
 * The fixed public CONTRACT INPUTS projection. The optional node-row package
 * is bound by the full closure manifest and validated separately by the operator.
 *
 * The identity is a KEY, a digest and a byte count. It never carries a path,
 * a byte or a Provider identity.
 */
export function contractInputIdentities(manifest) {
  const files = new Map();
  for (const entry of manifest?.files ?? []) {
    if (typeof entry?.relative !== "string") continue;
    files.set(entry.relative, entry);
  }
  const identities = [];
  for (const declaration of EXECUTION_CLOSURE_FILES) {
    const entry = files.get(declaration.relative);
    if (!entry) continue;
    identities.push({
      key: declaration.key,
      sha256: typeof entry.sha256 === "string" ? entry.sha256 : null,
      byteCount: Number.isInteger(entry.byteCount) ? entry.byteCount : null,
    });
  }
  return identities.sort((left, right) => left.key.localeCompare(right.key));
}

/**
 * The defects of a manifest itself.
 *
 * An unresolved import, a missing root, an absent tool identity and a
 * symbolic link inside the executed bytes are all defects of the manifest:
 * the closure may never be built from an incomplete input.
 */
export function executionClosureManifestDefects(manifest) {
  const codes = [];
  if (!manifest || typeof manifest !== "object" || manifest.schemaVersion !== EXECUTION_CLOSURE_SCHEMA) {
    return { ok: false, codes: [EXECUTION_CLOSURE_FAILURE.SCHEMA] };
  }
  const profile = declaredClosureProfile(manifest);
  if (profile === null) codes.push(EXECUTION_CLOSURE_FAILURE.DECLARATION);
  const contractFiles = EXECUTION_CLOSURE_PROFILES[profile ?? "legacy"];
  if (!Array.isArray(manifest.files) || manifest.files.length === 0) {
    codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_ROOT);
  }
  if (Array.isArray(manifest.unresolved) && manifest.unresolved.length > 0) {
    codes.push(EXECUTION_CLOSURE_FAILURE.UNRESOLVED);
    // A MISSING ROOT is its own defect: the executed tree is not there.
    const rootKeys = new Set(EXECUTION_CLOSURE_ROOTS.map((entry) => entry.key));
    for (const entry of manifest.unresolved) {
      const key = String(entry).split(":")[0];
      if (rootKeys.has(key)) {
        codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_ROOT);
        break;
      }
    }
  }
  for (const entry of manifest.files ?? []) {
    if (entry?.symlink === true) codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
    if (typeof entry?.relative === "string" && (entry.relative.startsWith("/") || entry.relative.includes(".."))) {
      codes.push(EXECUTION_CLOSURE_FAILURE.OUTSIDE);
    }
  }
  // GC-B6O: every DECLARED contract and configuration file must be
  // represented EXACTLY ONCE in the manifest files, with a digest and a
  // byte count. A declaration that is absent, duplicated or unidentified is
  // an UNREPRESENTED contract: the manifest may not claim a closure it does
  // not carry.
  const represented = new Map();
  const selectedContracts = new Set(contractFiles.map(entry => entry.relative));
  for (const entry of manifest.files ?? []) {
    if (typeof entry?.relative !== "string") continue;
    if ((entry.relative === NODE_ROWS_CONTRACT_ROOT || entry.relative.startsWith(`${NODE_ROWS_CONTRACT_ROOT}/`))
        && !selectedContracts.has(entry.relative)) codes.push(EXECUTION_CLOSURE_FAILURE.DECLARATION);
    represented.set(entry.relative, (represented.get(entry.relative) ?? 0) + 1);
  }
  for (const declaration of contractFiles) {
    const count = represented.get(declaration.relative) ?? 0;
    if (count !== 1) {
      codes.push(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED);
      continue;
    }
    const entry = (manifest.files ?? []).find((candidate) => candidate?.relative === declaration.relative);
    if (!entry || entry.symlink === true) {
      codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
      continue;
    }
    if (typeof entry.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      codes.push(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED);
      continue;
    }
    if (!Number.isInteger(entry.byteCount) || entry.byteCount <= 0) {
      codes.push(EXECUTION_CLOSURE_FAILURE.CONTRACT_UNREPRESENTED);
    }
  }
  for (const key of EXECUTION_CLOSURE_TOOL_IDENTITY_KEYS) {
    const value = manifest.toolIdentities?.[key];
    if (value === null || value === undefined || value === "") {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_MISSING);
    }
  }
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort() };
}

/**
 * Verify an execution-closure manifest against the working tree.
 *
 * The verification is a three-way comparison: the manifest's file SET, the
 * manifest's digests and the freshly RESOLVED closure. A missing file, an
 * extra executed file, a symbolic link or a digest drift is a defect.
 */
export function verifyExecutionClosure({ manifest, repoRoot } = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const codes = [];
  const manifestVerdict = executionClosureManifestDefects(manifest);
  if (!manifestVerdict.ok) {
    return {
      ok: false,
      codes: manifestVerdict.codes,
      drifted: [],
      missing: [],
      extra: [],
      unresolved: manifest.unresolved ?? [],
    };
  }
  const recorded = new Map((manifest.files ?? []).map((entry) => [entry.relative, entry]));
  const resolved = resolveExecutionClosure({ repoRoot: root, includeNodeRows: declaredClosureProfile(manifest) === "nodeRows" });
  const current = new Map(resolved.files.map((entry) => [entry.relative, entry]));
  const missing = [];
  const extra = [];
  const drifted = [];
  for (const [relative, entry] of recorded) {
    if (!current.has(relative)) {
      missing.push(relative);
      continue;
    }
    const observed = current.get(relative);
    if (entry.symlink === true || observed.symlink === true) {
      codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
      drifted.push(relative);
      continue;
    }
    if (entry.sha256 !== observed.sha256) {
      drifted.push(relative);
    }
  }
  for (const relative of current.keys()) {
    if (!recorded.has(relative)) extra.push(relative);
  }
  if (missing.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_FILE);
  if (extra.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.EXTRA_FILE);
  if (drifted.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.DRIFT);
  for (const relative of [...recorded.keys(), ...current.keys()]) {
    if (relative.startsWith("/") || relative.includes("..")) {
      codes.push(EXECUTION_CLOSURE_FAILURE.OUTSIDE);
      break;
    }
  }
  codes.push(...installedToolIdentityDefects(manifest, root));
  return {
    ok: codes.length === 0,
    codes: [...new Set(codes)].sort(),
    drifted: drifted.sort(),
    missing: missing.sort(),
    extra: extra.sort(),
    unresolved: resolved.unresolved,
  };
}

/**
 * Materialize the candidate into a uniquely owned, repository-external
 * snapshot.
 *
 * The snapshot holds a COPY of every executed file: the snapshot is
 * immutable by construction, because the copy is a new file and never a link
 * to the working tree. The tool bindings are the declared exception: they
 * are links to the pinned dependency trees.
 */
export function materializeExecutionSnapshot({ manifest, repoRoot, snapshotRoot, toolRoot = null } = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const tools = path.resolve(toolRoot ?? repoRoot ?? process.cwd());
  const target = path.resolve(snapshotRoot);
  const codes = [];
  if (fs.existsSync(target)) {
    return { ok: false, codes: [EXECUTION_CLOSURE_FAILURE.MUTABLE], snapshotRoot: target, fileCount: 0 };
  }
  const manifestVerdict = executionClosureManifestDefects(manifest);
  if (!manifestVerdict.ok) {
    return { ok: false, codes: manifestVerdict.codes, snapshotRoot: target, fileCount: 0 };
  }
  fs.mkdirSync(target, { recursive: true, mode: 0o700 });
  let fileCount = 0;
  const toolBindingPrefixes = (manifest.toolBindings ?? []).map((binding) => binding.relative);
  for (const entry of manifest.files ?? []) {
    if (entry.symlink === true) {
      codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
      continue;
    }
    const source = path.join(root, entry.relative);
    const isToolBindingMember = toolBindingPrefixes.some((prefix) =>
      entry.relative === prefix || entry.relative.startsWith(`${prefix}/`));
    if (!fs.existsSync(source)) {
      codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_FILE);
      continue;
    }
    if (isToolBindingMember) {
      try {
        const stat = fs.lstatSync(source);
        const bytes = fs.readFileSync(source);
        if (!stat.isFile() || stat.isSymbolicLink()) {
          codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
        } else if (bytes.length !== entry.byteCount || sha256(bytes) !== entry.sha256) {
          codes.push(EXECUTION_CLOSURE_FAILURE.DRIFT);
        } else {
          // The enclosing binding is materialized once below. Its declared
          // descendants remain manifest-checked through that pinned link.
          fileCount += 1;
        }
      } catch {
        codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_FILE);
      }
      continue;
    }
    const destination = path.join(target, entry.relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
    fs.copyFileSync(source, destination);
    fs.chmodSync(destination, 0o600);
    fileCount += 1;
  }
  // The TOOL BINDINGS: a declared link to the pinned dependency tree.
  for (const binding of manifest.toolBindings ?? []) {
    const source = path.join(tools, binding.relative);
    if (!fs.existsSync(source)) {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
      continue;
    }
    const destination = path.join(target, binding.relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true, mode: 0o700 });
    try {
      fs.symlinkSync(source, destination, "dir");
    } catch {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
    }
  }
  return { ok: codes.length === 0, codes: [...new Set(codes)].sort(), snapshotRoot: target, fileCount };
}

/**
 * Verify a MATERIALIZED snapshot against the manifest.
 *
 * The snapshot is verified on its own bytes: a symlink, a drifted digest, a
 * missing file or an EXTRA executable byte inside it is a defect. The extra
 * check is what makes the snapshot SEALED: a byte that appeared after the
 * materialization is an executed byte that the manifest does not know.
 */
export function verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot = null, onDiagnostic = null } = {}) {
  const target = path.resolve(snapshotRoot);
  const codes = [];
  const drifted = [];
  const missing = [];
  const extra = [];
  const manifestVerdict = executionClosureManifestDefects(manifest);
  if (!manifestVerdict.ok) {
    return {
      ok: false,
      codes: manifestVerdict.codes,
      drifted: [],
      missing: [],
      extra: [],
      contract: { missing: [], drifted: [], extra: [] },
    };
  }
  const declared = new Set((manifest.files ?? []).map((entry) => entry.relative));
  const bindingPrefixes = (manifest.toolBindings ?? []).map((entry) => entry.relative);
  for (const entry of manifest.files ?? []) {
    if (entry.symlink === true) {
      codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
      continue;
    }
    const file = path.join(target, entry.relative);
    let stat = null;
    try {
      stat = fs.lstatSync(file);
    } catch {
      missing.push(entry.relative);
      continue;
    }
    if (stat.isSymbolicLink()) {
      codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
      drifted.push(entry.relative);
      continue;
    }
    if (sha256(fs.readFileSync(file)) !== entry.sha256) {
      drifted.push(entry.relative);
    }
  }
  // The EXTRA check: a file inside the snapshot that the manifest does not
  // declare is an executed byte the seal does not know.
  if (fs.existsSync(target)) {
    const present = [];
    walkTree(target, ".", present);
    for (const member of present) {
      if (member.kind === "symlink") {
        // A tool binding is the declared exception; any other link is a
        // mutable path.
        const isBinding = bindingPrefixes.some((prefix) => member.relative === prefix
          || member.relative.startsWith(`${prefix}/`));
        if (!isBinding) {
          codes.push(EXECUTION_CLOSURE_FAILURE.SYMLINK);
          drifted.push(member.relative);
        }
        continue;
      }
      if (bindingPrefixes.some((prefix) => member.relative === prefix
        || member.relative.startsWith(`${prefix}/`))) continue;
      if (!declared.has(member.relative)) extra.push(member.relative);
    }
  }
  const tools = typeof toolRoot === "string" && path.isAbsolute(toolRoot) ? path.resolve(toolRoot) : null;
  if (!tools) codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_MISSING);
  // Resolve only the caller-bound tool root, never discover authority from a snapshot link.
  for (const binding of manifest.toolBindings ?? []) {
    const link = path.join(target, binding.relative);
    let stat = null;
    try {
      stat = fs.lstatSync(link);
    } catch {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
      continue;
    }
    if (!stat.isSymbolicLink() || !tools) {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
      continue;
    }
    let resolved = null;
    try {
      const expected = path.join(tools, binding.relative);
      const linkTarget = path.resolve(path.dirname(link), fs.readlinkSync(link));
      if (linkTarget !== expected || !fs.statSync(expected).isDirectory()) {
        codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
        continue;
      }
      resolved = fs.realpathSync(link);
      if (resolved !== fs.realpathSync(expected)) {
        codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
        continue;
      }
    } catch {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
      continue;
    }
    if (!fs.existsSync(resolved)) {
      codes.push(EXECUTION_CLOSURE_FAILURE.TOOL_BINDING);
    }
  }
  if (tools) codes.push(...installedToolIdentityDefects(manifest, tools, onDiagnostic));
  if (missing.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.MISSING_FILE);
  if (drifted.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.DRIFT);
  if (extra.length > 0) codes.push(EXECUTION_CLOSURE_FAILURE.SNAPSHOT_EXTRA);
  // GC-B6O: the CONTRACT facts of the snapshot. A missing, a drifted, a
  // RELOCATED (an undeclared byte beside the declared contract) or a
  // SYMLINKED contract is reported by its own list, so the causal boundary
  // is visible without a path.
  const contractFiles = EXECUTION_CLOSURE_PROFILES[declaredClosureProfile(manifest)];
  const contractDirectories = new Set(contractFiles.map((entry) => path.posix.dirname(entry.relative)));
  const contractMissing = [];
  const contractDrifted = [];
  for (const declaration of contractFiles) {
    const file = path.join(target, declaration.relative);
    let stat = null;
    try {
      stat = fs.lstatSync(file);
    } catch {
      contractMissing.push(declaration.relative);
      continue;
    }
    if (stat.isSymbolicLink()) {
      contractDrifted.push(declaration.relative);
      continue;
    }
    const recorded = (manifest.files ?? []).find((entry) => entry?.relative === declaration.relative);
    if (!recorded || sha256(fs.readFileSync(file)) !== recorded.sha256) {
      contractDrifted.push(declaration.relative);
    }
  }
  const contractExtra = extra.filter((relative) => contractDirectories.has(path.posix.dirname(relative)));
  return {
    ok: codes.length === 0,
    codes: [...new Set(codes)].sort(),
    drifted: drifted.sort(),
    missing: missing.sort(),
    extra: extra.sort(),
    contract: {
      missing: contractMissing.sort(),
      drifted: contractDrifted.sort(),
      extra: contractExtra.sort(),
    },
  };
}

/**
 * The tree digest of ONE executed root.
 *
 * It is the proof that the Runtime, the extension and the child harness
 * executed the SNAPSHOT bytes: the digest of the tree they really used.
 */
export function executionTreeDigest({ productRoot, relative }) {
  const root = path.resolve(productRoot);
  const target = path.join(root, relative);
  if (!fs.existsSync(target)) return null;
  const members = [];
  walkTree(root, relative, members);
  const lines = members
    .filter((member) => member.kind === "file")
    .map((member) => `${member.relative}:${sha256(fs.readFileSync(path.join(root, member.relative)))}`)
    .sort();
  if (lines.length === 0) return null;
  return sha256(lines.join("\n"));
}

/**
 * The EXECUTION ROOT identities of a candidate.
 *
 * They name WHAT the candidate really executed: the product root source, the
 * digests of the executed trees and the digests of the executed harness
 * files. They never carry a path.
 */
export function resolveExecutionRootIdentities({ productRoot, repoRoot = null, runnerFile = null } = {}) {
  const product = path.resolve(productRoot);
  const runtimeTree = executionTreeDigest({ productRoot: product, relative: "services/local-runtime/navia_runtime" });
  const extensionTree = executionTreeDigest({ productRoot: product, relative: "apps/chrome-extension/chrome-mv3-unpacked" });
  const harnessTree = executionTreeDigest({ productRoot: product, relative: "scripts/stage_b_b5_3" });
  const runnerDigest = (() => {
    if (!runnerFile) return null;
    const file = path.resolve(runnerFile);
    if (!fs.existsSync(file)) return null;
    return sha256(fs.readFileSync(file));
  })();
  const protocol = (() => {
    const rubric = path.join(product, "scripts/stage_b_b5_3/protocol/review-rubric.v1.md");
    const prompt = path.join(product, "scripts/stage_b_b5_3/protocol/review-prompt.v1.md");
    const read = (file) => (fs.existsSync(file) ? sha256(fs.readFileSync(file)) : null);
    return { rubricSha256: read(rubric), promptSha256: read(prompt) };
  })();
  return {
    runtimeTreeSha256: runtimeTree,
    extensionTreeSha256: extensionTree,
    harnessTreeSha256: harnessTree,
    runnerFileSha256: runnerDigest,
    protocol,
  };
}
