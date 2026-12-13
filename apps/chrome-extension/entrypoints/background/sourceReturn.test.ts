import { describe, expect, it } from "vitest";
import { isApprovedSourceReturnSender, performSourceReturn, type SourceReturnDeps } from "./sourceReturn";
import type { SourceTabFact } from "../../src/pageSourceReturn";

const EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const BASE_URL = `chrome-extension://${EXTENSION_ID}/`;
const SIDEBAR_URL = `${BASE_URL}sidepanel.html`;
const SOURCE = "https://example.com/article";
const OTHER = "https://other.example/";

const APPROVED_SENDER = { id: EXTENSION_ID, url: `${SIDEBAR_URL}?naviaE2ETabId=7` };
const IN_PAGE_SENDER = { id: EXTENSION_ID, url: `${SIDEBAR_URL}?naviaInPage=1` };

type HarnessOptions = {
  tabs?: SourceTabFact[];
  binding?: { found: boolean; boundUrl: string | null };
  bindingFails?: boolean;
  listTabsFails?: boolean;
  activateFails?: boolean;
  readTab?: (tabId: number) => SourceTabFact | null;
  createTab?: (url: string) => { id?: number } | null;
  newTabSettleMs?: number;
};

function harness(options: HarnessOptions = {}) {
  const calls = {
    readSession: [] as string[],
    listTabs: 0,
    activateTab: [] as number[],
    readTab: [] as number[],
    createTab: [] as string[],
    focusWindow: [] as number[]
  };
  const tabs = options.tabs ?? [];
  const state = new Map<number, SourceTabFact>(tabs.map((tab) => [tab.id, { ...tab }]));
  const deps: SourceReturnDeps = {
    extensionId: EXTENSION_ID,
    extensionBaseUrl: BASE_URL,
    readSessionBinding: async (sessionId) => {
      calls.readSession.push(sessionId);
      if (options.bindingFails) throw new Error("runtime offline");
      return options.binding ?? { found: true, boundUrl: SOURCE };
    },
    listTabs: async () => {
      calls.listTabs += 1;
      if (options.listTabsFails) throw new Error("tabs unavailable");
      return tabs;
    },
    activateTab: async (tabId) => {
      calls.activateTab.push(tabId);
      if (options.activateFails) throw new Error("tab is gone");
      const tab = state.get(tabId);
      if (tab) state.set(tabId, { ...tab, active: true });
    },
    readTab: async (tabId) => {
      calls.readTab.push(tabId);
      return options.readTab ? options.readTab(tabId) : (state.get(tabId) ?? null);
    },
    createTab: async (url) => {
      calls.createTab.push(url);
      const created = options.createTab ? options.createTab(url) : { id: 99 };
      if (typeof created?.id === "number") state.set(created.id, { id: created.id, url, active: true, windowId: 3 });
      return created;
    },
    focusWindow: async (windowId) => {
      calls.focusWindow.push(windowId);
    },
    delay: async () => {},
    newTabSettleMs: options.newTabSettleMs ?? 50
  };
  return { deps, calls };
}

const sourceTab: SourceTabFact = { id: 7, url: SOURCE, active: false, windowId: 3 };
const unrelatedTab: SourceTabFact = { id: 8, url: OTHER, active: true, windowId: 3 };

function request(overrides: { sessionId?: unknown; url?: unknown } = {}) {
  return { sessionId: overrides.sessionId ?? "sess_1", url: overrides.url ?? SOURCE };
}

describe("isApprovedSourceReturnSender", () => {
  it("accepts the native side panel, the in-page sidebar frame and the production hash path", () => {
    const deps = { extensionId: EXTENSION_ID, extensionBaseUrl: BASE_URL };
    expect(isApprovedSourceReturnSender(APPROVED_SENDER, deps)).toBe(true);
    expect(isApprovedSourceReturnSender(IN_PAGE_SENDER, deps)).toBe(true);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: SIDEBAR_URL }, deps)).toBe(true);
    // The PRODUCTION native path writes sidepanel.html#chat.
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: `${SIDEBAR_URL}#chat` }, deps)).toBe(true);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: `${SIDEBAR_URL}?naviaInPage=1` }, deps)).toBe(true);
  });

  it("refuses a workspace page, a web page, a foreign extension and a missing sender", () => {
    const deps = { extensionId: EXTENSION_ID, extensionBaseUrl: BASE_URL };
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: `${BASE_URL}workspace.html` }, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: "https://example.com/" }, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: "other-extension", url: SIDEBAR_URL }, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: `${BASE_URL}sidepanel.html.evil` }, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: `${SIDEBAR_URL}/extra` }, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID, url: "https://example.com/sidepanel.html" }, deps)).toBe(false);

    expect(isApprovedSourceReturnSender(null, deps)).toBe(false);
    expect(isApprovedSourceReturnSender({ id: EXTENSION_ID }, deps)).toBe(false);
  });
});

