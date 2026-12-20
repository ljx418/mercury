// The PRODUCTION Stage A orchestration owner.
//
// GC-B6T: the enable-to-acquisition chain has ONE owner. The sidepanel
// imports and uses it, and the process-level composition test drives the
// SAME owner. There is no second implementation of the transition rules in a
// test or in the harness.
//
// The chain is:
//
//   1. request the named and the host permissions from the REAL
//      `PortalPermissionClient` (the request is issued synchronously from
//      the click callback, so the trusted user gesture is preserved);
//   2. record the grant or the denial through the REAL session message
//      contract;
//   3. re-read the policy and inspect the capability;
//   4. require the REAL Runtime-connected fact;
//   5. establish the configured or the leased credential path;
//   6. collect the current media context;
//   7. call the REAL `MediaAcquisitionClient` resolve and execute path;
//   8. expose the resulting authoritative task identity and state.
//
// The owner publishes ONE exact-key, privacy-safe observation. It never
// carries a title, a URL, a BVID, a task id, a Cookie, a token, a key, a
// Provider identity, a response body, a free-form error, a command or a
// path.

import type { MediaAcquisitionClient, MediaAcquisitionStartResult } from "../acquisition";
import type { PortalCredentialLease } from "./credential/contracts";
import { isPortalCredentialLease } from "./credential/validateCredentialTransportContracts";
import type { PortalCredentialChannelClient } from "./credential/PortalCredentialChannelClient";
import type { PortalCredentialMessageClient } from "./credential/PortalCredentialMessageClient";
import type { PortalPermissionClient } from "./PortalPermissionClient";
import type { MediaConsentPolicyRecord, PortalSessionCapability } from "./contracts";
import type { PortalSessionMessageClient } from "./PortalSessionMessageClient";

// GC-B6T: the observation contract is ONE shared JSON document. The product
// owner and the acceptance harness read the SAME file, so the exact key set
// and the allowlisted enums can never drift apart.
import contract from "./stageAObservationContract.json";

/** The EXACT phases of the Stage A chain. */
export const STAGE_A_PHASES = Object.freeze(
  contract.phases as readonly (typeof contract.phases)[number][],
);

export type StageAPhase = (typeof STAGE_A_PHASES)[number];

/** The EXACT key set of the product observation. */
export const STAGE_A_OBSERVATION_KEYS = Object.freeze(
  contract.keys as readonly (typeof contract.keys)[number][],
);

export type StageAObservation = {
  phase: StageAPhase;
  permissionNamed: boolean | null;
  permissionHost: boolean | null;
  policy: "absent" | "not_granted" | "granted" | "unknown";
  capability: "absent" | "available" | "unavailable" | "unknown";
  runtime: "absent" | "connected" | "disconnected" | "unknown";
  credential: "absent" | "idle" | "establishing" | "ready" | "failed" | "unknown";
  acquisition: "absent" | "idle" | "starting" | "input_acquired" | "awaiting_capture" | "blocked" | "attached" | "published" | "failed" | "unknown";
  failureCode: string | null;
  transitionCount: number;
};

/** The allowlisted PRODUCT failure codes of the observation. */
export const STAGE_A_FAILURE_CODES = Object.freeze(
  contract.failureCodes as readonly (typeof contract.failureCodes)[number][],
);

/** The generic code of an UNCLASSIFIED failure. */
export const STAGE_A_GENERIC_FAILURE = "V3_MEDIA_STAGE_A_FAILED";

/** The credential path of the chain. */
export type StageACredentialMode = "configured" | "leased";

export type StageAOrchestratorDependencies = {
  adapterId: string;
  policyId: string;
  policyRevision: number;
  credentialNameSetSha256?: string;
  permissionClient: PortalPermissionClient;
  sessionMessageClient: PortalSessionMessageClient;
  credentialChannelClient?: PortalCredentialChannelClient;
  credentialMessageClient?: PortalCredentialMessageClient;
  acquisitionClient: MediaAcquisitionClient;
  /** The REAL Runtime-connected fact of the sidepanel. */
  runtimeConnected(): boolean;
  /** The stale-tab guard: a prior page may never publish a task. */
  isCurrentTab?(): boolean;
  /** The tab epoch of the current page. It is captured when the chain starts. */
  tabEpoch?(): number | null;
  /** The task id factory of the production session. */
  createTaskId?(): string;
  /** The observation sink of the production surface. */
  publish(observation: StageAObservation): void;
};

