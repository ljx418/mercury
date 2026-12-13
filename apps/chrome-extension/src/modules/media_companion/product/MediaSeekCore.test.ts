import { afterEach, describe, expect, it } from "vitest";

import { MediaJumpbackController } from "./MediaJumpbackController";
import {
  MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE,
  MEDIA_READ_PLAYBACK_MESSAGE_TYPE,
  MEDIA_SEEK_MESSAGE_TYPE,
} from "../../../contentBridge";

const sourceIdentity = "portal:bilibili:BV1TEST:1:1";
const seekToken = "b".repeat(32);

type BridgeMessage = { type: string; seconds?: number; expectedSourceIdentity?: string; observeSeek?: boolean; seekToken?: string };

/**
 * The DOUBLED portal boundary of the seek.
 *
 * The browser tabs and the content bridge are the only replaced parts: the
 * controller under test is the production one and it decides itself which
 * portal tab may receive a command.
 */
function installPortal(options: { currentTimeSeconds?: number; noPortalTab?: boolean } = {}) {
  const sent: BridgeMessage[] = [];
  (globalThis as unknown as { chrome: unknown }).chrome = {
    tabs: {
      query: async () => (options.noPortalTab ? [] : [{ id: 7, url: "https://www.bilibili.com/video/BV1TEST" }]),
      sendMessage: async (_tabId: number, message: BridgeMessage) => {
        sent.push(message);
        if (message.type === MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE) {
          return { ok: true, value: { mediaId: "BV1TEST", playbackUnitId: "1", part: { index: 1 }, durationSeconds: 600 } };
        }
        if (message.type === MEDIA_READ_PLAYBACK_MESSAGE_TYPE) {
          return { ok: true, value: { currentTimeSeconds: options.currentTimeSeconds ?? 12, observedAt: "2026-11-21T00:00:00Z" } };
        }
        return { ok: true, value: { seekToken } };
      },
    },
  };
  return sent;
}

describe("the ordinary playback read and seek", () => {
  afterEach(() => {
    delete (globalThis as unknown as { chrome?: unknown }).chrome;
  });

  it("sends the expected source identity at the content bridge boundary", async () => {
    const sent = installPortal({ currentTimeSeconds: 12 });
    const receipt = await new MediaJumpbackController().seek(sourceIdentity, 12_000, "chapter");
    expect(receipt.outcome).toBe("located");
    expect(receipt.observedMs).toBe(12_000);
    expect(receipt.deltaMs).toBe(0);
    const seek = sent.find((message) => message.type === MEDIA_SEEK_MESSAGE_TYPE);
    const read = sent.find((message) => message.type === MEDIA_READ_PLAYBACK_MESSAGE_TYPE);
    expect(seek?.expectedSourceIdentity).toBe(sourceIdentity);
    expect(read).toMatchObject({ expectedSourceIdentity: sourceIdentity, observeSeek: true, seekToken });
  });

  it("keeps a passive playback read independent of any seek", async () => {
    const sent = installPortal();
    expect(await new MediaJumpbackController().read(sourceIdentity)).toMatchObject({ currentTimeSeconds: 12 });
    expect(sent[1]).toEqual({ type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: sourceIdentity });
    expect(sent).toHaveLength(2);
  });

  it("reports an honest fallback when the read back is far from the request", async () => {
    installPortal({ currentTimeSeconds: 40 });
    const receipt = await new MediaJumpbackController().seek(sourceIdentity, 12_000, "chapter");
    expect(receipt.outcome).toBe("fallback");
    expect(receipt.failureCode).toBe("V3_MEDIA_SEEK_DELTA_EXCEEDED");
    expect(receipt.observedMs).toBe(40_000);
  });

  it("blocks the seek when no portal tab carries the source", async () => {
    installPortal({ noPortalTab: true });
    const receipt = await new MediaJumpbackController().seek(sourceIdentity, 12_000, "chapter");
    expect(receipt.outcome).toBe("blocked");
    expect(receipt.pageIdentityMatched).toBe(false);
    expect(receipt.failureCode).toBe("V3_MEDIA_PAGE_IDENTITY_INCOMPLETE");
  });

  it("refuses a target outside the duration of the bound page", async () => {
    installPortal();
    const receipt = await new MediaJumpbackController().seek(sourceIdentity, 900_000, "chapter");
    expect(receipt.outcome).toBe("blocked");
    expect(receipt.failureCode).toBe("V3_MEDIA_SEEK_INVALID");
  });
});
