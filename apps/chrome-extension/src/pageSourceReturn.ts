// The shared contract of the ordinary Chat "return to source" action.
//
// Two product facts stay separate here and are never merged:
//
//   - WHOLE-PAGE return. The browser comes back to the page the CURRENT
//     SESSION was bound to. It only activates the tab that already shows
//     that page, or opens a new tab at that page. It never injects
//     anything into the third-party page and never scrolls it.
//   - EVIDENCE-PARAGRAPH location. The Mindmap source-card jumpback. It
//     highlights one element inside the page and keeps its own frozen
//     semantics and messages.
//
// The bound source always comes from the session record: the page the
// Runtime bound to THIS session. It is never extracted from a model answer,
// and a link inside a model answer is never a navigation target.

export const SOURCE_RETURN_MESSAGE_TYPE = "navia.returnToSource";

export const SOURCE_RETURN_STATUSES = [
  "returned_to_existing_source_tab",
  "reopened_bound_source_tab",
  "refused_untrusted_sender",
  "refused_missing_session",
  "refused_unknown_session",
  "refused_source_not_bound",
  "refused_source_url_invalid",
  "refused_source_mismatch",
  "failed_source_tab_unavailable",
  "failed_source_tab_identity"
] as const;

export type SourceReturnStatus = (typeof SOURCE_RETURN_STATUSES)[number];

export type SourceReturnOutcome = {
  status: SourceReturnStatus;
  tabId: number | null;
  windowId: number | null;
  // The OBSERVED url of the tab, never the planned one.
  url: string | null;
};

export type SourceTabFact = {
  id: number;
  url?: string;
  windowId?: number;
  active?: boolean;
};

export type SourceReturnPlan =
  | { kind: "focus"; tabId: number; windowId: number | null; url: string }
  | { kind: "open"; url: string }
  | { kind: "refuse"; reason: "source_not_bound" | "source_url_invalid" };

/**
 * Only an ordinary http/https page is a legal source. The fragment is
 * dropped because it addresses a position INSIDE the page, and the
 * whole-page return must address the page itself.
 */
export function normalizeBoundSourceUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  parsed.hash = "";
  return parsed.href;
}

/**
 * Decide the whole-page return for ONE bound source.
 *
 * The decision never looks at "the current tab". A tab is a return target
 * only when it already shows the bound source, so a changed page, a
 * restored older session and a closed source tab can never make the action
 * land somewhere else.
 */
export function planSourceReturn(boundUrl: unknown, tabs: readonly SourceTabFact[]): SourceReturnPlan {
  const url = normalizeBoundSourceUrl(boundUrl);
  if (!url) {
    const present = typeof boundUrl === "string" && boundUrl.trim().length > 0;
    return { kind: "refuse", reason: present ? "source_url_invalid" : "source_not_bound" };
  }
  const matches = tabs.filter((tab) => typeof tab.id === "number" && normalizeBoundSourceUrl(tab.url) === url);
  const chosen = matches.find((tab) => tab.active === true) ?? matches[0];
  if (chosen) return { kind: "focus", tabId: chosen.id, windowId: chosen.windowId ?? null, url };
  return { kind: "open", url };
}

export function parseSourceReturnOutcome(value: unknown): SourceReturnOutcome {
  const fallback: SourceReturnOutcome = {
    status: "failed_source_tab_unavailable",
    tabId: null,
    windowId: null,
    url: null
  };
  if (!value || typeof value !== "object" || Array.isArray(value)) return fallback;
  const record = value as Record<string, unknown>;
  const status = record.status;
  if (typeof status !== "string" || !(SOURCE_RETURN_STATUSES as readonly string[]).includes(status)) return fallback;
  return {
    status: status as SourceReturnStatus,
    tabId: typeof record.tabId === "number" && Number.isInteger(record.tabId) ? record.tabId : null,
    windowId: typeof record.windowId === "number" && Number.isInteger(record.windowId) ? record.windowId : null,
    url: typeof record.url === "string" && record.url.length > 0 ? record.url : null
  };
}

/**
 * A verified return reached the bound legal source. Every other status is
 * a refusal or a failure and must never be reported as a return.
 */
export function isVerifiedSourceReturn(status: unknown): boolean {
  return status === "returned_to_existing_source_tab" || status === "reopened_bound_source_tab";
}
