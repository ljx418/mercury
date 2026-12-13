import {
  isMediaSeekToken,
  MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE,
  MEDIA_READ_PLAYBACK_MESSAGE_TYPE,
  MEDIA_SEEK_MESSAGE_TYPE,
} from "../../../contentBridge";
import type { MediaBridgeResponse, MediaPageContext, MediaPlaybackSnapshot } from "../contracts";
import { getMediaDisplayWorkspace, type MediaDisplayWorkspace } from "../../../runtimeClient";
import {
  displaySeekTargetSha256,
  displaySeekTargetPreimage,
  rationalToSeconds,
  targetInsideChapterAsSent,
  type MediaDisplayRational,
  type MediaDisplaySeekIdentity,
} from "./mediaDisplayTarget";

export type MediaJumpbackOrigin =
  | "outline" | "timeline" | "mindmap" | "ask_citation" | "evidence_drawer"
  | "chapter" | "moment" | "frame" | "mindmap_node";

export type MediaSeekReceipt = {
  origin: MediaJumpbackOrigin;
  requestedMs: number;
  observedMs: number;
  deltaMs: number;
  outcome: "located" | "fallback" | "blocked";
  pageIdentityMatched: boolean;
  observedAt: string;
  failureCode: string | null;
  failurePhase?: "tab_binding" | "target_validation" | "command" | "observation";
};

export type MediaDisplaySeekReceipt = {
  origin: MediaJumpbackOrigin;
  targetSha256: string | null;
  targetBound: boolean;
  commandAccepted: boolean;
  observedTimeAvailable: boolean;
  observedMs: number | null;
  failureCode: string | null;
  observedAt: string;
};

export type MediaDisplayWorkspaceReader = (taskId: string) => Promise<MediaDisplayWorkspace | null>;

const SEEK_OBSERVATION_TIMEOUT_MS = 3_000;
const SEEK_OBSERVATION_INTERVAL_MS = 100;
const SEEK_LOCATED_TOLERANCE_MS = 2_000;
const SEEK_OBSERVATION_DEADLINE = Symbol("seek observation deadline");

export class MediaJumpbackController {
  constructor(private readonly readWorkspace?: MediaDisplayWorkspaceReader) {}

  async read(sourceIdentity: string): Promise<MediaPlaybackSnapshot | null> {
    const binding = parseSourceIdentity(sourceIdentity);
    const match = await this.boundPortalTab(binding);
    if (!match) return null;
    try {
      // The EXPECTED SOURCE IDENTITY travels with the read: the playback
      // position of another source is never read as the position of this
      // one.
      return await this.message<MediaPlaybackSnapshot>(match.tab.id!, {
        type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: sourceIdentity,
      });
    } catch {
      return null;
    }
  }

