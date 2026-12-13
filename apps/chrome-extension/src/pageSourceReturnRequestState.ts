// The side panel request state of the ordinary Chat source return.
//
// One source return belongs to exactly ONE (session, source, request).
//
// The state also carries the BINDING it belongs to: the (sessionId,
// sourceUrl) that the actual session owner committed. The binding decides
// whether a result still belongs to the visible session:
//
//   switch-start -> await -> actual session/source commit -> late result
//
// A result that arrives after the binding moved is ignored, and the
// previous status, result and busy flag are dropped at the COMMIT, not at
// the start of the switch.

import type { SourceReturnOutcome, SourceReturnStatus } from "./pageSourceReturn";

export type SourceReturnBinding = {
  sessionId: string;
  sourceUrl: string;
};

export type SourceReturnRequestIdentity = {
  requestId: string;
  sessionId: string;
  sourceUrl: string;
};

export type SourceReturnRequestState = {
  binding: SourceReturnBinding | null;
  identity: SourceReturnRequestIdentity | null;
  outcome: SourceReturnOutcome | null;
  status: SourceReturnStatus | null;
  busy: boolean;
};

export function createSourceReturnRequestState(): SourceReturnRequestState {
  return { binding: null, identity: null, outcome: null, status: null, busy: false };
}

export function isSameSourceReturnBinding(
  left: SourceReturnBinding | null | undefined,
  right: SourceReturnBinding | null | undefined
): boolean {
  if (!left || !right) return false;
  return left.sessionId === right.sessionId && left.sourceUrl === right.sourceUrl;
}

export function isSameSourceReturnIdentity(
  left: SourceReturnRequestIdentity | null | undefined,
  right: SourceReturnRequestIdentity | null | undefined
): boolean {
  if (!left || !right) return false;
  return left.requestId === right.requestId
    && left.sessionId === right.sessionId
    && left.sourceUrl === right.sourceUrl;
}

/**
 * Bind the state to the ACTUAL current session and source.
 *
 * A changed session or a changed source drops the previous status, the
 * previous result and the busy flag. An unchanged binding keeps the state.
 */
export function syncSourceReturnBinding(
  state: SourceReturnRequestState,
  binding: SourceReturnBinding | null
): SourceReturnRequestState {
  if (!binding) return createSourceReturnRequestState();
  if (state.binding && isSameSourceReturnBinding(state.binding, binding)) return state;
  return { binding, identity: null, outcome: null, status: null, busy: false };
}

/**
 * Start one request. The previous status and result are dropped and the
 * busy flag belongs to the NEW request only.
 */
export function beginSourceReturnRequest(
  state: SourceReturnRequestState,
  identity: SourceReturnRequestIdentity,
  binding: SourceReturnBinding | null
): SourceReturnRequestState {
  return {
    binding: binding ?? state.binding,
    identity,
    outcome: null,
    status: null,
    busy: true
  };
}

/**
 * Apply the result of one request.
 *
 * A result of an older request is ignored. A result whose session or
 * source is no longer the CURRENT binding is ignored as well, so a result
 * that arrives after the session or the source moved can never be shown.
 */
export function applySourceReturnResult(
  state: SourceReturnRequestState,
  identity: SourceReturnRequestIdentity,
  outcome: SourceReturnOutcome,
  currentBinding: SourceReturnBinding | null
): SourceReturnRequestState {
  if (!isSameSourceReturnIdentity(state.identity, identity)) return state;
  if (!currentBinding) return state;
  if (currentBinding.sessionId !== identity.sessionId) return state;
  if (currentBinding.sourceUrl !== identity.sourceUrl) return state;
  return { ...state, outcome, status: outcome.status, busy: false };
}

/**
 * Drop everything.
 */
export function clearSourceReturnRequest(): SourceReturnRequestState {
  return createSourceReturnRequestState();
}

/**
 * Run ONE source return request.
 *
 * The request identity is replaced before the work starts, so a late result
 * of an older request can never overwrite the current one. The busy flag
 * belongs to the request that is running and is released by its own result.
 * The result is applied only while the request still owns the CURRENT
 * binding.
 */
export async function executeSourceReturnRequest(options: {
  identity: SourceReturnRequestIdentity;
  readState: () => SourceReturnRequestState;
  writeState: (next: SourceReturnRequestState) => void;
  readBinding: () => SourceReturnBinding | null;
  perform: () => Promise<SourceReturnOutcome>;
}): Promise<SourceReturnOutcome> {
  const { identity, readState, writeState, readBinding, perform } = options;
  writeState(beginSourceReturnRequest(readState(), identity, readBinding()));
  let outcome: SourceReturnOutcome;
  try {
    outcome = await perform();
  } catch {
    outcome = {
      status: "failed_source_tab_unavailable",
      tabId: null,
      windowId: null,
      url: null
    };
  }
  writeState(applySourceReturnResult(readState(), identity, outcome, readBinding()));
  return outcome;
}

/**
 * The ONE derivation of the visible binding.
 *
 * The visible session is the session the user actually selected, and its
 * bound source is the page that session owns. Every other callback only
 * updates the session state; the binding always follows the visible
 * session, so a late refresh of an OLD session can never write the binding
 * of the session that is on screen.
 */
export type VisibleSessionBindingInput = {
  id?: string | null;
  pageRef?: { url?: string | null } | null;
};

export function resolveVisibleSessionBinding(
  session: VisibleSessionBindingInput | null | undefined
): SourceReturnBinding {
  return {
    sessionId: session?.id ?? "",
    sourceUrl: session?.pageRef?.url ?? ""
  };
}