/**
 * The LOGICAL ATTEMPT of the Stage A chain.
 *
 * It is ONE explicit state: the task id, the INITIAL tab epoch, the
 * credential mode and the lifecycle. It is preserved ONLY across a
 * `waiting_runtime` resume, and it is cleared on every terminal outcome and
 * after the acquisition, so a later user action always receives a FRESH task
 * id and a FRESH initial tab epoch.
 */
export type StageALogicalAttempt = {
  taskId: string;
  tabEpoch: number | null;
  mode: StageACredentialMode;
  state: "running" | "waiting_runtime" | "acquired" | "terminal";
};

export type StageAResult = {
  observation: StageAObservation;
  policy: MediaConsentPolicyRecord | null;
  capability: PortalSessionCapability | null;
  acquisition: MediaAcquisitionStartResult | null;
  lease: PortalCredentialLease | null;
  /**
   * The tab epoch of the attempt that produced this result.  The caller
   * suppresses a STALE result: a tab switch must not backfill the new UI
   * with the previous page's task or lease.
   */
  tabEpoch: number | null;
};

export type StageAStartOptions = {
  /**
   * TRUE when the chain may issue the browser permission request.
   *
   * It is TRUE only for the trusted click callback: the browser requires the
   * permission request to run inside the user gesture.
   */
  requestPermission: boolean;
  /** The credential path of this run. */
  mode: StageACredentialMode;
  /** The task id of a resumed task. */
  taskId?: string;
};

/** The empty observation of a chain that never started. */
export function idleStageAObservation(): StageAObservation {
  return {
    phase: "idle",
    permissionNamed: null,
    permissionHost: null,
    policy: "absent",
    capability: "absent",
    runtime: "absent",
    credential: "absent",
    acquisition: "absent",
    failureCode: null,
    transitionCount: 0,
  };
}

/** The exact key set check of the observation. */
export function isExactStageAObservation(value: unknown): value is StageAObservation {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const actual = Object.keys(value).sort();
  const expected = [...STAGE_A_OBSERVATION_KEYS].sort();
  if (actual.length !== expected.length) return false;
  if (!actual.every((key, index) => key === expected[index])) return false;
  const observation = value as StageAObservation;
  if (!STAGE_A_PHASES.includes(observation.phase)) return false;
  if (observation.permissionNamed !== null && typeof observation.permissionNamed !== "boolean") return false;
  if (observation.permissionHost !== null && typeof observation.permissionHost !== "boolean") return false;
  // GC-B6T: EVERY enum comes from the ONE shared contract. A duplicated
  // literal here would drift from the contract and from the harness.
  if (!(contract.policyStates as readonly unknown[]).includes(observation.policy)) return false;
  if (!(contract.capabilityStates as readonly unknown[]).includes(observation.capability)) return false;
  if (!(contract.runtimeStates as readonly unknown[]).includes(observation.runtime)) return false;
  if (!(contract.credentialStates as readonly unknown[]).includes(observation.credential)) return false;
  if (!(contract.acquisitionStates as readonly unknown[]).includes(observation.acquisition)) return false;
  if (observation.failureCode !== null && !STAGE_A_FAILURE_CODES.includes(observation.failureCode)) return false;
  if (!Number.isInteger(observation.transitionCount) || observation.transitionCount < 0) return false;
  return true;
}

/** The allowlisted failure code of an arbitrary error. */
export function stageAFailureCode(error: unknown): string {
  const raw = typeof error === "object" && error !== null
    ? (error as { code?: unknown }).code
    : null;
  const message = error instanceof Error ? error.message : String(error ?? "");
  const candidate = typeof raw === "string" && raw ? raw : message;
  const head = candidate.split(":")[0];
  if (STAGE_A_FAILURE_CODES.includes(head)) return head;
  if (STAGE_A_FAILURE_CODES.includes(candidate)) return candidate;
  return STAGE_A_GENERIC_FAILURE;
}

export class StageAOrchestrator {
  readonly #dependencies: StageAOrchestratorDependencies;
  #observation: StageAObservation = idleStageAObservation();
  #policy: MediaConsentPolicyRecord | null = null;
  #capability: PortalSessionCapability | null = null;
  #acquisition: MediaAcquisitionStartResult | null = null;
  #lease: PortalCredentialLease | null = null;
  // The CURRENT logical attempt. It survives ONLY a `waiting_runtime` pause.
  #attempt: StageALogicalAttempt | null = null;
  // The tab epoch of the SETTLED attempt. It is preserved across the settle
  // so that the result of a finished chain still carries the epoch of the
  // page it belongs to: a caller can compare it with its own epoch and
  // suppress a stale publication.
  #settledTabEpoch: number | null = null;
  #recordSink: ((records: { policy: MediaConsentPolicyRecord | null; capability: PortalSessionCapability | null }) => void) | null = null;
  #inFlight: Promise<StageAResult> | null = null;

