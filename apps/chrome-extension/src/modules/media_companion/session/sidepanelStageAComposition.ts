// The SIDEPANEL Stage A composition seam.
//
// GC-B6T: the sidepanel's enable-to-acquisition composition has ONE seam.
// The sidepanel uses it and the process-level composition test drives the
// SAME seam, so the production surface and the test can never drift.
//
// The seam owns THREE things and nothing else:
//
//   * the trusted click: the browser permission request is issued from the
//     click callback, so the user gesture is preserved;
//   * the resume paths: they never re-request the browser permission;
//   * the delivery of the chain RESULT to the visible surface.
//
// The chain itself lives in the ONE production owner
// (`StageAOrchestrator`).

import type {
  StageACredentialMode,
  StageAResult,
  StageAOrchestrator,
} from "./StageAOrchestrator";
import type { MediaConsentPolicyRecord, PortalSessionCapability } from "./contracts";

export type SidepanelStageACompositionDependencies = {
  /** The ONE production Stage A owner. */
  orchestrator: StageAOrchestrator;
  /** The credential path of the surface. */
  credentialMode(): StageACredentialMode;
  /** The delivery of the chain result to the surface. */
  onResult(result: StageAResult): void;
  /**
   * The delivery of the policy and the capability RECORDS to the surface.
   *
   * The records are delivered as soon as the product knows them, so the
   * Runtime access surface can render while the chain waits for it.
   */
  onRecords?(records: { policy: MediaConsentPolicyRecord | null; capability: PortalSessionCapability | null }): void;
  /** The delivery of an unexpected failure to the surface. */
  onError(message: string): void;
};

export type SidepanelStageAComposition = {
  /**
   * The trusted click.
   *
   * The permission request is issued from THIS callback: the browser
   * requires it inside the user gesture.
   */
  authorize(): void;
  /** The resume path of the configured credential. */
  resume(taskId?: string): Promise<void>;
  /** The resume path of the leased credential. */
  resumeLeased(taskId?: string): Promise<void>;
};

export function createSidepanelStageAComposition(
  dependencies: SidepanelStageACompositionDependencies
): SidepanelStageAComposition {
  const deliver = (result: StageAResult) => dependencies.onResult(result);
  const deliverRecords = (records: { policy: MediaConsentPolicyRecord | null; capability: PortalSessionCapability | null }) => {
    dependencies.onRecords?.(records);
  };
  const orchestrator = dependencies.orchestrator;
  if (dependencies.onRecords) {
    orchestrator.setRecordSink(deliverRecords);
  }
  return {
    authorize(): void {
      void orchestrator
        .start({ requestPermission: true, mode: dependencies.credentialMode() })
        .then(deliver)
        .catch((error: unknown) => {
          dependencies.onError(error instanceof Error ? error.message : "浏览器权限请求失败");
        });
    },
    async resume(taskId?: string): Promise<void> {
      // The PAUSED attempt keeps ITS credential mode: the current setting may
      // change while the attempt waits for the Runtime, and a resume that
      // changed the mode would be an identity conflict.
      const mode = orchestrator.pausedMode ?? dependencies.credentialMode();
      deliver(await orchestrator.start({
        requestPermission: false,
        mode,
        taskId,
      }));
    },
    async resumeLeased(taskId?: string): Promise<void> {
      const mode = orchestrator.pausedMode ?? "leased";
      deliver(await orchestrator.start({
        requestPermission: false,
        mode,
        taskId,
      }));
    },
  };
}
