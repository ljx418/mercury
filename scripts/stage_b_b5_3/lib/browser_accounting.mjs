// The BROWSER ACCOUNTING owner of the B-6 acceptance harness.
//
// ONE owner for the three DISTINCT facts of a browser launch:
//
//   * a browser PROCESS LAUNCH ATTEMPT was made;
//   * a LIVE owned browser was established;
//   * a VISIBLE WINDOW was established.
//
// An attempt that exits before the browser is established is still an
// external action: it must never read as zero. A process that never became
// live is never a visible window and never a mute violation.
//
// The owner is IDEMPOTENT per source: a repeated attempt or establishment
// call never inflates a counter.

/**
 * The browser accounting of ONE source.
 *
 * @param {object} input
 * @param {object} input.ledger the production action ledger
 * @returns {object} the accounting handle
 */
export function createBrowserAccounting({ ledger }) {
  let attemptRecorded = false;
  let establishedRecorded = false;
  let established = false;

  const record = (event, stage) => {
    if (!ledger || typeof ledger.record !== "function") return;
    ledger.record(event, 1, { stage });
  };

  return {
    /**
     * Record the PROCESS LAUNCH ATTEMPT.
     *
     * It is recorded BEFORE the process is started, so an attempt that
     * never establishes a browser is still counted.
     *
     * @returns {boolean} false when the attempt was already recorded
     */
    recordAttempt() {
      if (attemptRecorded) return false;
      attemptRecorded = true;
      record("browserLaunchAttempt", "browser_launch_attempted");
      return true;
    },

    /**
     * Record the ESTABLISHED browser and the visible window.
     *
     * A handle that never became live records neither: there is no browser
     * and there is no window.
     *
     * @returns {boolean} false when the establishment was already recorded
     */
    recordEstablished(handle) {
      if (establishedRecorded) return false;
      establishedRecorded = true;
      established = handle?.established === true;
      if (established) {
        record("chromeLaunch", "chrome_launched");
        record("visibleWindow", "chrome_launched");
      }
      return true;
    },

    /** The accounting facts of this source. */
    facts() {
      return {
        attemptCount: attemptRecorded ? 1 : 0,
        established,
        browserCount: established ? 1 : 0,
        windowCount: established ? 1 : 0,
      };
    },
  };
}