  constructor(dependencies: StageAOrchestratorDependencies) {
    this.#dependencies = dependencies;
  }

  /** The LAST published observation. */
  get observation(): StageAObservation {
    return this.#observation;
  }

  /**
   * The credential mode of the PAUSED attempt, or null when there is none.
   *
   * The owner is the authority of the attempt identity: a resume uses THIS
   * mode and never the current setting, so an asynchronous settings read can
   * never turn a paused attempt into a conflict.
   */
  get pausedMode(): StageACredentialMode | null {
    if (!this.#attempt || this.#attempt.state !== "waiting_runtime") return null;
    return this.#attempt.mode;
  }

  /**
   * Run the chain.
   *
   * The chain is IDEMPOTENT: a duplicate React effect or a duplicate click
   * returns the SAME in-flight run and never duplicates the acquisition.
   */
  async start(options: StageAStartOptions): Promise<StageAResult> {
    if (this.#inFlight) return this.#inFlight;
    const resolution = this.#resolveResume(options);
    if (resolution === "conflict") {
      // A resume that changes the IDENTITY of the paused attempt is refused:
      // the attempt is never silently re-identified.
      this.#publish({ phase: "failed", failureCode: "V3_MEDIA_STAGE_A_ATTEMPT_CONFLICT" });
      this.#settle("terminal");
      return this.#result();
    }
    this.#inFlight = this.#run(options, resolution).finally(() => {
      this.#inFlight = null;
    });
    return this.#inFlight;
  }

