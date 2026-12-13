import { describe, expect, it } from "vitest";
import {
  applySourceReturnResult,
  beginSourceReturnRequest,
  clearSourceReturnRequest,
  createSourceReturnRequestState,
  executeSourceReturnRequest,
  isSameSourceReturnBinding,
  isSameSourceReturnIdentity,
  resolveVisibleSessionBinding,
  syncSourceReturnBinding,
  type SourceReturnBinding,
  type SourceReturnRequestIdentity,
  type SourceReturnRequestState
} from "./pageSourceReturnRequestState";
import type { SourceReturnOutcome, SourceReturnStatus } from "./pageSourceReturn";

const BINDING_A: SourceReturnBinding = { sessionId: "sess_a", sourceUrl: "https://example.com/a" };
const BINDING_B: SourceReturnBinding = { sessionId: "sess_b", sourceUrl: "https://example.com/b" };
const BINDING_A_NEW_SOURCE: SourceReturnBinding = { sessionId: "sess_a", sourceUrl: "https://example.com/a2" };

const A: SourceReturnRequestIdentity = {
  requestId: "req-a",
  sessionId: BINDING_A.sessionId,
  sourceUrl: BINDING_A.sourceUrl
};
const B: SourceReturnRequestIdentity = {
  requestId: "req-b",
  sessionId: BINDING_B.sessionId,
  sourceUrl: BINDING_B.sourceUrl
};

function outcome(status: SourceReturnStatus): SourceReturnOutcome {
  return { status, tabId: null, windowId: null, url: null };
}

/**
 * The PRODUCTION shape: a session list, the session the user selected and
 * the ONE binding owner that derives the binding from the visible session.
 *
 * A session refresh only updates the session list. It never writes a
 * binding of its own.
 */
function productionHarness() {
  const state = { current: createSourceReturnRequestState() };
  const sessions = new Map<string, { id: string; pageRef?: { url?: string } | null }>();
  const visible = { currentSessionId: null as string | null };
  const readBinding = (): SourceReturnBinding => resolveVisibleSessionBinding(
    visible.currentSessionId ? sessions.get(visible.currentSessionId) ?? null : null
  );
  const readState = () => state.current;
  const writeState = (next: SourceReturnRequestState) => { state.current = next; };
  // The ONE binding owner: the visible session commit.
  const commitVisibleSession = () => {
    state.current = syncSourceReturnBinding(state.current, readBinding());
  };
  return {
    state,
    sessions,
    visible,
    readState,
    writeState,
    readBinding,
    commitVisibleSession,
    select: (sessionId: string | null, row?: { id: string; pageRef?: { url?: string } | null }) => {
      if (sessionId && row) sessions.set(sessionId, row);
      visible.currentSessionId = sessionId;
      commitVisibleSession();
    },
    // A refresh replaces the session list and then the visible session
    // commits. It never writes a binding of its own.
    refresh: (list: Array<{ id: string; pageRef?: { url?: string } | null }>) => {
      for (const row of list) sessions.set(row.id, row);
      commitVisibleSession();
    }
  };
}

