import {
  MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
  type MediaProcessingOwnerMessage
} from "./PortalProcessingOwnerGuard";

export type PortalProcessingOwnerSend = (message: MediaProcessingOwnerMessage) => Promise<unknown>;

export type PortalProcessingOwnerClient = {
  /** Register the lifetime of ONE newly created acquisition task. */
  register(input: { taskId: string; sourceIdentity: string; tabId: number }): Promise<boolean>;
  /** Unregister a task.  The Background requires the ACTUAL terminal evidence. */
  complete(taskId: string): Promise<boolean>;
};

/**
 * The production client of the `navia.mediaProcessingOwner/v1` lifetime
 * registration.  It is a thin, typed message client: the Background owns
 * the trust decision, the tab resolution and the cancellation.
 */
export function createPortalProcessingOwnerClient(
  sendMessage: PortalProcessingOwnerSend
): PortalProcessingOwnerClient {
  return {
    async register(input): Promise<boolean> {
      const response = await sendMessage({
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "register",
        taskId: input.taskId,
        sourceIdentity: input.sourceIdentity,
        tabId: input.tabId
      });
      return Boolean(response && typeof response === "object" && (response as { ok?: boolean }).ok === true);
    },
    async complete(taskId: string): Promise<boolean> {
      const response = await sendMessage({
        type: MEDIA_PROCESSING_OWNER_MESSAGE_TYPE,
        command: "complete",
        taskId
      });
      return Boolean(response && typeof response === "object" && (response as { ok?: boolean }).ok === true);
    }
  };
}
