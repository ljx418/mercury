import type { MediaPortalAdapter, MediaPortalEnvironment } from "../../MediaPortalAdapter";
import type { MediaPageContext, MediaPlaybackSnapshot } from "../../contracts";
import { collectBilibiliPageState, selectBilibiliPlaybackElement } from "./bilibiliPageState";
import { parseBilibiliVideoUrl } from "./bilibiliUrl";

export class BilibiliMediaPortalAdapter implements MediaPortalAdapter {
  readonly adapterId = "bilibili";
  readonly adapterRevision = 1;
  readonly platform = "bilibili";
  readonly capabilities = [
    "page_identity",
    "public_transcript_discovery",
    "playback_read",
    "playback_seek"
  ] as const;

  match(href: string): boolean {
    return parseBilibiliVideoUrl(href) !== null;
  }

  async collect(environment: MediaPortalEnvironment): Promise<MediaPageContext> {
    const state = collectBilibiliPageState(environment.document, environment.href);
    return {
      platform: this.platform,
      adapterId: this.adapterId,
      adapterRevision: this.adapterRevision,
      canonicalUrl: state.canonicalUrl,
      mediaId: state.bvid,
      playbackUnitId: state.cid,
      part: {
        id: `p${state.part.index}`,
        index: state.part.index,
        count: state.partCount,
        label: state.part.label
      },
      title: state.title,
      author: state.author,
      durationSeconds: state.durationSeconds,
      currentTimeSeconds: state.currentTimeSeconds,
      transcriptAvailability: state.transcriptAvailability,
      observedAt: (environment.now?.() ?? new Date()).toISOString()
    };
  }

  readPlayback(environment: MediaPortalEnvironment): MediaPlaybackSnapshot {
    return readSnapshot(requirePlaybackElement(environment.document), environment);
  }

  seek(environment: MediaPortalEnvironment, seconds: number): MediaPlaybackSnapshot {
    return this.seekWithPlayer(environment, seconds, () => {}).playback;
  }

  seekWithPlayer(environment: MediaPortalEnvironment, seconds: number, beforeWrite: (player: HTMLVideoElement) => void) {
    const video = requirePlaybackElement(environment.document);
    if (!Number.isFinite(seconds) || seconds < 0 || seconds > video.duration) {
      throw new Error("V3_MEDIA_SEEK_INVALID: Seek target is outside the active playback unit.");
    }
    beforeWrite(video);
    video.currentTime = seconds;
    return { player: video, playback: readSnapshot(video, environment) };
  }

  readSeekPlayback(environment: MediaPortalEnvironment, player: HTMLVideoElement): MediaPlaybackSnapshot {
    const video = requirePlaybackElement(environment.document);
    if (video !== player) {
      throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE: The active player changed after the seek.");
    }
    return readSnapshot(video, environment);
  }
}

function requirePlaybackElement(documentRef: Document): HTMLVideoElement {
  const video = selectBilibiliPlaybackElement(documentRef);
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) {
    throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE: No finite video duration is available.");
  }
  return video;
}

function readSnapshot(video: HTMLVideoElement, environment: MediaPortalEnvironment): MediaPlaybackSnapshot {
  const duration = video.duration;
  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE: No finite video duration is available.");
  }
  return {
    currentTimeSeconds: finiteNonNegative(video.currentTime),
    durationSeconds: duration,
    paused: video.paused,
    observedAt: (environment.now?.() ?? new Date()).toISOString()
  };
}

function finiteNonNegative(value: number): number {
  return Number.isFinite(value) && value >= 0 ? value : 0;
}
