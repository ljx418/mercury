import { describe, expect, it, vi } from "vitest";
import {
  COMPANION_LAUNCH_MESSAGE_TYPE,
  COMPANION_NATIVE_HOST_NAME,
  OPEN_NAVIA_PANEL,
  canOpenPortalPanel,
  createFloatingPanelTickets,
  FLOATING_PANEL_PATH,
  MANAGED_COMPANION_EXTENSION_ID,
  buildCompanionNativeRequest,
  companionStatusCopy,
  createCompanionLaunchSession,
  createCompanionNativeCoordinator,
  isTrustedCompanionSurfaceSender,
  parseCompanionLaunchMessage,
  parseCompanionNativeResponse,
  type CompanionLaunchCommand,
  type CompanionNativeReport
} from "./companionLaunch";

const INSTANCE = `runtime_${"a".repeat(32)}`;
const OTHER_INSTANCE = `runtime_${"b".repeat(32)}`;
const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const BASE_URL = `chrome-extension://${EXTENSION_ID}/`;

it("accepts only an active top-level Bilibili sender and no launch arguments", () => {
  const id = MANAGED_COMPANION_EXTENSION_ID;
  const url = "https://www.bilibili.com/video/BV1234567890";
  const tab = { active: true, id: 9, url } as chrome.tabs.Tab;
  const sender = { id, frameId: 0, url, tab };
  const message = { type: OPEN_NAVIA_PANEL };
  expect(canOpenPortalPanel(message, sender, id)).toBe(true);
  for (const current of [url + "?spm_id_from=test", url + "?p=2#part", "https://www.bilibili.com/video/BV9999999999/"]) {
    expect(canOpenPortalPanel(message, { ...sender, tab: { ...tab, url: current } }, id)).toBe(true);
    expect(canOpenPortalPanel(message, { ...sender, url: current }, id)).toBe(true);
  }
  for (const invalid of [undefined, "not a URL", "https://www.bilibili.com/video/../account", "https://www.bilibili.com.example.org/video/a", "http://www.bilibili.com/video/a"]) {
    expect(canOpenPortalPanel(message, { ...sender, tab: { ...tab, url: invalid } }, id)).toBe(false);
    expect(canOpenPortalPanel(message, { ...sender, url: invalid }, id)).toBe(false);
  }
  expect(canOpenPortalPanel(message, { ...sender, documentLifecycle: "cached" }, id)).toBe(false);
  expect(canOpenPortalPanel({ ...message, action: "ensureRunning" }, sender, id)).toBe(false);
  for (const bad of [{ id: EXTENSION_ID }, { frameId: 1 }, { tab: { ...tab, active: false } },
    { url: "https://www.bilibili.com.example.org/video/a" }, { tab: undefined }]) {
    expect(canOpenPortalPanel(message, { ...sender, ...bad }, id)).toBe(false);
  }
});

it("binds each floating click to one active tab and one exact extension frame", () => {
  const id = MANAGED_COMPANION_EXTENSION_ID;
  const url = "https://www.bilibili.com/video/BV1234567890";
  const tab = { active: true, id: 9, url } as chrome.tabs.Tab;
  const top = { id, frameId: 0, url, tab };
  const frame = { id, frameId: 7, url: `chrome-extension://${id}/${FLOATING_PANEL_PATH}`, tab };
  const tickets = createFloatingPanelTickets(id);
  const issue = () => tickets.issue({ type: OPEN_NAVIA_PANEL }, top);
  expect(tickets.issue({ type: OPEN_NAVIA_PANEL }, frame)).toBeNull();
  const ticket = issue();
  expect(tickets.claim("forged", frame)).toBe(false);
  expect(tickets.claim(ticket, { ...frame, tab: { ...tab, id: 10 } })).toBe(false);
  expect(tickets.claim(ticket, { ...frame, url: frame.url + "#changed" })).toBe(false);
  expect(tickets.claim(ticket, { ...frame, frameId: 0 })).toBe(false);
  expect(tickets.claim(ticket, frame)).toBe(true);
  expect(tickets.claim(ticket, frame)).toBe(false);
  const abandoned = issue();
  tickets.forget(9);
  expect(tickets.claim(abandoned, frame)).toBe(false);
  const expired = issue();
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31000);
  try {
    expect(tickets.claim(expired, frame)).toBe(false);
  } finally {
    clock.mockRestore();
  }
});