  async seek(sourceIdentity: string, requestedMs: number, origin: MediaJumpbackOrigin): Promise<MediaSeekReceipt> {
    const binding = parseSourceIdentity(sourceIdentity);
    const match = await this.boundPortalTab(binding);
    if (!match) return blocked(origin, requestedMs, "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE", "tab_binding");
    const { tab, context } = match;
    if (!Number.isInteger(requestedMs) || requestedMs < 0 || requestedMs > Math.round(context.durationSeconds * 1000)) {
      return blocked(origin, requestedMs, "V3_MEDIA_SEEK_INVALID", "target_validation");
    }
    let failurePhase: "command" | "observation" = "command";
    try {
      // The EXPECTED SOURCE IDENTITY is sent at the final content bridge
      // boundary: the player may only receive a command for the source that
      // the bound portal tab really shows.
      const token = await this.sendSeek(tab.id!, sourceIdentity, requestedMs / 1000);
      failurePhase = "observation";
      // A seek command is issued exactly once. Player time can settle after
      // the command acknowledgement, so observe it for a bounded interval
      // instead of treating the first stale playback sample as final.
      const deadline = Date.now() + SEEK_OBSERVATION_TIMEOUT_MS;
      let playback: MediaPlaybackSnapshot | null = null;
      let observedMs = 0;
      let deltaMs = Number.POSITIVE_INFINITY;
      do {
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          if (playback) break;
          throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE");
        }
        // A receiver refusal always propagates, even if it arrives at the deadline.
        const observed = await withObservationDeadline(this.observeSeek(tab.id!, sourceIdentity, token), remainingMs);
        if (observed === SEEK_OBSERVATION_DEADLINE || Date.now() >= deadline) {
          if (playback) break;
          throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE");
        }
        playback = observed;
        observedMs = Math.round(playback.currentTimeSeconds * 1000);
        deltaMs = Math.abs(observedMs - requestedMs);
        if (deltaMs <= SEEK_LOCATED_TOLERANCE_MS) break;
        const waitMs = deadline - Date.now();
        if (waitMs <= 0) break;
        await new Promise((resolve) => setTimeout(resolve, Math.min(SEEK_OBSERVATION_INTERVAL_MS, waitMs)));
      } while (Date.now() <= deadline);
      return {
        origin, requestedMs, observedMs, deltaMs,
        outcome: deltaMs <= SEEK_LOCATED_TOLERANCE_MS ? "located" : "fallback",
        pageIdentityMatched: true, observedAt: playback.observedAt,
        failureCode: deltaMs <= SEEK_LOCATED_TOLERANCE_MS ? null : "V3_MEDIA_SEEK_DELTA_EXCEEDED",
      };
    } catch (error) {
      return blocked(origin, requestedMs, failureCode(error), failurePhase);
    }
  }

  /**
   * Seek to an exact display target.
   *
   * The rational target is converted to a double only here, at the final
   * player boundary, and BOTH the exact rational and the double that is
   * actually sent must still belong to its chapter window.  The receipt
   * reports the three facts separately: the target was bound, the command
   * was accepted and an observed time was available.  A command that was
   * accepted is never reported as a frame that was presented.
   */
  async seekToDisplayTarget(
    sourceIdentity: string,
    target: MediaDisplayRational,
    chapter: { startMs: number; endMs: number },
    origin: MediaJumpbackOrigin,
    identity?: MediaDisplaySeekIdentity
  ): Promise<MediaDisplaySeekReceipt> {
    if (!identity || identity.binding.sourceIdentity !== sourceIdentity
      || !Number.isSafeInteger(identity.binding.authorityEpoch) || identity.binding.authorityEpoch < 0) {
      return displayBlocked(origin, "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
    }
    const preimage = displaySeekTargetPreimage({ ...identity, seekTarget: target });
    const identityUnchanged = () => preimage === displaySeekTargetPreimage({ ...identity, seekTarget: target });
    const taskId = identity.binding.taskId;
    const currentWorkspaceMatches = async () => {
      try {
        const workspace = await (this.readWorkspace ?? getMediaDisplayWorkspace)(taskId);
        if (!identityUnchanged() || workspace?.schemaVersion !== "navia-media-workspace/v2"
          || workspace.semanticState !== "current" || !workspace.binding
          || workspace.display?.state !== "committed"
          || !workspace.display.generationId || !workspace.display.manifestSha256) return false;
        return preimage === displaySeekTargetPreimage({
          ...identity,
          binding: workspace.binding,
          displayGenerationId: workspace.display.generationId,
          manifestSha256: workspace.display.manifestSha256,
          seekTarget: target,
        });
      } catch {
        return false;
      }
    };
    const binding = parseSourceIdentity(sourceIdentity);
    const match = await this.boundPortalTab(binding);
    if (!match || !identityUnchanged()) return displayBlocked(origin, "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
    const { tab } = match;
    let converted: { seconds: number; roundedMs: number };
    try {
      converted = rationalToSeconds(target);
    } catch {
      return displayBlocked(origin, "V3_MEDIA_DISPLAY_TARGET_INVALID");
    }
    // The SENT double decides the effect: a rational that is inside the
    // window but rounds out of it is refused.
    if (!targetInsideChapterAsSent(target, chapter)) {
      return displayBlocked(origin, "V3_MEDIA_DISPLAY_TARGET_OUT_OF_WINDOW");
    }
    let targetSha256: string | null = null;
    try {
      targetSha256 = await displaySeekTargetSha256({ ...identity, seekTarget: target });
    } catch {
      return displayBlocked(origin, "V3_MEDIA_DISPLAY_TARGET_INVALID");
    }
    // The UI identity is a detached snapshot. Re-read the authenticated head
    // after portal/hash awaits; comparing the snapshot to itself is not a fence.
    if (!await currentWorkspaceMatches()) return displayBlocked(origin, "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
    let token: string;
    try {
      token = await this.sendSeek(tab.id!, sourceIdentity, converted.seconds);
    } catch (error) {
      // No valid acknowledgement was received; the command must not be retried.
      const receipt = displayBlocked(origin, failureCode(error));
      receipt.targetSha256 = targetSha256;
      return receipt;
    }
    let playback: MediaPlaybackSnapshot | null = null;
    let observationError: unknown;
    try {
      await new Promise((resolve) => setTimeout(resolve, 150));
      playback = await this.observeSeek(tab.id!, sourceIdentity, token);
    } catch (error) {
      observationError = error;
    }
    if (!await currentWorkspaceMatches()) {
      return {
        ...displayBlocked(origin, "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE"),
        targetSha256,
        commandAccepted: true,
      };
    }
    if (!playback) {
      // The command WAS accepted, but a current binding does not manufacture
      // an observation when the playback read failed.
      const receipt = displayBlocked(origin, failureCode(observationError));
      receipt.targetSha256 = targetSha256;
      receipt.targetBound = failureCode(observationError) !== "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE";
      receipt.commandAccepted = true;
      return receipt;
    }
    return {
      origin,
      targetSha256,
      targetBound: true,
      commandAccepted: true,
      observedTimeAvailable: true,
      observedMs: Math.round(playback.currentTimeSeconds * 1000),
      failureCode: null,
      observedAt: playback.observedAt
    };
  }

  private async sendSeek(tabId: number, sourceIdentity: string, seconds: number): Promise<string> {
    const value = await this.message<{ seekToken?: unknown } | undefined>(tabId, {
      type: MEDIA_SEEK_MESSAGE_TYPE, seconds, expectedSourceIdentity: sourceIdentity,
    });
    if (!isMediaSeekToken(value?.seekToken)) throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE");
    return value.seekToken;
  }

  private observeSeek(tabId: number, sourceIdentity: string, token: string): Promise<MediaPlaybackSnapshot> {
    return this.message<MediaPlaybackSnapshot>(tabId, {
      type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: sourceIdentity, observeSeek: true, seekToken: token,
    });
  }

  private async boundPortalTab(binding: { mediaId: string; playbackUnitId: string; partIndex: number }): Promise<{ tab: chrome.tabs.Tab; context: MediaPageContext } | null> {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    for (const tab of tabs) {
      if (!tab.id || !tab.url?.startsWith("https://www.bilibili.com/video/")) continue;
      try {
        const context = await this.message<MediaPageContext>(tab.id, { type: MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE });
        if (context.mediaId === binding.mediaId
          && context.playbackUnitId === binding.playbackUnitId
          && context.part.index === binding.partIndex) return { tab, context };
      } catch {
        // Continue across portal tabs; only an exact task identity may receive a seek.
      }
    }
    return null;
  }

  private async message<T>(tabId: number, message: object): Promise<T> {
    const response = await chrome.tabs.sendMessage(tabId, message) as MediaBridgeResponse<T>;
    if (!response?.ok) throw new Error(response?.failureCode ?? "V3_MEDIA_PLAYBACK_UNAVAILABLE");
    return response.value;
  }
}

function parseSourceIdentity(value: string): { mediaId: string; playbackUnitId: string; partIndex: number } {
  const match = /^portal:[a-z0-9_-]+:([^:]+):([^:]+):(?:p)?(\d+)$/.exec(value);
  if (!match) throw new Error("V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
  return { mediaId: match[1], playbackUnitId: match[2], partIndex: Number(match[3]) };
}

function blocked(origin: MediaJumpbackOrigin, requestedMs: number, code: string,
  failurePhase: NonNullable<MediaSeekReceipt["failurePhase"]>): MediaSeekReceipt {
  return {
    origin, requestedMs, observedMs: 0, deltaMs: Math.max(0, requestedMs), outcome: "blocked",
    pageIdentityMatched: failurePhase !== "tab_binding", observedAt: new Date().toISOString(), failureCode: code, failurePhase,
  };
}

function displayBlocked(origin: MediaJumpbackOrigin, code: string): MediaDisplaySeekReceipt {
  return {
    origin,
    targetSha256: null,
    targetBound: false,
    commandAccepted: false,
    observedTimeAvailable: false,
    observedMs: null,
    failureCode: code,
    observedAt: new Date().toISOString()
  };
}

function failureCode(error: unknown): string {
  const candidate = error instanceof Error ? error.message.split(":", 1)[0] : "V3_MEDIA_PLAYBACK_UNAVAILABLE";
  return candidate.startsWith("V3_MEDIA_") ? candidate : "V3_MEDIA_PLAYBACK_UNAVAILABLE";
}

function withObservationDeadline<T>(promise: Promise<T>, timeoutMs: number): Promise<T | typeof SEEK_OBSERVATION_DEADLINE> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<typeof SEEK_OBSERVATION_DEADLINE>((resolve) => {
      timer = setTimeout(() => resolve(SEEK_OBSERVATION_DEADLINE), timeoutMs);
    }),
  ]).finally(() => { if (timer !== undefined) clearTimeout(timer); });
}