describe("performSourceReturn", () => {
  it("activates the tab that shows the bound source and reports the observed identity", async () => {
    const { deps, calls } = harness({ tabs: [unrelatedTab, sourceTab] });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("returned_to_existing_source_tab");
    expect(outcome.tabId).toBe(7);
    expect(outcome.url).toBe(SOURCE);
    expect(calls.readSession).toEqual(["sess_1"]);
    expect(calls.activateTab).toEqual([7]);
    expect(calls.createTab).toEqual([]);
    expect(calls.focusWindow).toEqual([3]);
  });

  it("never activates or navigates an unrelated current tab", async () => {
    const { deps, calls } = harness({ tabs: [unrelatedTab, sourceTab] });
    await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(calls.activateTab).not.toContain(8);
    expect(calls.createTab).not.toContain(OTHER);
  });

  it("refuses an unapproved sender before any tab is touched", async () => {
    for (const sender of [
      { id: EXTENSION_ID, url: `${BASE_URL}workspace.html` },
      { id: EXTENSION_ID, url: "https://example.com/" },
      { id: "other-extension", url: SIDEBAR_URL },
      null
    ]) {
      const { deps, calls } = harness({ tabs: [sourceTab] });
      const outcome = await performSourceReturn(deps, sender, request());
      expect(outcome.status).toBe("refused_untrusted_sender");
      expect(calls.readSession).toEqual([]);
      expect(calls.listTabs).toBe(0);
      expect(calls.activateTab).toEqual([]);
      expect(calls.createTab).toEqual([]);
    }
  });

  it("refuses a missing session before any tab is touched", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab] });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request({ sessionId: "  " }));
    expect(outcome.status).toBe("refused_missing_session");
    expect(calls.readSession).toEqual([]);
    expect(calls.listTabs).toBe(0);
    expect(calls.activateTab).toEqual([]);
  });

  it("refuses an unknown session before any tab is touched", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], binding: { found: false, boundUrl: null } });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("refused_unknown_session");
    expect(calls.listTabs).toBe(0);
    expect(calls.activateTab).toEqual([]);
    expect(calls.createTab).toEqual([]);
  });

  it("refuses a session owner that cannot be read before any tab is touched", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], bindingFails: true });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("refused_unknown_session");
    expect(calls.listTabs).toBe(0);
    expect(calls.activateTab).toEqual([]);
  });

  it("refuses a session without a bound page before any tab is touched", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], binding: { found: true, boundUrl: null } });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("refused_source_not_bound");
    expect(calls.listTabs).toBe(0);
    expect(calls.activateTab).toEqual([]);
  });

  it("refuses a source that the session owner does not confirm before any tab is touched", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], binding: { found: true, boundUrl: OTHER } });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("refused_source_mismatch");
    expect(calls.listTabs).toBe(0);
    expect(calls.activateTab).toEqual([]);
    expect(calls.createTab).toEqual([]);
  });

  it("refuses an illegal source url before any tab is touched", async () => {
    for (const url of ["chrome://extensions", "file:///tmp/a.html", "javascript:alert(1)", "", "not a url"]) {
      const { deps, calls } = harness({ tabs: [sourceTab] });
      const outcome = await performSourceReturn(deps, APPROVED_SENDER, request({ url }));
      expect(outcome.status).toBe("refused_source_url_invalid");
      expect(calls.readSession).toEqual([]);
      expect(calls.listTabs).toBe(0);
      expect(calls.activateTab).toEqual([]);
      expect(calls.createTab).toEqual([]);
    }
  });

  it("fails a tab that navigated after the query and never navigates it back", async () => {
    const { deps, calls } = harness({
      tabs: [sourceTab],
      readTab: (tabId) => (tabId === 7 ? { id: 7, url: OTHER, active: true, windowId: 3 } : null)
    });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("failed_source_tab_identity");
    // The OBSERVED url is reported, never the planned one.
    expect(outcome.url).toBe(OTHER);
    expect(outcome.url).not.toBe(SOURCE);
    expect(calls.activateTab).toEqual([7]);
    expect(calls.createTab).toEqual([]);
    expect(calls.readTab).toEqual([7]);
  });

  it("opens a new tab at exactly the bound source when no tab shows it", async () => {
    const { deps, calls } = harness({
      tabs: [unrelatedTab],
      readTab: (tabId) => (tabId === 99 ? { id: 99, url: SOURCE, active: true, windowId: 3 } : null)
    });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("reopened_bound_source_tab");
    expect(outcome.tabId).toBe(99);
    expect(outcome.url).toBe(SOURCE);
    expect(calls.createTab).toEqual([SOURCE]);
    expect(calls.activateTab).toEqual([]);
  });

  it("fails a new tab whose actual url differs and never navigates it back", async () => {
    const { deps, calls } = harness({
      tabs: [unrelatedTab],
      readTab: (tabId) => (tabId === 99 ? { id: 99, url: OTHER, active: true, windowId: 3 } : null)
    });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("failed_source_tab_identity");
    expect(outcome.url).toBe(OTHER);
    expect(calls.createTab).toEqual([SOURCE]);
    // One creation attempt only. No navigation and no retry.
    expect(calls.createTab.length).toBe(1);
    expect(calls.activateTab).toEqual([]);
  });

  it("reports a failing tab operation as a failure", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], activateFails: true });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("failed_source_tab_unavailable");
    expect(calls.createTab).toEqual([]);
  });

  it("reports a failing tab listing as a failure without creating a tab", async () => {
    const { deps, calls } = harness({ tabs: [sourceTab], listTabsFails: true });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("failed_source_tab_unavailable");
    expect(calls.activateTab).toEqual([]);
    expect(calls.createTab).toEqual([]);
  });

  it("treats a fragment-only difference as the same source", async () => {
    const { deps } = harness({
      tabs: [{ id: 7, url: `${SOURCE}#section`, active: true, windowId: 3 }],
      binding: { found: true, boundUrl: `${SOURCE}#section` }
    });
    const outcome = await performSourceReturn(deps, APPROVED_SENDER, request());
    expect(outcome.status).toBe("returned_to_existing_source_tab");
  });
});