function coordinatorDeps(send: (action: string) => Promise<unknown>) {
  let clock = 0;
  return {
    extensionId: MANAGED_COMPANION_EXTENSION_ID,
    sendNativeMessage: async (request: { action: string }) => send(request.action),
    now: () => (clock += 1),
    delay: () => new Promise<void>((resolve) => setTimeout(resolve, 1)),
    nativeTimeoutMs: 50,
    poll: { intervalMs: 1, maxAttempts: 3, deadlineMs: 1_000_000 }
  };
}

function report(overrides: Partial<CompanionNativeReport> = {}): CompanionNativeReport {
  return {
    managed: true,
    outcome: "native_state",
    state: "ready",
    runtimeInstanceId: INSTANCE,
    detail: null,
    action: "ensureRunning",
    ensureAttempts: 1,
    statusPolls: 0,
    ...overrides
  } as CompanionNativeReport;
}

describe("native request contract", () => {
  it("sends exactly one action key and only the two allowed actions", () => {
    expect(Object.keys(buildCompanionNativeRequest("ensureRunning"))).toEqual(["action"]);
    expect(buildCompanionNativeRequest("getStatus")).toEqual({ action: "getStatus" });
    expect(COMPANION_NATIVE_HOST_NAME).toBe("com.navia.companion");
    expect(MANAGED_COMPANION_EXTENSION_ID).toBe("jmjganemebepphmnhidpgfkflgbpeapf");
  });

  it("accepts an instance id only on ready/busy and only as 32 lower hex", () => {
    expect(parseCompanionNativeResponse({ state: "ready", runtimeInstanceId: INSTANCE }))
      .toEqual({ state: "ready", runtimeInstanceId: INSTANCE });
    expect(parseCompanionNativeResponse({ state: "busy", runtimeInstanceId: INSTANCE }))
      .toEqual({ state: "busy", runtimeInstanceId: INSTANCE });
    expect(parseCompanionNativeResponse({ state: "offline", runtimeInstanceId: null }))
      .toEqual({ state: "offline", runtimeInstanceId: null });
    expect(parseCompanionNativeResponse({ state: "ready", runtimeInstanceId: null })).toBeNull();
    expect(parseCompanionNativeResponse({ state: "ready", runtimeInstanceId: `runtime_${"A".repeat(32)}` })).toBeNull();
    expect(parseCompanionNativeResponse({ state: "offline", runtimeInstanceId: INSTANCE })).toBeNull();
    expect(parseCompanionNativeResponse({ state: "launched", runtimeInstanceId: null })).toBeNull();
  });
});

describe("sender gate", () => {
  const trust = { extensionId: EXTENSION_ID, extensionBaseUrl: BASE_URL };

  it("accepts the trusted extension surfaces", () => {
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: `${BASE_URL}sidepanel.html`, hasTab: false, tabUrl: undefined },
      trust
    )).toBe(true);
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: `${BASE_URL}workspace.html#/media`, hasTab: true, tabUrl: `${BASE_URL}workspace.html` },
      trust
    )).toBe(true);
  });

  it("refuses a web page, a content script, an embedded page and another extension", () => {
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: "https://example.com/page", hasTab: true, tabUrl: "https://example.com/page" },
      trust
    )).toBe(false);
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: `${BASE_URL}sidepanel.html?naviaInPage=1`, hasTab: false, tabUrl: undefined },
      trust
    )).toBe(false);
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: `${BASE_URL}sidepanel.html`, hasTab: true, tabUrl: "https://www.bilibili.com/video/BV1" },
      trust
    )).toBe(false);
    expect(isTrustedCompanionSurfaceSender(
      { senderId: "other-extension", senderUrl: `${BASE_URL}sidepanel.html`, hasTab: false, tabUrl: undefined },
      trust
    )).toBe(false);
    expect(isTrustedCompanionSurfaceSender(
      { senderId: EXTENSION_ID, senderUrl: `${BASE_URL}options.html`, hasTab: false, tabUrl: undefined },
      trust
    )).toBe(false);
  });

  it("parses only the fixed message type and command", () => {
    expect(parseCompanionLaunchMessage({ type: COMPANION_LAUNCH_MESSAGE_TYPE })).toBe("auto");
    expect(parseCompanionLaunchMessage({ type: COMPANION_LAUNCH_MESSAGE_TYPE, command: "retry" })).toBe("retry");
    expect(parseCompanionLaunchMessage({ type: COMPANION_LAUNCH_MESSAGE_TYPE, command: "start" })).toBeNull();
    expect(parseCompanionLaunchMessage({ type: "navia.runtimeFetch" })).toBeNull();
  });
});