  /**
   * The attempt that a start RESUMES.
   *
   * It is the paused attempt and ONLY the paused attempt. A start with a
   * different credential mode or with a different task id is a conflict.
   */
  #resolveResume(options: StageAStartOptions): StageALogicalAttempt | null | "conflict" {
    const attempt = this.#attempt;
    if (!attempt || attempt.state !== "waiting_runtime") return null;
    if (attempt.mode !== options.mode) return "conflict";
    if (typeof options.taskId === "string" && options.taskId !== attempt.taskId) return "conflict";
    return attempt;
  }

  /**
   * Settle the CURRENT attempt.
   *
   * A terminal outcome and an acquisition both END the attempt, so a later
   * user action always receives a FRESH task id and a FRESH initial tab
   * epoch.
   */
  #settle(state: "terminal" | "acquired"): void {
    if (this.#attempt) {
      this.#attempt.state = state;
      // The epoch of the settled attempt is PRESERVED: the result of the
      // chain still belongs to the page the attempt started on.
      this.#settledTabEpoch = this.#attempt.tabEpoch;
    }
    this.#attempt = null;
  }

  /**
   * Reset the ATTEMPT-SCOPED state of a FRESH attempt.
   *
   * The observation, the acquisition and the lease belong to ONE logical
   * attempt. A fresh attempt resets them ATOMICALLY, before its first
   * transition, so it can never publish the task outcome, the lease, the
   * failure or the acquisition of a prior attempt. A RESUMED attempt keeps
   * its own state and never resets it.
   */
  #resetAttemptState(): void {
    this.#observation = idleStageAObservation();
    this.#acquisition = null;
    this.#lease = null;
  }

  /** The RESULT of the chain: the observation and the internal records. */
  #result(): StageAResult {
    return {
      observation: this.#observation,
      policy: this.#policy,
      capability: this.#capability,
      acquisition: this.#acquisition,
      lease: this.#lease,
      tabEpoch: this.#attempt ? this.#attempt.tabEpoch : this.#settledTabEpoch
    };
  }

  /**
   * Bind the RECORDS sink of the production surface.
   *
   * The policy and the capability records are delivered as soon as the
   * product knows them, NOT when the whole chain returns. The Runtime access
   * surface is rendered from the granted policy, so a chain that waits for
   * the Runtime can only be resumed when the records are already applied.
   */
  setRecordSink(sink: (records: { policy: MediaConsentPolicyRecord | null; capability: PortalSessionCapability | null }) => void): void {
    this.#recordSink = sink;
  }

  /** Deliver the policy and the capability records to the surface. */
  #publishRecords(): void {
    if (!this.#recordSink) return;
    this.#recordSink({
      policy: this.#policy,
      capability: this.#capability,
    });
  }

  #publish(patch: Partial<StageAObservation>): StageAObservation {
    this.#observation = {
      ...this.#observation,
      ...patch,
      transitionCount: this.#observation.transitionCount + 1,
    };
    this.#dependencies.publish(this.#observation);
    return this.#observation;
  }

  async #run(options: StageAStartOptions, resume: StageALogicalAttempt | null): Promise<StageAResult> {
    const dependencies = this.#dependencies;
    // The LOGICAL ATTEMPT: a fresh one, or the paused attempt that is
    // resumed. Its INITIAL tab epoch is captured ONCE and preserved across
    // the pause, so a page switch while the attempt waits for the Runtime
    // INVALIDATES the attempt instead of replacing its authority.
    const attempt: StageALogicalAttempt = resume ?? {
      taskId: options.taskId ?? this.#createTaskId(),
      tabEpoch: dependencies.tabEpoch ? dependencies.tabEpoch() : null,
      mode: options.mode,
      state: "running",
    };
    // A FRESH attempt resets the attempt-scoped state ATOMICALLY, before its
    // first transition. A RESUMED attempt keeps its own state.
    if (resume === null) this.#resetAttemptState();
    this.#attempt = attempt;
    const currentTab = () => {
      if (attempt.tabEpoch === null) return true;
      if (dependencies.tabEpoch) return dependencies.tabEpoch() === attempt.tabEpoch;
      if (dependencies.isCurrentTab) return dependencies.isCurrentTab();
      return true;
    };
    try {
      // ---- 1. the permissions ------------------------------------------
      // A paused logical attempt has already completed the trusted-click
      // permission step. Re-entering through a duplicate click may resume it,
      // but must never request the browser permission a second time.
      if (options.requestPermission && resume === null) {
        this.#publish({ phase: "permission_requested" });
        const permission = await dependencies.permissionClient.request(dependencies.adapterId);
        const granted = permission.namedPermissionGranted === true && permission.hostPermissionGranted === true;
        this.#publish({
          permissionNamed: permission.namedPermissionGranted === true ? true : (permission.namedPermissionGranted === false ? false : null),
          permissionHost: permission.hostPermissionGranted === true ? true : (permission.hostPermissionGranted === false ? false : null),
          phase: granted ? "permission_granted" : "permission_denied",
        });
        if (!granted) {
          // ---- 2. the recorded denial -----------------------------------
          const denial = await dependencies.sessionMessageClient.recordDenial(dependencies.adapterId);
          if (denial.ok) { this.#policy = denial.value; this.#publishRecords(); }
          if (!denial.ok) {
            this.#publish({ phase: "failed", failureCode: stageAFailureCode(denial.failureCode) });
            this.#settle("terminal");
            return this.#result();
          }
          this.#publish({
            phase: "consent_recorded",
            policy: denial.value.status === "granted" ? "granted" : "not_granted",
            failureCode: "V3_MEDIA_POLICY_NOT_GRANTED",
          });
          this.#publish({ phase: "denied", acquisition: "idle", credential: "idle" });
          this.#settle("terminal");
          return this.#result();
        }
        // ---- 2. the recorded grant ------------------------------------
        const grant = await dependencies.sessionMessageClient.recordGrant(dependencies.adapterId);
        if (grant.ok) { this.#policy = grant.value; this.#publishRecords(); }
        if (!grant.ok) {
          this.#publish({ phase: "failed", failureCode: stageAFailureCode(grant.failureCode) });
          this.#settle("terminal");
          return this.#result();
        }
        this.#publish({
          phase: "consent_recorded",
          policy: grant.value.status === "granted" ? "granted" : "not_granted",
        });
      } else {
        // The chain resumes without a gesture: the permission state is READ,
        // never requested.
        const permission = await dependencies.permissionClient.containsForAdapter(dependencies.adapterId);
        this.#publish({
          permissionNamed: permission.namedPermissionGranted === true ? true : (permission.namedPermissionGranted === false ? false : null),
          permissionHost: permission.hostPermissionGranted === true ? true : (permission.hostPermissionGranted === false ? false : null),
        });
      }

      // ---- 3. the policy and the capability ---------------------------
      const policy = await dependencies.sessionMessageClient.getPolicy(dependencies.adapterId);
      if (!policy.ok) {
        this.#publish({ phase: "failed", failureCode: stageAFailureCode(policy.failureCode) });
        this.#settle("terminal");
        return this.#result();
      }
      this.#policy = policy.value;
      this.#publishRecords();
      this.#publish({
        phase: "policy_refreshed",
        policy: policy.value.status === "granted" ? "granted" : "not_granted",
      });
      if (policy.value.status !== "granted") {
        this.#publish({ phase: "denied", capability: "absent", credential: "idle", acquisition: "idle" });
        this.#settle("terminal");
        return this.#result();
      }
      const capability = await dependencies.sessionMessageClient.inspectCapability(
        dependencies.adapterId,
        policy.value.policyRevision
      );
      if (!capability.ok) {
        this.#publish({ phase: "failed", failureCode: stageAFailureCode(capability.failureCode) });
        this.#settle("terminal");
        return this.#result();
      }
      // The STRUCTURAL fact is published BEFORE the refusal: a failed
      // capability inspection still reports what the product knows.
      const capabilityRecord = capability.value.ok ? capability.value.capability : null;
      this.#capability = capabilityRecord;
      this.#publishRecords();
      this.#publish({
        phase: "capability_checked",
        capability: capabilityRecord?.status === "available" ? "available" : "unavailable",
      });
      if (!capability.value.ok) {
        this.#publish({ phase: "failed", failureCode: stageAFailureCode(capability.value.failureCode) });
        this.#settle("terminal");
        return this.#result();
      }
      const session = capability.value.capability;
      // Only the leased path needs a browser login. Runtime validates its own session.
      const missingBrowserLogin = session.status === "unavailable"
        && session.failureCode === "V3_MEDIA_SESSION_COOKIE_MISSING"
        && session.permissionState?.namedPermissionGranted === true
        && session.permissionState.hostPermissionGranted === true;
      if (session.status !== "available" && !(options.mode === "configured" && missingBrowserLogin)) {
        this.#publish({
          phase: "denied",
          credential: "idle",
          acquisition: "idle",
          failureCode: missingBrowserLogin ? "V3_MEDIA_SESSION_COOKIE_MISSING" : "V3_MEDIA_SESSION_PERMISSION_REQUIRED",
        });
        this.#settle("terminal");
        return this.#result();
      }

      // ---- 4. the Runtime-connected fact -------------------------------
      if (!dependencies.runtimeConnected()) {
        // The Runtime access surface is rendered from the GRANTED policy. The
        // attempt therefore PAUSES in a NON-TERMINAL state: the records are
        // already applied, and the same logical attempt resumes when the
        // Runtime reports connected.
        attempt.state = "waiting_runtime";
        this.#publish({ phase: "waiting_runtime", runtime: "disconnected" });
        return this.#result();
      }
      this.#publish({ phase: "runtime_required", runtime: "connected" });

      // ---- 5. the credential path --------------------------------------
      const taskId = attempt.taskId;
      let lease: PortalCredentialLease | null = null;
      if (options.mode === "leased") {
        this.#publish({ phase: "credential_establishing", credential: "establishing" });
        const established = await dependencies.credentialChannelClient!.establish({
          taskId,
          adapterId: dependencies.adapterId,
          policyId: dependencies.policyId,
          policyRevision: dependencies.policyRevision,
          credentialNameSetSha256: dependencies.credentialNameSetSha256 ?? ""
        });
        if (!established.ok) {
          this.#publish({ phase: "failed", failureCode: stageAFailureCode(established.failureCode) });
          this.#settle("terminal");
          return this.#result();
        }
        if (!isPortalCredentialLease(established.value)) {
          this.#publish({ phase: "failed", failureCode: "V3_MEDIA_CREDENTIAL_TRANSPORT_FAILED" });
          this.#settle("terminal");
          return this.#result();
        }
        lease = established.value;
        this.#lease = established.value;
        if (!currentTab()) {
          // A STALE tab may never publish a task from a prior page.
          const revoked = await dependencies.credentialMessageClient!.revokeLease(lease.leaseId);
          this.#lease = null;
          if (!revoked.ok) {
            this.#publish({ phase: "failed", failureCode: stageAFailureCode(revoked.failureCode) });
            this.#settle("terminal");
            return this.#result();
          }
          this.#publish({ phase: "denied", credential: "idle", acquisition: "idle" });
          this.#settle("terminal");
          return this.#result();
        }
        this.#publish({ phase: "credential_ready", credential: "ready" });
      } else {
        this.#publish({ phase: "credential_establishing", credential: "establishing" });
      }

      // ---- 6. the current media context, 7. the acquisition -----------
      this.#publish({ phase: "context_collected", acquisition: "starting" });
      let acquisition: MediaAcquisitionStartResult;
      try {
        acquisition = options.mode === "leased" && lease
          ? await dependencies.acquisitionClient.start(lease, {
            policyId: dependencies.policyId,
            policyRevision: dependencies.policyRevision
          })
          : await dependencies.acquisitionClient.startConfigured(taskId, dependencies.adapterId, {
            policyId: dependencies.policyId,
            policyRevision: dependencies.policyRevision
          });
      } catch (error) {
        // The chain ends: the terminal phase is `failed` and the stable code
        // carries the cause.
        this.#publish({ phase: "failed", failureCode: stageAFailureCode(error) });
        this.#settle("terminal");
        return this.#result();
      }
      this.#acquisition = acquisition;
      // A tab switch AFTER a successful acquisition of a NEW task only
      // makes the UI stale: the created task is already bound to its
      // ORIGINAL tab, so its consumed authority is never revoked here.  The
      // stale PUBLICATION is suppressed.  The ATTACHED and PUBLISHED
      // dispositions keep the existing refusal and the release of their
      // UNUSED lease.
      if (!currentTab()) {
        if (acquisition.disposition !== "created") {
          if (options.mode === "leased" && lease) {
            const revoked = await dependencies.credentialMessageClient!.revokeLease(lease.leaseId);
            this.#lease = null;
            if (!revoked.ok) {
              this.#acquisition = null;
              this.#publish({ phase: "failed", failureCode: stageAFailureCode(revoked.failureCode) });
              this.#settle("terminal");
              return this.#result();
            }
          }
          this.#acquisition = null;
          this.#publish({ phase: "denied", acquisition: "idle" });
          this.#settle("terminal");
          return this.#result();
        }
        // A CREATED task keeps running under its own owner: its consumed
        // authority is NEVER revoked by a stale page.  Only the PUBLICATION
        // of the prior page is suppressed, so the new UI never backfills
        // the task or the lease of the previous page.
        this.#acquisition = null;
        this.#lease = null;
        this.#publish({ phase: "denied", acquisition: "idle" });
        this.#settle("terminal");
        return this.#result();
      }
      // The ATTACHED or PUBLISHED acquisition: the temporary lease is
      // REVOKED through the production message client, because the work
      // belongs to an existing task and the lease must not outlive it. A
      // failed revocation fails the chain closed.
      if (options.mode === "leased" && lease && acquisition.disposition !== "created") {
        const revoked = await dependencies.credentialMessageClient!.revokeLease(lease.leaseId);
        if (!revoked.ok) {
          // A failed cleanup is terminal, and the still-uncertain credential
          // or acquisition must never be handed back to the UI as usable
          // state.
          this.#lease = null;
          this.#acquisition = null;
          this.#publish({ phase: "failed", failureCode: stageAFailureCode(revoked.failureCode) });
          this.#settle("terminal");
          return this.#result();
        }
        // The RELEASED lease is not exposed by the result.
        this.#lease = null;
      }
      this.#publish({
        phase: "acquired",
        credential: "ready",
        acquisition: acquisition.status === "input_acquired"
          ? "input_acquired"
          : (acquisition.status === "awaiting_capture" ? "awaiting_capture" : (acquisition.status === "blocked" ? "blocked" : (acquisition.status === "attached" ? "attached" : (acquisition.status === "published" ? "published" : "idle")))),
        failureCode: acquisition.failureCode,
      });
      // The acquisition ENDS the logical attempt: a later user action
      // receives a FRESH task id and a FRESH initial tab epoch.
      this.#settle("acquired");
      return this.#result();
    } catch (error) {
      this.#publish({ phase: "failed", failureCode: stageAFailureCode(error) });
      this.#settle("terminal");
      return this.#result();
    }
  }

  #fail(phase: StageAPhase, failureCode: string, detail: unknown): StageAResult {
    const message = detail instanceof Error ? detail.message : String(detail ?? "");
    const code = STAGE_A_FAILURE_CODES.includes(failureCode) ? failureCode : STAGE_A_GENERIC_FAILURE;
    void message;
    this.#publish({
      phase: phase === "permission_granted" ? "failed" : phase,
      failureCode: code,
    });
    return this.#result();
  }

  #createTaskId(): string {
    const created = this.#dependencies.createTaskId
      ? this.#dependencies.createTaskId()
      : `media_task_${crypto.randomUUID().replace(/-/g, "")}`;
    return created;
  }
}
