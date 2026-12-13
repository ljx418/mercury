// The Background owner of the ordinary Chat "return to source" action.
//
// The owner is deliberately strict about the ORDER of its decisions:
//
//   1. The sender must be the approved Navia side panel document.
//   2. The request must name the session it claims.
//   3. The requested source must be an ordinary http/https page.
//   4. The Runtime session owner must AGREE with the request.
//   5. Only then may a browser tab be touched.
//
// Every refusal happens before the first tab side effect. A tab that is
// touched is verified afterwards against its OBSERVED identity, so a tab
// that navigated away is reported as a failure and never navigated back.

import {
  normalizeBoundSourceUrl,
  planSourceReturn,
  type SourceReturnOutcome,
  type SourceReturnStatus,
  type SourceTabFact
} from "../../src/pageSourceReturn";

export type SourceReturnSender = { id?: string; url?: string };

export type SourceReturnRequest = { sessionId?: unknown; url?: unknown };

export type SourceReturnSessionBinding = {
  /** False when the Runtime session owner does not know the session. */
  found: boolean;
  /** The page the Runtime bound to the session, or null when it has none. */
  boundUrl: string | null;
};

export type SourceReturnDeps = {
  extensionId: string;
  extensionBaseUrl: string;
  readSessionBinding: (sessionId: string) => Promise<SourceReturnSessionBinding>;
  listTabs: () => Promise<SourceTabFact[]>;
  activateTab: (tabId: number) => Promise<void>;
  readTab: (tabId: number) => Promise<SourceTabFact | null>;
  createTab: (url: string) => Promise<{ id?: number } | null>;
  focusWindow: (windowId: number) => Promise<void>;
  delay: (ms: number) => Promise<void>;
  /** How long a newly created tab may take to show the bound source. */
  newTabSettleMs?: number;
};

const DEFAULT_NEW_TAB_SETTLE_MS = 10_000;

/**
 * The approved sender is the Navia side panel document itself: the native
 * side panel and the in-page sidebar frame. A workspace page, a content
 * script and any web page are NOT approved senders.
 *
 * The comparison is a STRUCTURED URL comparison of the extension origin
 * and the side panel pathname. The production native panel navigates to
 * sidepanel.html#chat, so a legitimate query or fragment must be allowed,
 * while sidepanel.html.evil, another document and a foreign extension stay
 * refused.
 */
export function isApprovedSourceReturnSender(
  sender: SourceReturnSender | null | undefined,
  deps: Pick<SourceReturnDeps, "extensionId" | "extensionBaseUrl">
): boolean {
  if (!sender || typeof sender.id !== "string" || sender.id !== deps.extensionId) return false;
  if (typeof sender.url !== "string" || !sender.url) return false;
  let senderUrl: URL;
  let sidePanelUrl: URL;
  try {
    senderUrl = new URL(sender.url);
    sidePanelUrl = new URL(`${deps.extensionBaseUrl}sidepanel.html`);
  } catch {
    return false;
  }
  // A chrome-extension URL has an opaque origin, so the extension origin is
  // compared by protocol and host instead of by URL.origin.
  if (senderUrl.protocol !== sidePanelUrl.protocol) return false;
  if (senderUrl.host !== sidePanelUrl.host) return false;
  return senderUrl.pathname === sidePanelUrl.pathname;
}

function refusal(status: SourceReturnStatus): SourceReturnOutcome {
  return { status, tabId: null, windowId: null, url: null };
}