describe("background native coordinator", () => {
  it("never touches the native host for an unmanaged extension id", async () => {
    const send = vi.fn(async () => ({ state: "ready", runtimeInstanceId: INSTANCE }));
    const coordinator = createCompanionNativeCoordinator({
      ...coordinatorDeps(send),
      extensionId: "some-other-id"
    });
    const result = await coordinator.request("auto");
    expect(result.managed).toBe(false);
    expect(result.outcome).toBe("manual");
    expect(send).not.toHaveBeenCalled();
  });

  it("ensures once and afterwards only asks for status", async () => {
    const sent: string[] = [];
    const coordinator = createCompanionNativeCoordinator(coordinatorDeps(async (action) => {
      sent.push(action);
      return { state: "ready", runtimeInstanceId: INSTANCE };
    }));
    await coordinator.request("auto");
    await coordinator.request("auto");
    await coordinator.request("recheck");
    expect(sent).toEqual(["ensureRunning", "getStatus", "getStatus"]);
  });

  it("reopens after tray exit without letting a status check start it", async () => {
    const sent: string[] = [];
    const coordinator = createCompanionNativeCoordinator(coordinatorDeps(async action => {
      sent.push(action);
      return action === "getStatus" ? { state: "offline", runtimeInstanceId: null }
        : { state: "ready", runtimeInstanceId: INSTANCE };
    }));
    await coordinator.request("auto");
    expect((await coordinator.request("recheck")).state).toBe("offline");
    expect((await coordinator.request("auto")).state).toBe("ready");
    expect(sent).toEqual(["ensureRunning", "getStatus", "getStatus", "ensureRunning"]);
  });

  it("allows an explicit retry after repairing pairing in the same worker", async () => {
    let calls = 0;
    const coordinator = createCompanionNativeCoordinator(coordinatorDeps(async action => {
      expect(action).toBe("ensureRunning");
      return ++calls < 3 ? {state: "pairing_required", runtimeInstanceId: null}
        : {state: "ready", runtimeInstanceId: INSTANCE};
    }));
    await coordinator.request("auto");
    await coordinator.request("retry");
    expect((await coordinator.request("retry")).state).toBe("ready");
    expect(calls).toBe(3);
  });

  it("de-duplicates concurrent requests into one native run", async () => {
    const sent: string[] = [];
    const coordinator = createCompanionNativeCoordinator(coordinatorDeps(async (action) => {
      sent.push(action);
      return { state: "ready", runtimeInstanceId: INSTANCE };
    }));
    const [first, second] = await Promise.all([coordinator.request("auto"), coordinator.request("auto")]);
    expect(sent).toEqual(["ensureRunning"]);
    expect(first).toEqual(second);
  });

  it("waits with bounded getStatus while starting", async () => {
    const sent: string[] = [];
    let answer: unknown = { state: "starting", runtimeInstanceId: null };
    const coordinator = createCompanionNativeCoordinator(coordinatorDeps(async (action) => {
      sent.push(action);
      if (action === "ensureRunning") return answer;
      answer = { state: "ready", runtimeInstanceId: INSTANCE };
      return answer;
    }));
    const result = await coordinator.request("auto");
    expect(sent).toEqual(["ensureRunning", "getStatus"]);
    expect(result.outcome).toBe("native_state");
    expect(result.runtimeInstanceId).toBe(INSTANCE);
  });

  it("stops the bounded wait instead of polling forever", async () => {
    const coordinator = createCompanionNativeCoordinator({
      ...coordinatorDeps(async () => ({ state: "starting", runtimeInstanceId: null })),
      poll: { intervalMs: 1, maxAttempts: 2, deadlineMs: 1_000_000 }
    });
    const result = await coordinator.request("auto");
    expect(result.outcome).toBe("timeout");
    expect(result.state).toBe("starting");
  });

  it("reports an installable host and an upgradeable host without guessing", async () => {
    const unavailable = createCompanionNativeCoordinator(coordinatorDeps(async () => {
      throw new Error("Specified native messaging host not found.");
    }));
    expect((await unavailable.request("auto")).outcome).toBe("host_unavailable");

    const invalid = createCompanionNativeCoordinator(coordinatorDeps(async () => ({ state: "ready" })));
    expect((await invalid.request("auto")).outcome).toBe("upgrade_required");
  });
});

