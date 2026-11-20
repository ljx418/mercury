// The CAUSAL OPERATION OWNER of the B6 runner.
//
// ONE owner for the PROVENANCE of a terminal failure.
//
// A plane-specific terminal code may come ONLY from:
//
//   1. a failure code LATCHED by that plane's own owner (the browser plane
//      latches its startup, CDP, extension, context, mute and cleanup
//      codes; the Stage A owner latches its authority timeout), or
//   2. an exception thrown inside an EXPLICIT scoped operation boundary
//      that recorded that operation BEFORE the call and re-threw.
//
// The browser phase is HISTORICAL state: a browser that once reached its
// ready phase does NOT own a later Runtime, Provider, capture, publication
// or cleanup exception. The old rule ("any later exception is a browser
// failure because a browser was launched") is DELETED.
//
// The owner persists only safe facts: an operation enum, a stable code, a
// boolean and a count. It never persists an exception message, a URL, a
// path, an argv, a stderr, a response body, a Provider identity beyond the
// already-authorized identity fields, a transcript, an evidence text, a
// Cookie or a key.

import { BROWSER_FAILURE, BROWSER_FAILURE_CODES } from "./browser_launch.mjs";

/** The causal operations of the runner. */
export const CAUSAL_OPERATION = Object.freeze({
  BROWSER_LAUNCH: "browser_launch",
  BROWSER_ESTABLISH: "browser_establish",
  STAGE_A_AUTHORITY: "stage_a_authority",
  RUNTIME_MEDIA_TASK: "runtime_media_task",
  RUNTIME_SYNTHESIZE: "runtime_synthesize",
  PROVIDER_RESULT: "provider_result",
  CAPTURE_PUBLICATION: "capture_publication",
  CLEANUP: "cleanup",
});

/** The EXACT key set of the safe causal facts. */
export const CAUSAL_FACT_KEYS = Object.freeze([
  "operation", "latchedOperation", "latchedCode", "operationCount",
]);

/**
 * The stable terminal code of each operation plane.
 *
 * They belong to the B6 harness owner and they enter the public allowlist
 * through the stable-failure-code owner. A browser-plane failure keeps its
 * own EXISTING codes: these are the codes of the operations that are NOT
 * the browser plane.
 */
export const CAUSAL_OPERATION_CODE = Object.freeze({
  [CAUSAL_OPERATION.STAGE_A_AUTHORITY]: "B6_STAGE_A_AUTHORITY_FAILED",
  [CAUSAL_OPERATION.RUNTIME_MEDIA_TASK]: "B6_RUNTIME_MEDIA_TASK_FAILED",
  [CAUSAL_OPERATION.RUNTIME_SYNTHESIZE]: "B6_RUNTIME_SYNTHESIZE_TRANSPORT_FAILED",
  [CAUSAL_OPERATION.PROVIDER_RESULT]: "B6_PROVIDER_RESULT_INVALID",
  [CAUSAL_OPERATION.CAPTURE_PUBLICATION]: "B6_CAPTURE_PUBLICATION_FAILED",
  [CAUSAL_OPERATION.CLEANUP]: "B6_CLEANUP_FAILED",
});

/** The operations that belong to the BROWSER plane. */
const BROWSER_OPERATIONS = Object.freeze([
  CAUSAL_OPERATION.BROWSER_LAUNCH,
  CAUSAL_OPERATION.BROWSER_ESTABLISH,
]);

/** The property that carries the operation provenance on an exception. */
const OPERATION_PROPERTY = "__causalOperation";

/**
 * The state of the causal operations of ONE source run.
 */
