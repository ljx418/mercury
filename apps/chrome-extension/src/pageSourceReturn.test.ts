import { describe, expect, it } from "vitest";
import {
  isVerifiedSourceReturn,
  normalizeBoundSourceUrl,
  parseSourceReturnOutcome,
  planSourceReturn
} from "./pageSourceReturn";

describe("normalizeBoundSourceUrl", () => {
  it("accepts only ordinary http/https pages and drops the fragment", () => {
    expect(normalizeBoundSourceUrl("https://example.com/a?b=1#section")).toBe("https://example.com/a?b=1");
    expect(normalizeBoundSourceUrl("http://example.com/a")).toBe("http://example.com/a");
  });

  it("refuses every non http/https or malformed source", () => {
    for (const value of [
      "chrome://extensions",
      "file:///tmp/a.html",
      "javascript:alert(1)",
      "data:text/html,x",
      "about:blank",
      "ftp://example.com/a",
      "not a url",
      "",
      "   ",
      null,
      undefined,
      42
    ]) {
      expect(normalizeBoundSourceUrl(value)).toBeNull();
    }
  });
});

describe("planSourceReturn", () => {
  const source = "https://example.com/article";

  it("focuses the tab that already shows the bound source", () => {
    const plan = planSourceReturn(source, [
      { id: 1, url: "https://other.example/", active: true, windowId: 5 },
      { id: 2, url: source, active: false, windowId: 5 }
    ]);
    expect(plan).toEqual({ kind: "focus", tabId: 2, windowId: 5, url: source });
  });

  it("prefers the active tab when several tabs show the bound source", () => {
    const plan = planSourceReturn(source, [
      { id: 7, url: source, active: false, windowId: 5 },
      { id: 8, url: source, active: true, windowId: 5 }
    ]);
    expect(plan).toEqual({ kind: "focus", tabId: 8, windowId: 5, url: source });
  });

  it("never reuses the current tab when it does not show the bound source", () => {
    const plan = planSourceReturn(source, [{ id: 1, url: "https://other.example/", active: true, windowId: 5 }]);
    expect(plan).toEqual({ kind: "open", url: source });
  });

  it("opens the bound source when the source tab was closed", () => {
    const plan = planSourceReturn(source, [{ id: 1, url: "https://other.example/", active: true, windowId: 5 }]);
    expect(plan.kind).toBe("open");
  });

  it("treats a fragment-only difference as the same page", () => {
    const plan = planSourceReturn(source, [{ id: 3, url: "https://example.com/article#part-2", active: true }]);
    expect(plan).toEqual({ kind: "focus", tabId: 3, windowId: null, url: source });
  });

  it("refuses an absent source and an illegal source separately", () => {
    expect(planSourceReturn(null, [])).toEqual({ kind: "refuse", reason: "source_not_bound" });
    expect(planSourceReturn("", [])).toEqual({ kind: "refuse", reason: "source_not_bound" });
    expect(planSourceReturn("chrome://extensions", [])).toEqual({ kind: "refuse", reason: "source_url_invalid" });
  });

  it("ignores tabs without an id and non http/https tabs", () => {
    const plan = planSourceReturn(source, [
      { id: undefined as unknown as number, url: source, active: true },
      { id: 4, url: "chrome://extensions", active: true }
    ]);
    expect(plan).toEqual({ kind: "open", url: source });
  });
});

describe("parseSourceReturnOutcome", () => {
  it("keeps a known status and its identity fields", () => {
    expect(parseSourceReturnOutcome({
      status: "returned_to_existing_source_tab",
      tabId: 12,
      windowId: 3,
      url: "https://example.com/article"
    })).toEqual({
      status: "returned_to_existing_source_tab",
      tabId: 12,
      windowId: 3,
      url: "https://example.com/article"
    });
  });

  it("fails closed on an unknown or malformed outcome", () => {
    const fallback = {
      status: "failed_source_tab_unavailable",
      tabId: null,
      windowId: null,
      url: null
    };
    expect(parseSourceReturnOutcome(null)).toEqual(fallback);
    expect(parseSourceReturnOutcome({ status: "located" })).toEqual(fallback);
    expect(parseSourceReturnOutcome({ status: "returned_to_existing_source_tab", tabId: "12" })).toEqual({
      ...fallback,
      status: "returned_to_existing_source_tab"
    });
  });
});

describe("isVerifiedSourceReturn", () => {
  it("accepts only the two statuses that reached the bound source", () => {
    expect(isVerifiedSourceReturn("returned_to_existing_source_tab")).toBe(true);
    expect(isVerifiedSourceReturn("reopened_bound_source_tab")).toBe(true);
    for (const status of [
      "refused_source_not_bound",
      "refused_source_url_invalid",
      "failed_source_tab_unavailable",
      "located",
      null
    ]) {
      expect(isVerifiedSourceReturn(status)).toBe(false);
    }
  });
});

describe("source return refusals", () => {
  it("names every refusal and never reports one as a return", () => {
    const refusals = [
      "refused_untrusted_sender",
      "refused_missing_session",
      "refused_unknown_session",
      "refused_source_not_bound",
      "refused_source_url_invalid",
      "refused_source_mismatch",
      "failed_source_tab_unavailable",
      "failed_source_tab_identity"
    ];
    for (const status of refusals) {
      expect(isVerifiedSourceReturn(status)).toBe(false);
      const parsed = parseSourceReturnOutcome({ status, tabId: null, windowId: null, url: null });
      expect(parsed.status).toBe(status);
    }
  });

  it("keeps the two verified returns", () => {
    expect(isVerifiedSourceReturn("returned_to_existing_source_tab")).toBe(true);
    expect(isVerifiedSourceReturn("reopened_bound_source_tab")).toBe(true);
  });
});