describe("trusted surface session", () => {
  it("is online only when native, status and session identity agree", async () => {
    const session = createCompanionLaunchSession({
      requestNative: async () => ({ ok: true, report: report() }),
      verifyInstance: async () => ({ ok: true, runtimeInstanceId: INSTANCE, source: "existing_session" })
    });
    const outcome = await session.start("auto");
    expect(outcome.status).toBe("online");
    expect(outcome.verified).toBe(true);
    expect(outcome.online).toBe(true);
  });

  it("never verifies when the native answer does not prove a live instance", async () => {
    const verifyInstance = vi.fn(async () => ({ ok: true as const, runtimeInstanceId: INSTANCE, source: "existing_session" }));
    const session = createCompanionLaunchSession({
      requestNative: async () => ({ ok: true, report: report({ state: "port_conflict", runtimeInstanceId: null, action: "getStatus" }) }),
      verifyInstance
    });
    const outcome = await session.start("auto");
    expect(outcome.status).toBe("port_conflict");
    expect(outcome.online).toBe(false);
    expect(verifyInstance).not.toHaveBeenCalled();
  });

  it("refuses to go online on an instance mismatch", async () => {
    const session = createCompanionLaunchSession({
      requestNative: async () => ({ ok: true, report: report() }),
      verifyInstance: async () => ({ ok: false as const, reason: "status_instance_mismatch" })
    });
    const outcome = await session.start("auto");
    expect(outcome.status).toBe("status_mismatch");
    expect(outcome.online).toBe(false);
  });

  it("keeps a verified busy instance busy", async () => {
    const session = createCompanionLaunchSession({
      requestNative: async () => ({ ok: true, report: report({ state: "busy" }) }),
      verifyInstance: async () => ({ ok: true, runtimeInstanceId: INSTANCE, source: "bootstrapped_session" })
    });
    const outcome = await session.start("auto");
    expect(outcome.status).toBe("busy");
    expect(outcome.online).toBe(true);
  });

  it("refuses an untrusted sender answer and asks automatically only once", async () => {
    const commands: CompanionLaunchCommand[] = [];
    const refused = createCompanionLaunchSession({
      requestNative: async (command) => { commands.push(command); return { ok: false, report: null }; },
      verifyInstance: async () => ({ ok: true, runtimeInstanceId: OTHER_INSTANCE, source: "existing_session" })
    });
    expect((await refused.start("auto")).status).toBe("refused");
    await refused.start("auto");
    expect(commands).toEqual(["auto", "recheck"]);
  });

  it("keeps the manual behaviour for an unmanaged extension id", async () => {
    const verifyInstance = vi.fn(async () => ({ ok: true as const, runtimeInstanceId: INSTANCE, source: "existing_session" }));
    const session = createCompanionLaunchSession({
      requestNative: async () => ({ ok: true, report: report({ managed: false, outcome: "manual", state: null, runtimeInstanceId: null, action: null }) }),
      verifyInstance
    });
    const outcome = await session.start("auto");
    expect(outcome.status).toBe("manual");
    expect(verifyInstance).not.toHaveBeenCalled();
  });
});

describe("status copy", () => {
  it("gives install, upgrade, recheck and retry guidance", () => {
    expect(companionStatusCopy("host_unavailable")).toMatchObject({ showInstall: true, showRecheck: true, showRetry: true });
    expect(companionStatusCopy("upgrade_required")).toMatchObject({ showUpgrade: true, showRetry: true });
    expect(companionStatusCopy("online")).toMatchObject({ showRecheck: false, showRetry: false });
    expect(companionStatusCopy("manual")).toMatchObject({ showInstall: false, showUpgrade: false, showRecheck: false, showRetry: false });
    expect(companionStatusCopy("timeout").title).toContain("启动");
  });
});
