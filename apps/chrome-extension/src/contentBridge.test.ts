import { beforeEach, describe, expect, it, vi } from "vitest";
import { MANAGED_COMPANION_EXTENSION_ID } from "./companionLaunch";
// @ts-expect-error The standalone E2E fixture is JavaScript; importing its projector does not run it.
import { projectPlayerTrace } from "../e2e/v3-b6ae-local-player.mjs";
import {
  cleanupLegacyInjectedPanel,
  createPageContextMessageHandler,
  ensureInPageSidebar,
  initializeContentBridge,
  IN_PAGE_LAUNCHER_ID,
  IN_PAGE_SIDEBAR_HOST_ID,
  isMediaSeekToken,
  JUMPBACK_MESSAGE_TYPE,
  LEGACY_INJECTED_HOST_ID,
  MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE,
  MEDIA_READ_PLAYBACK_MESSAGE_TYPE,
  MEDIA_SEEK_MESSAGE_TYPE,
  PAGE_CONTEXT_MESSAGE_TYPE,
  performJumpback
} from "./contentBridge";

describe("source-bound display playback messages", () => {
  const source = "portal:bilibili:BV1ZpYd66ELP:41828944992:p1";
  const initialHref = "https://www.bilibili.com/video/BV1ZpYd66ELP";
  const command = { type: MEDIA_SEEK_MESSAGE_TYPE, seconds: 0.7, expectedSourceIdentity: source };
  const observe = (seekToken: unknown) => ({ type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE, expectedSourceIdentity: source, observeSeek: true, seekToken });
  const refused = { ok: false, failureCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE" };

  function player() {
    const nativeDocument = document.implementation.createHTMLDocument("Owned portal fixture");
    let href = initialHref;
    const doc = new Proxy(nativeDocument, {
      get(target, property) {
        if (property === "location") return { href };
        const value = Reflect.get(target, property, target);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const state = doc.createElement("script");
    const writeState = (bvid = "BV1ZpYd66ELP", cid = "41828944992") => {
      state.textContent = `window.__INITIAL_STATE__=${JSON.stringify({ videoData: {
        bvid, cid, title: "Owned fixture", owner: { name: "Owned author" }, duration: 2,
        pages: [{ page: 1, cid, part: "Part one", duration: 2 }, { page: 2, cid: "123", part: "Part two", duration: 2 }],
      } })};`;
    };
    writeState();
    doc.head.append(state);
    const video = doc.createElement("video");
    let position = 0;
    const writePosition = vi.fn((value: number) => { position = value; });
    Object.defineProperties(video, {
      duration: { configurable: true, value: 2 },
      currentTime: { configurable: true, get: () => position, set: writePosition },
      paused: { configurable: true, value: true },
    });
    doc.body.append(video);
    const handler = createPageContextMessageHandler(doc, initialHref);
    const send = (message: object) => new Promise<unknown>((resolve) => {
      expect(handler(message, {} as chrome.runtime.MessageSender, resolve)).toBe(true);
    });
    return { doc, state, video, handler, send, writeState, writePosition, navigate: (value: string) => { href = value; } };
  }

  async function sendCommand(fixture: ReturnType<typeof player>) {
    const response = await fixture.send(command) as { ok: boolean; value?: { seekToken?: unknown } };
    expect(response.ok).toBe(true);
    const token = response.value?.seekToken;
    if (!isMediaSeekToken(token)) throw new Error("Missing fixture command token");
    return { response, token };
  }

  it.each([MEDIA_SEEK_MESSAGE_TYPE, MEDIA_READ_PLAYBACK_MESSAGE_TYPE])("checks a matching source synchronously for %s", (type) => {
    const fixture = player();
    const response = vi.fn();
    expect(fixture.handler({ type, seconds: 0.7, expectedSourceIdentity: source }, {} as chrome.runtime.MessageSender, response)).toBe(true);
    // There is no promise/microtask gap between current collection and effect.
    expect(response).toHaveBeenCalledWith(expect.objectContaining({ ok: true, adapterId: "bilibili" }));
    expect(fixture.writePosition).toHaveBeenCalledTimes(type === MEDIA_SEEK_MESSAGE_TYPE ? 1 : 0);
  });

  const changes: Array<[string, (fixture: ReturnType<typeof player>) => void]> = [
    ["playback unit", (fixture) => fixture.writeState("BV1ZpYd66ELP", "999")],
    ["media state", (fixture) => fixture.writeState("BV11t8w6oEtP")],
    ["part", (fixture) => fixture.navigate(`${initialHref}?p=2`)],
    ["page URL with old media state", (fixture) => fixture.navigate("https://www.bilibili.com/video/BV11t8w6oEtP")],
    ["unavailable part URL", (fixture) => fixture.navigate(`${initialHref}?p=3`)],
  ];
  describe.each([MEDIA_SEEK_MESSAGE_TYPE, MEDIA_READ_PLAYBACK_MESSAGE_TYPE])("receiver %s", (type) => {
    it.each(changes)("refuses a changed %s after an earlier successful collection", async (_name, change) => {
      const fixture = player();
      expect(await fixture.send({ type: MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE })).toMatchObject({ ok: true });
      change(fixture);
      const response = vi.fn();
      fixture.handler({ type, seconds: 0.7, expectedSourceIdentity: source }, {} as chrome.runtime.MessageSender, response);
      expect(response).toHaveBeenCalledWith(expect.objectContaining({ ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE" }));
      expect(response.mock.calls[0][0]).not.toHaveProperty("value");
      expect(fixture.writePosition).not.toHaveBeenCalled();
      expect(fixture.video.currentTime).toBe(0);
    });

    it.each([undefined, null, "", 42, "portal:other:BV1ZpYd66ELP:41828944992:p1"])("refuses an explicitly invalid expected source %s", async (expectedSourceIdentity) => {
      const fixture = player();
      expect(await fixture.send({ type, seconds: 0.7, expectedSourceIdentity })).toMatchObject({
        ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
      });
      expect(fixture.writePosition).not.toHaveBeenCalled();
    });
  });

  it("does not return new-part playback after an accepted seek to the old part", async () => {
    const fixture = player();
    const { token } = await sendCommand(fixture);
    fixture.navigate(`${initialHref}?p=2`);
    expect(await fixture.send(observe(token))).toMatchObject({
      ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE",
    });
    fixture.navigate(initialHref);
    expect(await fixture.send(observe(token))).toMatchObject(refused);
    expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
  });

  it.each(["https://www.bilibili.com/", "http://127.0.0.1/player"])("does not use the startup URL on the live unsupported route %s", async (route) => {
    const fixture = player();
    const { token } = await sendCommand(fixture);
    fixture.navigate(route);
    // Leave the old script and player intact so only the live URL distinguishes this source.
    const identityRefusal = { ok: false, failureCode: "V3_MEDIA_PAGE_IDENTITY_INCOMPLETE" };
    expect(await fixture.send(command)).toMatchObject(identityRefusal);
    expect(await fixture.send(observe(token))).toMatchObject(identityRefusal);
    expect(await fixture.send({ type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE })).toMatchObject({ ok: true });
    fixture.navigate(initialHref);
    expect(await fixture.send(observe(token))).toMatchObject(refused);
    expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
  });

  it.each([
    { label: "the video before the first read (queued records)", ancestor: false, priorRead: false, deliver: false },
    { label: "the video between reads (delivered records)", ancestor: false, priorRead: true, deliver: true },
    { label: "an ancestor between reads (queued records)", ancestor: true, priorRead: true, deliver: false },
  ])("refuses detach-and-restore of $label", async ({ ancestor, priorRead, deliver }) => {
    const fixture = player();
    const root = fixture.doc.createElement("div");
    root.id = "bilibili-player";
    fixture.doc.body.append(root);
    root.append(fixture.video);
    const { token } = await sendCommand(fixture);
    if (priorRead) expect(await fixture.send(observe(token))).toMatchObject({ ok: true });
    const detached = ancestor ? root : fixture.video;
    const parent = detached.parentNode!;
    const replacement = fixture.doc.createElement(detached.tagName);
    detached.replaceWith(replacement);
    replacement.replaceWith(detached);
    if (deliver) await Promise.resolve();
    expect(fixture.video.isConnected).toBe(true);
    expect(fixture.video.currentTime).toBe(0.7);
    expect(await fixture.send(observe(token))).toMatchObject(refused);
    expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
  });

  it("ignores unrelated DOM changes without weakening the bound read", async () => {
    const fixture = player();
    const { token } = await sendCommand(fixture);
    const unrelated = fixture.doc.createElement("div");
    fixture.doc.body.append(unrelated);
    unrelated.remove();
    expect(await fixture.send(observe(token))).toMatchObject({ ok: true });
  });

  it("disconnects the expiry and supersession observer even when there is no readback", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    try {
      const fixture = player();
      const { token: first } = await sendCommand(fixture);
      const { token: second } = await sendCommand(fixture);
      expect(disconnect).toHaveBeenCalledTimes(1);
      expect(await fixture.send(observe(first))).toMatchObject(refused);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(disconnect).toHaveBeenCalledTimes(2);
      expect(await fixture.send(observe(second))).toMatchObject(refused);
    } finally {
      disconnect.mockRestore();
      vi.useRealTimers();
    }
  });

  it("rejects missing, forged and wrong-document tokens without revoking a current command", async () => {
    const fixture = player();
    const otherDocument = player();
    const { token } = await sendCommand(fixture);
    const { seekToken: _missing, ...missingToken } = observe(undefined);
    for (const invalid of [missingToken, observe(null), observe("bad"), observe("0".repeat(32))]) {
      expect(await fixture.send(invalid)).toMatchObject(refused);
    }
    expect(await otherDocument.send(observe(token))).toMatchObject(refused);
    expect(await fixture.send(observe(token))).toMatchObject({ ok: true, value: { currentTimeSeconds: 0.7 } });
    expect(otherDocument.writePosition).not.toHaveBeenCalled();
    expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
  });

  it("expires a token independently of the playback time", async () => {
    const fixture = player();
    const clock = vi.spyOn(performance, "now").mockReturnValue(0);
    try {
      const { token } = await sendCommand(fixture);
      clock.mockReturnValue(3_000);
      expect(await fixture.send(observe(token))).toMatchObject({ ok: true });
      clock.mockReturnValue(5_000);
      expect(await fixture.send(observe(token))).toMatchObject(refused);
      expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
    } finally {
      clock.mockRestore();
    }
  });

  it("preserves a token on pre-write refusal but revokes it when a later write moves playback and throws", async () => {
    const fixture = player();
    const { token } = await sendCommand(fixture);
    expect(await fixture.send({ ...command, seconds: 3 })).toMatchObject({ ok: false, failureCode: "V3_MEDIA_SEEK_INVALID" });
    expect(await fixture.send(observe(token))).toMatchObject({ ok: true });
    const original = Object.getOwnPropertyDescriptor(fixture.video, "currentTime")!;
    Object.defineProperty(fixture.video, "currentTime", {
      ...original,
      set: (seconds: number) => {
        fixture.writePosition(seconds);
        throw new Error("V3_MEDIA_PLAYBACK_UNAVAILABLE: Fixture refused after write.");
      },
    });
    expect(await fixture.send({ ...command, seconds: 1.2 })).toMatchObject(refused);
    expect(fixture.video.currentTime).toBe(1.2);
    expect(await fixture.send(observe(token))).toMatchObject(refused);
    expect(fixture.writePosition.mock.calls).toEqual([[0.7], [1.2]]);
  });

  it("projects live bridge replies and requests into a token-free fixture trace", async () => {
    const fixture = player();
    const collect = { type: MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE };
    const context = await fixture.send(collect) as { value: { part: object } };
    const { response, token } = await sendCommand(fixture);
    const request = observe(token);
    const observed = await fixture.send(request);
    const trace = [
      projectPlayerTrace(collect, { ...context, value: { ...context.value, part: { ...context.value.part, seekToken: token } } }),
      projectPlayerTrace(command, response),
      projectPlayerTrace(request),
      projectPlayerTrace(request, observed),
      projectPlayerTrace(request, { ...refused, error: `not for diagnostics: ${token}` }),
    ];
    expect(trace[0].response.value.part.index).toBe(1);
    expect(trace[1].message.seconds).toBe(0.7);
    expect(trace[3].response.value.currentTimeSeconds).toBe(0.7);
    expect(trace[4].response).toEqual(refused);
    const serialized = JSON.stringify(trace);
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain("seekToken");
    expect(serialized).not.toContain("observeSeek");
  });

  it("leaves legacy messages without an expected source unchanged", async () => {
    const fixture = player();
    fixture.state.remove();
    expect(await fixture.send({ type: MEDIA_SEEK_MESSAGE_TYPE, seconds: 0.7 })).toMatchObject({ ok: true });
    expect(await fixture.send({ type: MEDIA_READ_PLAYBACK_MESSAGE_TYPE })).toMatchObject({ ok: true });
    expect(fixture.writePosition).toHaveBeenCalledExactlyOnceWith(0.7);
  });
});

describe("content page context bridge", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    document.documentElement.removeAttribute("style");
    document.documentElement.removeAttribute("data-navia-content-bridge-ready");
    document.documentElement.removeAttribute("data-navia-content-bridge-mode");
    document.body.removeAttribute("style");
    window.localStorage.removeItem("navia.inpageSidebarState");
  });

  it("removes a legacy injected panel host during initialization", () => {
    const legacyHost = document.createElement("div");
    legacyHost.id = LEGACY_INJECTED_HOST_ID;
    document.documentElement.append(legacyHost);

    const listeners: Array<Parameters<typeof chrome.runtime.onMessage.addListener>[0]> = [];
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        },
        onMessage: {
          addListener(listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0]) {
            listeners.push(listener);
          }
        }
      }
    } as typeof chrome;

    try {
      initializeContentBridge(document, "https://example.com");
    } finally {
      globalThis.chrome = originalChrome;
    }

    expect(document.getElementById(LEGACY_INJECTED_HOST_ID)).toBeNull();
    expect(document.getElementById(IN_PAGE_SIDEBAR_HOST_ID)).not.toBeNull();
    expect(listeners).toHaveLength(1);
  });

  it("managed launcher neither loads an embedded session nor accepts page-generated clicks", () => {
    const sendMessage = vi.fn();
    const original = globalThis.chrome;
    globalThis.chrome = { runtime: { id: MANAGED_COMPANION_EXTENSION_ID, sendMessage } } as unknown as typeof chrome;
    try {
      const host = ensureInPageSidebar(document);
      expect(host?.hidden).toBe(true);
      expect(host?.querySelector("iframe")).toBeNull();
      const launcher = document.getElementById(IN_PAGE_LAUNCHER_ID);
      expect(launcher).not.toBeNull();
      launcher?.click();
      expect(sendMessage).not.toHaveBeenCalled();
    } finally {
      globalThis.chrome = original;
    }
  });

  it("injects the current V1 in-page right sidebar iframe", () => {
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        }
      }
    } as typeof chrome;

    try {
      const host = ensureInPageSidebar(document);
      const launcher = document.getElementById(IN_PAGE_LAUNCHER_ID);
      expect(host?.id).toBe(IN_PAGE_SIDEBAR_HOST_ID);
      expect(host?.querySelector("iframe")?.getAttribute("src")).toBe("chrome-extension://navia/sidepanel.html?naviaInPage=1");
      expect(host?.dataset.naviaMode).toBe("collapsed");
      expect(document.body.style.marginRight).toBe("");
      expect(launcher).not.toBeNull();
      expect(launcher?.dataset.naviaMode).toBe("collapsed");
      expect(launcher?.dataset.naviaSide).toBe("right");
      expect(Number.parseFloat(launcher?.style.right || "0")).toBeLessThan(0);
      expect(launcher?.style.getPropertyValue("--navia-launcher-transform")).toBe("scale(1)");
      expect(launcher?.style.getPropertyValue("--navia-launcher-peek-transform")).toBe("translateX(-36px)");
      expect(document.querySelector("[data-testid='navia-inpage-sidebar-edge-toggle']")).toBeNull();
      expect(ensureInPageSidebar(document)).toBe(host);
    } finally {
      globalThis.chrome = originalChrome;
    }
  });

  it("registers a bridge without in-page UI for ordinary-page action injection", () => {
    const listeners: Array<Parameters<typeof chrome.runtime.onMessage.addListener>[0]> = [];
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        onMessage: {
          addListener(listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0]) {
            listeners.push(listener);
          }
        }
      }
    } as typeof chrome;

    try {
      initializeContentBridge(document, "https://example.com/article", { mode: "bridge_only" });
      expect(listeners).toHaveLength(1);
      expect(document.documentElement.getAttribute("data-navia-content-bridge-mode")).toBe("bridge_only");
      expect(document.getElementById(IN_PAGE_SIDEBAR_HOST_ID)).toBeNull();
      expect(document.getElementById(IN_PAGE_LAUNCHER_ID)).toBeNull();
    } finally {
      globalThis.chrome = originalChrome;
    }
  });

  it("collects a generic media context through the product message handler", async () => {
    document.head.innerHTML = `
      <script>window.__INITIAL_STATE__={"videoData":{"bvid":"BV1ZpYd66ELP","cid":41828944992,"title":"真实标题","duration":792,"owner":{"name":"真实作者"},"pages":[{"page":1,"cid":41828944992,"part":"P1","duration":792}]}};</script>
      <script>window.__playinfo__={"data":{"subtitle":{"subtitles":[]}}};</script>
    `;
    document.body.innerHTML = "<video></video>";
    const video = document.querySelector("video") as HTMLVideoElement;
    Object.defineProperties(video, {
      duration: { configurable: true, value: 792 },
      currentTime: { configurable: true, writable: true, value: 8 },
      paused: { configurable: true, value: true }
    });
    const handler = createPageContextMessageHandler(document, "https://www.bilibili.com/video/BV1ZpYd66ELP");
    const response = await new Promise<unknown>((resolve) => {
      expect(handler(
        { type: MEDIA_COLLECT_CONTEXT_MESSAGE_TYPE },
        {} as chrome.runtime.MessageSender,
        resolve as (response?: unknown) => void
      )).toBe(true);
    });
    expect(response).toMatchObject({
      ok: true,
      adapterId: "bilibili",
      value: {
        platform: "bilibili",
        mediaId: "BV1ZpYd66ELP",
        playbackUnitId: "41828944992",
        transcriptAvailability: "unavailable"
      }
    });
    expect(JSON.stringify(response)).not.toMatch(/"bvid"|"cid"/);
  });

  it("retries in-page sidebar injection when the content script runs before body exists", async () => {
    const earlyDocument = document.implementation.createHTMLDocument("early");
    earlyDocument.documentElement.removeChild(earlyDocument.body);
    const listeners: Array<Parameters<typeof chrome.runtime.onMessage.addListener>[0]> = [];
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        },
        onMessage: {
          addListener(listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0]) {
            listeners.push(listener);
          }
        }
      }
    } as typeof chrome;

    try {
      initializeContentBridge(earlyDocument, "https://example.com");
      expect(earlyDocument.getElementById(IN_PAGE_SIDEBAR_HOST_ID)).toBeNull();

      const body = earlyDocument.createElement("body");
      earlyDocument.documentElement.append(body);
      earlyDocument.dispatchEvent(new Event("DOMContentLoaded"));
      await new Promise((resolve) => window.setTimeout(resolve, 0));

      expect(earlyDocument.getElementById(IN_PAGE_SIDEBAR_HOST_ID)).not.toBeNull();
      expect(earlyDocument.getElementById(IN_PAGE_LAUNCHER_ID)).not.toBeNull();
      expect(listeners).toHaveLength(1);
    } finally {
      globalThis.chrome = originalChrome;
    }
  });

  it("does not bind duplicate runtime message listeners when injected more than once", () => {
    const listeners: Array<Parameters<typeof chrome.runtime.onMessage.addListener>[0]> = [];
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        },
        onMessage: {
          addListener(listener: Parameters<typeof chrome.runtime.onMessage.addListener>[0]) {
            listeners.push(listener);
          }
        }
      }
    } as typeof chrome;

    try {
      initializeContentBridge(document, "https://example.com");
      initializeContentBridge(document, "https://example.com");

      expect(listeners).toHaveLength(1);
      expect(document.querySelectorAll("[data-testid='navia-inpage-sidebar']")).toHaveLength(1);
      expect(document.querySelectorAll("[data-testid='navia-floating-launcher']")).toHaveLength(1);
    } finally {
      globalThis.chrome = originalChrome;
    }
  });

  it("overlays the page without taking ownership of its margins, even with a saved push layout", () => {
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        }
      }
    } as typeof chrome;

    try {
      document.body.style.marginRight = "18px";
      window.localStorage.setItem("navia.inpageSidebarState", JSON.stringify({ layoutMode: "push", width: 440 }));
      const host = ensureInPageSidebar(document);
      const launcher = document.getElementById(IN_PAGE_LAUNCHER_ID);
      expect(host?.dataset.naviaMode).toBe("collapsed");
      expect(launcher?.dataset.naviaMode).toBe("collapsed");
      expect(document.body.style.marginRight).toBe("18px");

      launcher?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(host?.dataset.naviaMode).toBe("expanded");
      expect(launcher?.dataset.naviaMode).toBe("expanded");
      expect(host?.dataset.naviaLayout).toBe("overlay");
      expect(document.body.style.marginRight).toBe("18px");
      document.body.style.marginRight = "24px";
      window.dispatchEvent(new Event("resize"));
      expect(document.body.style.marginRight).toBe("24px");

      launcher?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(host?.dataset.naviaMode).toBe("collapsed");
      expect(launcher?.dataset.naviaMode).toBe("collapsed");
      expect(document.body.style.marginRight).toBe("24px");
    } finally {
      globalThis.chrome = originalChrome;
    }
  });

  it("persists launcher side and top position when the launcher is dragged", () => {
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        }
      }
    } as typeof chrome;

    try {
      const host = ensureInPageSidebar(document);
      const launcher = document.getElementById(IN_PAGE_LAUNCHER_ID);
      expect(host).not.toBeNull();
      expect(launcher).not.toBeNull();

      launcher?.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, clientX: window.innerWidth - 20, clientY: 500 })
      );
      window.dispatchEvent(new PointerEvent("pointermove", { bubbles: true, pointerId: 1, clientX: 80, clientY: 430 }));
      window.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, clientX: 80, clientY: 430 }));

      const state = JSON.parse(window.localStorage.getItem("navia.inpageSidebarState") || "{}");
      expect(state.launcherSide).toBe("left");
      expect(state.launcherTopRatio).toBeGreaterThan(0.12);
      expect(state.launcherTopRatio).toBeLessThan(0.9);
      expect(launcher?.dataset.naviaSide).toBe("left");
    } finally {
      window.localStorage.removeItem("navia.inpageSidebarState");
      globalThis.chrome = originalChrome;
    }
  });

  it("keeps wide resized sidebars overlaid without pushing the page", () => {
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        }
      }
    } as typeof chrome;

    try {
      window.localStorage.setItem(
        "navia.inpageSidebarState",
        JSON.stringify({ mode: "expanded", width: 760, launcherTopRatio: 0.5, launcherSide: "right" })
      );
      const host = ensureInPageSidebar(document);
      expect(host?.dataset.naviaLayout).toBe("overlay");
      expect(host?.dataset.naviaMode).toBe("collapsed");
      expect(document.body.style.marginRight).toBe("");
    } finally {
      window.localStorage.removeItem("navia.inpageSidebarState");
      globalThis.chrome = originalChrome;
    }
  });

  it("keeps the launcher visible when page storage is denied", () => {
    const originalChrome = globalThis.chrome;
    globalThis.chrome = {
      runtime: {
        getURL(path: string) {
          return `chrome-extension://navia/${path}`;
        }
      }
    } as typeof chrome;
    const storageSpy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Access is denied for this document.", "SecurityError");
    });

    try {
      const host = ensureInPageSidebar(document);
      expect(host).not.toBeNull();
      expect(document.getElementById(IN_PAGE_LAUNCHER_ID)).not.toBeNull();
      expect(host?.dataset.naviaMode).toBe("collapsed");
    } finally {
      storageSpy.mockRestore();
      globalThis.chrome = originalChrome;
    }
  });

  it("cleans up a legacy injected panel host directly", () => {
    const legacyHost = document.createElement("div");
    legacyHost.id = LEGACY_INJECTED_HOST_ID;
    document.documentElement.append(legacyHost);

    cleanupLegacyInjectedPanel(document);

    expect(document.getElementById(LEGACY_INJECTED_HOST_ID)).toBeNull();
  });

  it("returns extracted page context for navia.extractPageContext messages", () => {
    document.body.innerHTML = `
      <article>
        <h1>Readable article</h1>
        <h2>Section one</h2>
        <p>This page has enough visible text for the sidepanel bridge.</p>
      </article>
    `;
    document.title = "Bridge Fixture";

    let response: unknown;
    const handled = createPageContextMessageHandler(document, "https://example.com/posts/1")(
      { type: PAGE_CONTEXT_MESSAGE_TYPE },
      {} as chrome.runtime.MessageSender,
      (value) => {
        response = value;
      }
    );

    expect(handled).toBe(true);
    expect(response).toMatchObject({
      ok: true,
      context: {
        url: "https://example.com/posts/1",
        title: "Bridge Fixture",
        domain: "example.com"
      }
    });
    const context = (response as { ok: true; context: Record<string, unknown> }).context;
    expect(context.headings).toContainEqual({ level: 1, text: "Readable article" });
    expect(context.headings).toContainEqual({ level: 2, text: "Section one" });
    expect(String(context.visible_text)).toContain("sidepanel bridge");
    expect(String(context.cleaned_text)).toContain("sidepanel bridge");
  });

  it("ignores unrelated runtime messages", () => {
    let responseCalled = false;
    const handled = createPageContextMessageHandler(document, "https://example.com")(
      { type: "other.message" },
      {} as chrome.runtime.MessageSender,
      () => {
        responseCalled = true;
      }
    );

    expect(handled).toBe(false);
    expect(responseCalled).toBe(false);
  });

  it("returns a recoverable error response when page extraction fails", () => {
    let response: unknown;
    const handled = createPageContextMessageHandler(document, "not a valid url")(
      { type: PAGE_CONTEXT_MESSAGE_TYPE },
      {} as chrome.runtime.MessageSender,
      (value) => {
        response = value;
      }
    );

    expect(handled).toBe(true);
    expect(response).toMatchObject({
      ok: false
    });
    expect(String((response as { error: string }).error).length).toBeGreaterThan(0);
  });

  it("highlights source by selector for navia.jumpToSource messages", () => {
    document.body.innerHTML = `<article><p id="source-one">Navia extracts source mapped facts.</p></article>`;

    let response: unknown;
    const handled = createPageContextMessageHandler(document, "https://example.com")(
      { type: JUMPBACK_MESSAGE_TYPE, request: { selector: "#source-one", textQuote: "source mapped facts", fallbackText: "source mapped facts" } },
      {} as chrome.runtime.MessageSender,
      (value) => {
        response = value;
      }
    );

    expect(handled).toBe(true);
    expect(response).toMatchObject({ ok: true, result: { status: "highlighted", matchedStrategy: "selector" } });
    expect(document.querySelector("#source-one")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
    expect(document.querySelector("[data-testid='navia-jumpback-marker']")?.textContent).toContain("Navia 已定位来源");
  });

  it("matches selector source text when the evidence quote includes a URL suffix", () => {
    document.body.innerHTML = `
      <main>
        <a id="video-title" href="https://www.bilibili.com/video/BV1Fixture">【现场直拍】《亲爱的，那不是爱情》唯美雨中现场！百变精灵</a>
      </main>
    `;

    const result = performJumpback(document, {
      selector: "#video-title",
      textQuote:
        "【现场直拍】《亲爱的，那不是爱情》唯美雨中现场！百变精灵 (https://www.bilibili.com/video/BV1Fixture)",
      fallbackText: "【现场直拍】《亲爱的，那不是爱情》唯美雨中现场！百变精灵"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      matchedStrategy: "selector"
    });
    expect(document.querySelector("#video-title")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
  });

  it("clears the previous source marker before applying a new jumpback highlight", () => {
    document.body.innerHTML = `
      <article>
        <p id="source-one">First traceable source.</p>
        <p id="source-two">Second traceable source.</p>
      </article>
    `;

    const first = performJumpback(document, { selector: "#source-one", fallbackText: "First traceable source." });
    const second = performJumpback(document, { selector: "#source-two", fallbackText: "Second traceable source." });

    expect(first.status).toBe("highlighted");
    expect(second.status).toBe("highlighted");
    expect(document.querySelector("#source-one")?.getAttribute("data-navia-jumpback-highlight")).toBeNull();
    expect(document.querySelector("#source-two")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
    expect(document.querySelectorAll("[data-testid='navia-jumpback-marker']")).toHaveLength(1);
  });

  it("falls back to textQuote when selector is unavailable", () => {
    document.body.innerHTML = `<article><p>这是一段可以通过文本证据定位的中文内容。</p></article>`;

    const result = performJumpback(document, {
      selector: "#missing-source",
      textQuote: "文本证据定位",
      fallbackText: "这是一段可以通过文本证据定位的中文内容。"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      attemptedStrategies: ["selector", "textQuote"],
      matchedStrategy: "textQuote"
    });
    expect(document.querySelector("[data-navia-jumpback-highlight='true']")).not.toBeNull();
  });

  it("highlights the nearest content card by href when dynamic selectors are unstable", () => {
    document.body.innerHTML = `
      <main>
        <section class="note-card">
          <a href="https://www.xiaohongshu.com/explore/feed001?xsec_token=secret&xsec_source=pc_feed">AI 编程工作流：从需求拆解到代码审查</a>
          <span>开发者小周 1.2万点赞</span>
        </section>
      </main>
    `;

    const result = performJumpback(document, {
      selector: ".old-card-selector",
      href: "https://www.xiaohongshu.com/explore/feed001?xsec_token=redacted",
      textQuote: "AI 编程工作流：从需求拆解到代码审查",
      fallbackText: "AI 编程工作流：从需求拆解到代码审查"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      attemptedStrategies: ["selector", "href"],
      matchedStrategy: "href"
    });
    expect(document.querySelector(".note-card")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
  });

  it("rejects oversized selector containers and highlights the precise source text", () => {
    document.body.innerHTML = `
      <main id="page-shell">
        <nav>首页 动态 热门 投稿</nav>
        <section class="recommend-list">相关推荐 自动连播 订阅合集</section>
        <article>
          <h1>真正有价值的视频主题</h1>
          <p id="precise-source">视频简介：真正有价值的主题说明，包含背景、过程和结论。</p>
        </article>
      </main>
    `;

    const result = performJumpback(document, {
      selector: "#page-shell",
      textQuote: "视频简介：真正有价值的主题说明，包含背景、过程和结论。",
      fallbackText: "视频简介：真正有价值的主题说明，包含背景、过程和结论。"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      matchedStrategy: "selector"
    });
    expect(document.querySelector("#page-shell")?.getAttribute("data-navia-jumpback-highlight")).toBeNull();
    expect(document.querySelector("#precise-source")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
  });

  it("does not treat comment or recommendation text as a valid jumpback match", () => {
    document.body.innerHTML = `
      <main>
        <article><p>正文说明产品能力和结论。</p></article>
        <section class="comment-list">
          <p>正文说明产品能力和结论。</p>
        </section>
      </main>
    `;

    const result = performJumpback(document, {
      selector: ".comment-list p",
      textQuote: "正文说明产品能力和结论。",
      fallbackText: "正文说明产品能力和结论。"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      matchedStrategy: "textQuote"
    });
    expect(document.querySelector(".comment-list p")?.getAttribute("data-navia-jumpback-highlight")).toBeNull();
    expect(document.querySelector("article p")?.getAttribute("data-navia-jumpback-highlight")).toBe("true");
  });

  it("allows Bilibili homepage video cards inside recommendation containers to be highlighted", () => {
    document.body.innerHTML = `
      <main>
        <section class="recommended-container">
          <div class="feed-card">
            <a class="bili-video-card__info--tit" href="https://www.bilibili.com/video/BV1Fixture">真正有价值的视频标题</a>
          </div>
        </section>
      </main>
    `;

    const result = performJumpback(document, {
      href: "https://www.bilibili.com/video/BV1Fixture",
      textQuote: "真正有价值的视频标题",
      fallbackText: "真正有价值的视频标题"
    });

    expect(result).toMatchObject({
      status: "highlighted",
      matchedStrategy: "href"
    });
    expect(document.querySelector("[data-navia-jumpback-highlight='true']")?.textContent).toContain("真正有价值的视频标题");
  });

  it("matches textQuote against enclosing element text when the quote spans nested text nodes", () => {
    document.body.innerHTML = `<article><section><p>Navia <strong>keeps source evidence</strong> traceable across rendering layers.</p></section></article>`;

    const result = performJumpback(document, {
      textQuote: "Navia keeps source evidence traceable across rendering layers.",
      fallbackText: "Navia keeps source evidence traceable across rendering layers."
    });

    expect(result).toMatchObject({
      status: "highlighted",
      matchedStrategy: "textQuote"
    });
    expect(document.querySelector("[data-navia-jumpback-highlight='true']")).not.toBeNull();
  });

  it("returns fallback_shown instead of fake success when no DOM match exists", () => {
    document.body.innerHTML = `<article><p>Visible page content.</p></article>`;

    const result = performJumpback(document, {
      selector: "#missing-source",
      textQuote: "unavailable quote",
      fallbackText: "Fallback evidence from SourceRef."
    });

    expect(result).toMatchObject({
      status: "fallback_shown",
      fallbackText: "Fallback evidence from SourceRef.",
      failureReason: "source_not_found_in_dom"
    });
    expect(document.querySelector("[data-navia-jumpback-highlight='true']")).toBeNull();
  });

  it("returns blocked when the request has no traceable strategy or fallback evidence", () => {
    document.body.innerHTML = `<article><p>Visible page content.</p></article>`;

    const result = performJumpback(document, {});

    expect(result).toMatchObject({
      status: "blocked",
      attemptedStrategies: [],
      failureReason: "no_traceable_source_evidence"
    });
    expect(document.querySelector("[data-navia-jumpback-highlight='true']")).toBeNull();
  });
});