export async function performSourceReturn(
  deps: SourceReturnDeps,
  sender: SourceReturnSender | null | undefined,
  request: SourceReturnRequest | null | undefined
): Promise<SourceReturnOutcome> {
  // 1. Only the approved side panel document may ask for a return.
  if (!isApprovedSourceReturnSender(sender, deps)) return refusal("refused_untrusted_sender");

  // 2. The request must name the session it claims to return to.
  const sessionId = typeof request?.sessionId === "string" ? request.sessionId.trim() : "";
  if (!sessionId) return refusal("refused_missing_session");

  // 3. Only an ordinary http/https page is a legal source.
  const requestedUrl = normalizeBoundSourceUrl(request?.url);
  if (!requestedUrl) return refusal("refused_source_url_invalid");

  // 4. The session owner must agree with the request. The bound source is
  //    read from the Runtime session owner, never from the request alone.
  let binding: SourceReturnSessionBinding | null = null;
  try {
    binding = await deps.readSessionBinding(sessionId);
  } catch {
    return refusal("refused_unknown_session");
  }
  if (!binding || binding.found !== true) return refusal("refused_unknown_session");
  const boundUrl = normalizeBoundSourceUrl(binding.boundUrl);
  if (!boundUrl) return refusal("refused_source_not_bound");
  if (boundUrl !== requestedUrl) return refusal("refused_source_mismatch");

  // 5. Only now may a browser tab be touched.
  let tabs: SourceTabFact[];
  try {
    tabs = await deps.listTabs();
  } catch {
    return refusal("failed_source_tab_unavailable");
  }
  const plan = planSourceReturn(boundUrl, tabs);
  if (plan.kind === "refuse") {
    return refusal(plan.reason === "source_url_invalid" ? "refused_source_url_invalid" : "refused_source_not_bound");
  }

  if (plan.kind === "focus") {
    try {
      await deps.activateTab(plan.tabId);
    } catch {
      return refusal("failed_source_tab_unavailable");
    }
    if (typeof plan.windowId === "number") {
      try {
        await deps.focusWindow(plan.windowId);
      } catch {
        // The tab stays the active tab of its window even when the window
        // itself refuses to raise.
      }
    }
    const observed = await deps.readTab(plan.tabId).catch(() => null);
    if (!observed) return refusal("failed_source_tab_identity");
    // The tab may have navigated between the query and the activation.
    if (normalizeBoundSourceUrl(observed.url) !== boundUrl || observed.active !== true) {
      return {
        status: "failed_source_tab_identity",
        tabId: observed.id,
        windowId: observed.windowId ?? null,
        url: observed.url ?? null
      };
    }
    return {
      status: "returned_to_existing_source_tab",
      tabId: observed.id,
      windowId: observed.windowId ?? null,
      url: observed.url ?? null
    };
  }

  // No tab shows the bound source. A NEW tab is opened at exactly that
  // source. An unrelated existing tab is never rewritten.
  let created: { id?: number } | null = null;
  try {
    created = await deps.createTab(boundUrl);
  } catch {
    return refusal("failed_source_tab_unavailable");
  }
  const createdTabId = typeof created?.id === "number" ? created.id : null;
  if (createdTabId === null) return refusal("failed_source_tab_unavailable");
  const settleMs = deps.newTabSettleMs ?? DEFAULT_NEW_TAB_SETTLE_MS;
  const end = Date.now() + settleMs;
  let observed: SourceTabFact | null = await deps.readTab(createdTabId).catch(() => null);
  while (observed && Date.now() < end) {
    if (normalizeBoundSourceUrl(observed.url) === boundUrl && observed.active === true) break;
    await deps.delay(100);
    observed = await deps.readTab(createdTabId).catch(() => null);
  }
  if (!observed) {
    return { status: "failed_source_tab_identity", tabId: createdTabId, windowId: null, url: null };
  }
  // The created tab must ACTUALLY show the bound source. The planned url is
  // never reported as a fact.
  if (normalizeBoundSourceUrl(observed.url) !== boundUrl || observed.active !== true) {
    return {
      status: "failed_source_tab_identity",
      tabId: observed.id,
      windowId: observed.windowId ?? null,
      url: observed.url ?? null
    };
  }
  return {
    status: "reopened_bound_source_tab",
    tabId: observed.id,
    windowId: observed.windowId ?? null,
    url: observed.url ?? null
  };
}
