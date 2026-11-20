// The HTTP CLIENT of the acceptance harness.
//
// ONE owner of the CONNECTION management of every request the harness
// sends to the LOCAL Runtime.
//
// The runner performs long operations between two requests: the download,
// the Provider synthesis, the decode and the capture.  A pooled keep alive
// connection is closed by the server while it is idle, and the next
// request then fails on a socket that nobody closed on purpose.  That is a
// transport fact and it must never be reported as a product failure.
//
// The client therefore asks for a CLOSED connection on EVERY request: the
// connection is never reused, so a stale socket can never carry a request.
// The request itself is NEVER replayed: the harness sends one request and
// reads one answer, and the single display POST keeps its single
// operation.
//
// The client is a THIN wrapper over the platform fetch: it adds the
// connection management and nothing else.  The deadline, the byte cap and
// the strict reading of the bytes belong to the bounded transport.

/**
 * The headers of one request, with the connection management applied.
 */
export function closedConnectionHeaders(headers = {}) {
  const next = { ...(headers ?? {}) };
  const declared = Object.keys(next).some((key) => key.toLowerCase() === "connection");
  if (!declared) next.connection = "close";
  return next;
}

/**
 * One request to the LOCAL Runtime, with the harness connection
 * management.
 *
 * The signature is the platform fetch signature: the callers keep their
 * abort signal, their method, their headers and their body.
 */
export function harnessFetch(url, init = {}) {
  return fetch(url, { ...init, headers: closedConnectionHeaders(init.headers) });
}
