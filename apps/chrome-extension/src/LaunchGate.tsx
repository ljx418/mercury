import { useEffect, useState, type ReactNode } from "react";
import { COMPANION_LAUNCH_MESSAGE_TYPE, companionStatusCopy, createCompanionLaunchSession,
  isCompanionSurfaceDocument, isManagedCompanionExtensionId, type CompanionLaunchStatus } from "./companionLaunch";
import { verifyCompanionRuntimeInstance } from "./runtimeClient";

const session = createCompanionLaunchSession({
  requestNative: command => chrome.runtime.sendMessage({ type: COMPANION_LAUNCH_MESSAGE_TYPE, command }),
  verifyInstance: verifyCompanionRuntimeInstance
});

// Do not mount the legacy connection effects before native identity agrees.
export function LaunchGate({ children }: { children: ReactNode }) {
  const [verified, setVerified] = useState(false);
  const [status, setStatus] = useState<CompanionLaunchStatus>("starting");
  const [command, setCommand] = useState<"auto" | "retry" | "recheck" | null>("auto");
  const managed = isManagedCompanionExtensionId(globalThis.chrome?.runtime?.id)
    && isCompanionSurfaceDocument(window.location);
  useEffect(() => {
    if (!managed || verified || !command) return;
    let active = true, sent = false;
    const launch = async () => {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      try {
        const result = await session.start(command);
        if (!active) return;
        setStatus(result.status === "manual" ? "request_failed" : result.status);
        setVerified(result.verified);
      } catch {
        if (active) setStatus("request_failed");
      } finally {
        if (active) setCommand(null);
      }
    };
    document.addEventListener("visibilitychange", launch);
    void launch();
    return () => { active = false; document.removeEventListener("visibilitychange", launch); };
  }, [managed, verified, command]);
  if (!managed || verified) return <>{children}</>;
  const copy = companionStatusCopy(status);
  return <main style={{padding:24, maxWidth:480, margin:"8vh auto", lineHeight:1.6}} aria-live="polite">
    <img width="48" height="48" alt="Navia" src="/icons/navia-48.png"/>
    <h2 style={{fontSize:18}}>{command ? "正在连接本机伴侣…" : copy.title}</h2>
    {!command && <>
      <p>{copy.showInstall || copy.showUpgrade ? "打开 Navia.exe，选择「安装 / 修复关联」，再回来重新连接。" : copy.detail}</p>
      <button type="button" onClick={() => setCommand(copy.showRetry || copy.showInstall ? "retry" : "recheck")}>重新连接</button>
    </>}
  </main>;
}