describe("source return binding", () => {
  it("compares the session and the source of one binding", () => {
    expect(isSameSourceReturnBinding(BINDING_A, { ...BINDING_A })).toBe(true);
    expect(isSameSourceReturnBinding(BINDING_A, BINDING_B)).toBe(false);
    expect(isSameSourceReturnBinding(BINDING_A, BINDING_A_NEW_SOURCE)).toBe(false);
    expect(isSameSourceReturnBinding(BINDING_A, null)).toBe(false);
    expect(isSameSourceReturnBinding(null, null)).toBe(false);
  });

  it("derives the binding from the visible session alone", () => {
    expect(resolveVisibleSessionBinding({ id: "sess_a", pageRef: { url: "https://example.com/a" } })).toEqual(BINDING_A);
    expect(resolveVisibleSessionBinding({ id: "sess_a" })).toEqual({ sessionId: "sess_a", sourceUrl: "" });
    expect(resolveVisibleSessionBinding(null)).toEqual({ sessionId: "", sourceUrl: "" });
  });

  it("drops the previous status, result and busy flag when the binding changes", () => {
    const first = applySourceReturnResult(
      beginSourceReturnRequest(createSourceReturnRequestState(), A, BINDING_A),
      A,
      outcome("returned_to_existing_source_tab"),
      BINDING_A
    );
    expect(first.status).toBe("returned_to_existing_source_tab");
    const moved = syncSourceReturnBinding(first, BINDING_B);
    expect(moved.status).toBeNull();
    expect(moved.outcome).toBeNull();
    expect(moved.busy).toBe(false);
    expect(moved.identity).toBeNull();
    expect(moved.binding).toEqual(BINDING_B);
  });

  it("drops the previous success when only the source of the binding changes", () => {
    const first = applySourceReturnResult(
      beginSourceReturnRequest(createSourceReturnRequestState(), A, BINDING_A),
      A,
      outcome("returned_to_existing_source_tab"),
      BINDING_A
    );
    const moved = syncSourceReturnBinding(first, BINDING_A_NEW_SOURCE);
    expect(moved.status).toBeNull();
    expect(moved.outcome).toBeNull();
    expect(moved.binding).toEqual(BINDING_A_NEW_SOURCE);
  });

  it("keeps the state when the binding did not change", () => {
    const busy = beginSourceReturnRequest(createSourceReturnRequestState(), A, BINDING_A);
    expect(syncSourceReturnBinding(busy, BINDING_A)).toBe(busy);
  });

  it("compares the session, the source and the request of one identity", () => {
    expect(isSameSourceReturnIdentity(A, { ...A })).toBe(true);
    expect(isSameSourceReturnIdentity(A, { ...A, requestId: "req-z" })).toBe(false);
    expect(isSameSourceReturnIdentity(A, { ...A, sessionId: "sess-z" })).toBe(false);
    expect(isSameSourceReturnIdentity(A, { ...A, sourceUrl: "https://example.com/z" })).toBe(false);
    expect(isSameSourceReturnIdentity(A, null)).toBe(false);
  });
});

describe("executeSourceReturnRequest", () => {
  it("binds the result of the running request and releases the busy flag", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    const result = await executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => outcome("returned_to_existing_source_tab")
    });
    expect(result.status).toBe("returned_to_existing_source_tab");
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    expect(h.state.current.busy).toBe(false);
    expect(h.state.current.binding).toEqual(BINDING_A);
  });

  it("releases the busy flag when the request fails", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    const result = await executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => { throw new Error("transport failed"); }
    });
    expect(result.status).toBe("failed_source_tab_unavailable");
    expect(h.state.current.busy).toBe(false);
  });

  it("never shows the success of an older session that arrives after the switch", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    let finishA: ((value: SourceReturnOutcome) => void) | undefined;
    const pendingA = new Promise<SourceReturnOutcome>((resolve) => { finishA = resolve; });
    // A starts a return while the session switch is still awaiting.
    const runA = executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: () => pendingA
    });
    expect(h.state.current.busy).toBe(true);
    // B lands while A is still in flight.
    h.select("sess_b", { id: "sess_b", pageRef: { url: BINDING_B.sourceUrl } });
    await executeSourceReturnRequest({
      identity: B,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => outcome("returned_to_existing_source_tab")
    });
    expect(h.state.current.binding).toEqual(BINDING_B);
    expect(h.state.current.identity).toEqual(B);
    expect(h.state.current.busy).toBe(false);
    // A finishes late and must not change the current state.
    finishA?.(outcome("reopened_bound_source_tab"));
    await runA;
    expect(h.state.current.binding).toEqual(BINDING_B);
    expect(h.state.current.identity).toEqual(B);
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    expect(h.state.current.busy).toBe(false);
  });

  it("ignores a late result whose session or source is no longer the current binding", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    const busy = beginSourceReturnRequest(h.readState(), A, BINDING_A);
    h.writeState(busy);
    // The binding moved without the state being resynchronised.
    const late = applySourceReturnResult(busy, A, outcome("returned_to_existing_source_tab"), BINDING_B);
    expect(late).toBe(busy);
    expect(late.status).toBeNull();
    const otherSource = applySourceReturnResult(busy, A, outcome("returned_to_existing_source_tab"), BINDING_A_NEW_SOURCE);
    expect(otherSource).toBe(busy);
    expect(otherSource.status).toBeNull();
  });

  it("never keeps an old success after the source of the session changed", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    await executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => outcome("returned_to_existing_source_tab")
    });
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    // The automatic page context submit binds a NEW source to the session.
    h.refresh([{ id: "sess_a", pageRef: { url: BINDING_A_NEW_SOURCE.sourceUrl } }]);
    expect(h.state.current.status).toBeNull();
    expect(h.state.current.outcome).toBeNull();
    expect(h.state.current.busy).toBe(false);
    expect(h.state.current.binding).toEqual(BINDING_A_NEW_SOURCE);
  });
});

