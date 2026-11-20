// The Chrome mute invariant applies only when a Chrome process was launched.
// Every runner writes a closeout log, including pre-launch failures, so file
// presence alone is not launch evidence.

export function chromeLaunchAudit(logText) {
  if (typeof logText !== "string" || !logText.trim()) {
    return { ok: false, launched: null, muted: null, code: "CHROME_LAUNCH_LOG_INVALID" };
  }
  const explicitLaunch = /^chromeLaunched=(true|false)$/m.exec(logText)?.[1] ?? null;
  const pid = /^pid=([^\s]+)/m.exec(logText)?.[1] ?? null;
  const launched = explicitLaunch === "true"
    || (explicitLaunch === null && pid !== null && pid !== "none");
  if (explicitLaunch === "false" || (explicitLaunch === null && pid === "none")) {
    return { ok: true, launched: false, muted: null, code: null };
  }
  if (!launched) {
    return { ok: false, launched: null, muted: null, code: "CHROME_LAUNCH_LOG_INVALID" };
  }
  const muted = /^--mute-audio present: true$/m.test(logText);
  return {
    ok: muted,
    launched: true,
    muted,
    code: muted ? null : "CHROME_MUTE_NOT_VERIFIED",
  };
}
