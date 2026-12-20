import { useEffect, useState, type ReactNode } from "react";
import { CLAIM_FLOATING_PANEL, OPEN_NAVIA_PANEL, COMPANION_LAUNCH_MESSAGE_TYPE, companionStatusCopy, createCompanionLaunchSession,
  isCompanionSurfaceDocument, isManagedCompanionExtensionId, type CompanionLaunchStatus } from "./companionLaunch";
import { verifyCompanionRuntimeInstance } from "./runtimeClient";

const managed = isManagedCompanionExtensionId(globalThis.chrome?.runtime?.id);
const floating = managed && window.parent !== window;
let replyPort: MessagePort | undefined;
const ticket = floating ? new Promise<string>((resolve) => {
  const receive = (event: MessageEvent) => {
    if (event.source !== window.parent || event.origin !== "https://www.bilibili.com"
      || event.data?.type !== OPEN_NAVIA_PANEL || typeof event.data.ticket !== "string"
      || event.ports.length !== 1) return;
    window.removeEventListener("message", receive);
    replyPort = event.ports[0];
    resolve(event.data.ticket);
  };
  window.addEventListener("message", receive);
}) : null;

const session = createCompanionLaunchSession({
  requestNative: async command => ticket
    ? chrome.runtime.sendMessage({ type: CLAIM_FLOATING_PANEL, ticket: await ticket })
    : chrome.runtime.sendMessage({ type: COMPANION_LAUNCH_MESSAGE_TYPE, command }),
  verifyInstance: verifyCompanionRuntimeInstance
});

// Do not mount the legacy connection effects before native identity agrees.
export function LaunchGate({ children }: { children: ReactNode }) {
  const [verified, setVerified] = useState(false);
  const [status, setStatus] = useState<CompanionLaunchStatus>("starting");
  const [command, setCommand] = useState<"auto" | "retry" | "recheck" | null>("auto");
  const allowed = floating || isCompanionSurfaceDocument(window.location);
  useEffect(() => {
    if (!managed || !allowed || verified || !command) return;
    let active = true, sent = false;
    const launch = async () => {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      const started = performance.now();
      let sessionVerified = false;
      try {
        const result = await session.start(command);
        sessionVerified = result.verified;
        if (!active) return;
        if (result.verified) performance.measure("navia.session.verified", { start: started });
        setStatus(result.status === "manual" ? "request_failed" : result.status);
        setVerified(result.verified);
      } catch {
        if (active) setStatus("request_failed");
      } finally {
        replyPort?.postMessage(sessionVerified ? "verified" : "failed");
        replyPort?.close();
        replyPort = undefined;
        if (active) setCommand(null);
      }
    };
    document.addEventListener("visibilitychange", launch);
    void launch();
    return () => { active = false; document.removeEventListener("visibilitychange", launch); };
  }, [allowed, verified, command]);
  useEffect(() => {
    if (!verified) return;
    const frame = requestAnimationFrame(() => {
      performance.measure("navia.surface.mounted", { start: 0 });
    });
    return () => cancelAnimationFrame(frame);
  }, [verified]);
  if (!managed || verified) return <>{children}</>;
  if (!allowed) return <p>请从视频页的悬浮图标打开 Navia。</p>;
  const copy = companionStatusCopy(status);
  return <main style={{padding:24, maxWidth:480, margin:"8vh auto", lineHeight:1.6}} aria-live="polite">
    <img width="48" height="48" alt="Navia" src="/icons/navia-48.png"/>
    <h2 style={{fontSize:18}}>{command ? "正在连接本机伴侣…" : copy.title}</h2>
    {!command && <>
      <p>{copy.detail}</p>
      {floating ? <p>请收起浮窗后重新打开。</p> :
        <button type="button" onClick={() => setCommand(copy.showRetry ? "retry" : "recheck")}>重新连接</button>}
    </>}
  </main>;
}
