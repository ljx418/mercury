// The single owner of the Stage A visible-control activation.
//
// This owner performs exactly one trusted keyboard activation. It never
// retries, force-clicks, dispatches a DOM event or infers product authority
// from the control action.

export const STAGE_A_ACTIVATION_CODE = Object.freeze({
  ACCEPTED: "B6_STAGE_A_ACTIVATION_ACCEPTED",
  CONTROL_DISABLED: "B6_STAGE_A_ACTIVATION_CONTROL_DISABLED",
  NOT_REQUIRED: "B6_STAGE_A_ACTIVATION_NOT_REQUIRED",
  ROOT_UNAVAILABLE: "B6_STAGE_A_ACTIVATION_ROOT_UNAVAILABLE",
  STATE_INVALID: "B6_STAGE_A_ACTIVATION_STATE_INVALID",
  TIMEOUT: "B6_STAGE_A_ACTIVATION_TIMEOUT",
  FAILED: "B6_STAGE_A_ACTIVATION_FAILED",
});

export const STAGE_A_ACTIVATION_METHOD = Object.freeze({
  NONE: "none",
  KEYBOARD_ENTER: "keyboard_enter",
});

export const STAGE_A_ACTIVATION_RESULT_KEYS = Object.freeze([
  "attemptCount",
  "code",
  "controlState",
  "method",
]);

const FRAME_SELECTOR = '[data-testid="navia-inpage-sidebar-frame"]';
const ROOT_SELECTOR = "[data-testid='navia-sidepanel-root']";
const ENABLE_SELECTOR = "[data-testid='media-companion-enable']";

function result({ attemptCount, code, controlState, method }) {
  return Object.freeze({ attemptCount, code, controlState, method });
}

function failed(code, { attemptCount = 0, method = STAGE_A_ACTIVATION_METHOD.NONE } = {}) {
  return result({
    attemptCount,
    code,
    controlState: "click-failed",
    method,
  });
}

/**
 * Activate the product's native Stage A button exactly once.
 *
 * The returned facts are bounded enums and a count. A successful result only
 * proves that the control action completed; permission and authority remain
 * product-owned observations.
 */
export async function activateStageAControl(page, { rootTimeoutMs = 30_000, activationTimeoutMs = 5_000 } = {}) {
  let embedded;
  try {
    embedded = page.frameLocator(FRAME_SELECTOR);
    await embedded.locator(ROOT_SELECTOR).waitFor({ state: "attached", timeout: rootTimeoutMs });
  } catch {
    return failed(STAGE_A_ACTIVATION_CODE.ROOT_UNAVAILABLE);
  }

  const enable = embedded.locator(ENABLE_SELECTOR);
  let visible;
  try {
    visible = await enable.isVisible();
  } catch {
    return failed(STAGE_A_ACTIVATION_CODE.STATE_INVALID);
  }
  if (typeof visible !== "boolean") {
    return failed(STAGE_A_ACTIVATION_CODE.STATE_INVALID);
  }
  if (!visible) {
    return result({
      attemptCount: 0,
      code: STAGE_A_ACTIVATION_CODE.NOT_REQUIRED,
      controlState: "implicit",
      method: STAGE_A_ACTIVATION_METHOD.NONE,
    });
  }

  // The side panel can attach before its session bootstrap clears
  // `sessionBusy`. Waiting for that product-owned readiness is not an action
  // retry: no input is sent until the control is enabled, and the owner still
  // performs at most one trusted activation.
  const readinessDeadline = Date.now() + rootTimeoutMs;
  let enabled = false;
  do {
    try {
      enabled = await enable.isEnabled();
    } catch {
      return failed(STAGE_A_ACTIVATION_CODE.STATE_INVALID);
    }
    if (typeof enabled !== "boolean") {
      return failed(STAGE_A_ACTIVATION_CODE.STATE_INVALID);
    }
    if (enabled) break;
    if (Date.now() >= readinessDeadline) {
      return failed(STAGE_A_ACTIVATION_CODE.CONTROL_DISABLED);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  } while (true);

  try {
    await enable.press("Enter", { timeout: activationTimeoutMs });
    return result({
      attemptCount: 1,
      code: STAGE_A_ACTIVATION_CODE.ACCEPTED,
      controlState: "clicked",
      method: STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER,
    });
  } catch (error) {
    return failed(
      error?.name === "TimeoutError" ? STAGE_A_ACTIVATION_CODE.TIMEOUT : STAGE_A_ACTIVATION_CODE.FAILED,
      { attemptCount: 1, method: STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER },
    );
  }
}