export function createCausalOperationState() {
  const stack = [];
  let latched = null;
  let operationCount = 0;

  const state = {
    /** The operation that is currently in flight. */
    get operation() {
      return stack.length > 0 ? stack[stack.length - 1] : null;
    },
    /** The latched plane failure. */
    get latched() {
      return latched ? { ...latched } : null;
    },

    /**
     * Run ONE scoped operation.
     *
     * The operation is recorded BEFORE the call, so an exception that
     * escapes the call carries its provenance. The call may be synchronous
     * or asynchronous.
     */
    run(operation, perform) {
      if (!Object.values(CAUSAL_OPERATION).includes(operation)) {
        throw new Error(`the causal operation ${String(operation)} is not a declared operation`);
      }
      stack.push(operation);
      operationCount += 1;
      let result;
      try {
        result = perform();
      } catch (error) {
        state.attach(error, operation);
        stack.pop();
        throw error;
      }
      if (result && typeof result.then === "function") {
        return result.then(
          (value) => {
            stack.pop();
            return value;
          },
          (error) => {
            state.attach(error, operation);
            stack.pop();
            throw error;
          },
        );
      }
      stack.pop();
      return result;
    },

    /**
     * Attach the operation provenance to an exception.
     *
     * The property is NOT enumerable: the exception never carries it into
     * a serialized diagnostic.
     */
    attach(error, operation) {
      if (!error || (typeof error !== "object" && typeof error !== "function")) return error;
      try {
        Object.defineProperty(error, OPERATION_PROPERTY, {
          value: operation,
          enumerable: false,
          configurable: true,
          writable: true,
        });
      } catch {
        // A FROZEN exception keeps its identity: the enclosing operation
        // remains the provenance.
      }
      return error;
    },

    /** The operation that an exception carries. */
    operationOf(error) {
      if (!error || (typeof error !== "object" && typeof error !== "function")) return null;
      const value = error[OPERATION_PROPERTY];
      return typeof value === "string" ? value : null;
    },

    /**
     * LATCH a plane failure.
     *
     * The FIRST latched failure wins: a later healthy observation never
     * clears it.
     */
    latch(operation, code) {
      if (latched) return latched.code;
      if (!code || typeof code !== "string") return null;
      latched = { operation: operation ?? null, code };
      return code;
    },

    /**
     * The terminal code of a caught exception.
     *
     * The order is explicit:
     *
     *   1. an already assigned code (the runner's own refusals) survives;
     *   2. an exception that carries its OWN stable browser-plane code keeps
     *      it: the genuine browser startup, CDP, extension, context and mute
     *      failures retain their exact codes;
     *   3. the operation the exception carries owns the code, and a code
     *      latched by THAT operation is the more specific fact;
     *   4. otherwise a latched plane code survives;
     *   5. otherwise the generic runner code.
     *
     * The browser phase NEVER decides the code here: it is history. A ready
     * browser never owns a later Runtime, Provider, capture, publication or
     * cleanup exception.
     */
    resolveCode({ error = null, assignedCode = null, browserCode = null } = {}) {
      if (assignedCode) return assignedCode;
      const own = typeof error?.code === "string" ? error.code : null;
      if (own && BROWSER_FAILURE_CODES.includes(own)) return own;
      const operation = state.operationOf(error);
      if (operation) {
        if (BROWSER_OPERATIONS.includes(operation)) {
          // The browser plane owns its own codes.
          if (latched && latched.operation === operation) return latched.code;
          if (browserCode && BROWSER_FAILURE_CODES.includes(browserCode)) return browserCode;
          return BROWSER_FAILURE.STARTUP_FAILED;
        }
        if (latched && latched.operation === operation) return latched.code;
        return CAUSAL_OPERATION_CODE[operation] ?? "B6_RUNNER_UNEXPECTED_FAILURE";
      }
      if (latched) return latched.code;
      return "B6_RUNNER_UNEXPECTED_FAILURE";
    },

    /** The safe facts of the state. */
    facts() {
      return {
        operation: state.operation,
        latchedOperation: latched?.operation ?? null,
        latchedCode: latched?.code ?? null,
        operationCount,
      };
    },
  };

  return state;
}