describe("the visible session is the only binding owner", () => {
  it("a late refresh of an OLD session cannot write the visible binding", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    // A starts a return and an automatic submit whose refresh is still
    // waiting for the Runtime.
    let finishA: ((value: SourceReturnOutcome) => void) | undefined;
    const pendingA = new Promise<SourceReturnOutcome>((resolve) => { finishA = resolve; });
    const runA = executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: () => pendingA
    });
    // The user switches to B while the refresh of A is still waiting.
    h.select("sess_b", { id: "sess_b", pageRef: { url: BINDING_B.sourceUrl } });
    expect(h.state.current.binding).toEqual(BINDING_B);
    // The refresh of A returns late with a NEW source bound to A.
    h.refresh([
      { id: "sess_a", pageRef: { url: BINDING_A_NEW_SOURCE.sourceUrl } },
      { id: "sess_b", pageRef: { url: BINDING_B.sourceUrl } }
    ]);
    // The visible binding is still the one of the session on screen.
    expect(h.state.current.binding).toEqual(BINDING_B);
    expect(h.readBinding()).toEqual(BINDING_B);
    // The late result of A can never be shown for B.
    finishA?.(outcome("returned_to_existing_source_tab"));
    await runA;
    expect(h.state.current.binding).toEqual(BINDING_B);
    expect(h.state.current.status).toBeNull();
    expect(h.state.current.busy).toBe(false);
  });

  it("keeps the obligations of A to B to A", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    await executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => outcome("returned_to_existing_source_tab")
    });
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    // A to B drops the success of A.
    h.select("sess_b", { id: "sess_b", pageRef: { url: BINDING_B.sourceUrl } });
    expect(h.state.current.status).toBeNull();
    // B to A drops the success of B.
    await executeSourceReturnRequest({
      identity: B,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: async () => outcome("returned_to_existing_source_tab")
    });
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    expect(h.state.current.status).toBeNull();
    expect(h.state.current.binding).toEqual(BINDING_A);
  });

  it("a return that starts while a hydrate is waiting stays with the visible session", async () => {
    const h = productionHarness();
    h.select("sess_a", { id: "sess_a", pageRef: { url: BINDING_A.sourceUrl } });
    let finishA: ((value: SourceReturnOutcome) => void) | undefined;
    const pendingA = new Promise<SourceReturnOutcome>((resolve) => { finishA = resolve; });
    const runA = executeSourceReturnRequest({
      identity: A,
      readState: h.readState,
      writeState: h.writeState,
      readBinding: h.readBinding,
      perform: () => pendingA
    });
    // The hydrate of B is still awaiting, so A is still the visible session
    // and the result of A is legitimate.
    finishA?.(outcome("returned_to_existing_source_tab"));
    await runA;
    expect(h.state.current.status).toBe("returned_to_existing_source_tab");
    expect(h.state.current.binding).toEqual(BINDING_A);
    // B lands afterwards and drops the success of A.
    h.select("sess_b", { id: "sess_b", pageRef: { url: BINDING_B.sourceUrl } });
    expect(h.state.current.status).toBeNull();
    expect(h.state.current.binding).toEqual(BINDING_B);
  });
});

describe("clearSourceReturnRequest", () => {
  it("drops the status, the result, the busy flag and the binding", () => {
    const busy = beginSourceReturnRequest(createSourceReturnRequestState(), A, BINDING_A);
    expect(clearSourceReturnRequest()).toEqual({
      binding: null,
      identity: null,
      outcome: null,
      status: null,
      busy: false
    });
    expect(busy.busy).toBe(true);
  });
});
