import { useEffect, useState } from "react";
import { getAsrSettings, type AsrSelection, type MediaTranscriptProjection } from "../../../runtimeClient";

const LABELS: Record<MediaTranscriptProjection["state"], string> = {
  created: "任务已创建",
  acquiring: "正在获取字幕或媒体",
  awaiting_trusted_capture: "等待你启动标签页音频捕获",
  capturing: "正在捕获当前标签页音频",
  transcribing: "SenseVoice 正在本机转写",
  validating: "正在校验转写结果",
  cleaning: "正在停止并清理",
  succeeded: "转写已完成",
  degraded: "已生成降级结果",
  blocked: "任务已阻塞",
  failed: "任务失败",
  cancelled: "任务已取消"
};

const UNREPORTED = "Runtime 未上报";

function formatMiB(bytes: number | null | undefined): string {
  return typeof bytes === "number" && Number.isFinite(bytes)
    ? `${Math.ceil(bytes / 1024 / 1024)} MiB`
    : UNREPORTED;
}

/**
 * 只在本地 ASR 任务进入终态后读取一次 Runtime 的 ASR 设置，用于说明
 * “上一次已完成的转写”使用的设备与降级情况。它不描述当前任务，也不轮询。
 */
function useLastCompletedAsrSelection(enabled: boolean, taskId: string) {
  const [selection, setSelection] = useState<AsrSelection | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    void getAsrSettings()
      .then((next) => { if (active) setSelection(next); })
      .catch(() => { if (active) setSelection(null); });
    return () => { active = false; };
  }, [enabled, taskId]);
  return selection;
}

export function MediaAcquisitionProgress({ projection }: { projection: MediaTranscriptProjection }) {
  const localAsr = projection.route === "credentialed_media_asr" || projection.route === "trusted_tab_capture_asr";
  const resources = projection.resources ?? null;
  const cpuCoreLimit = typeof resources?.cpuCoreLimit === "number" ? resources.cpuCoreLimit : null;
  const memoryLimitBytes = typeof resources?.memoryLimitBytes === "number" ? resources.memoryLimitBytes : null;
  const temporaryDiskPeakBytes = typeof resources?.temporaryDiskPeakBytes === "number" ? resources.temporaryDiskPeakBytes : null;
  const gpuUsed = typeof resources?.gpuUsed === "boolean" ? resources.gpuUsed : null;
  const lastAsr = useLastCompletedAsrSelection(localAsr && projection.terminal, projection.taskId);
  return <div
    className="media-task-progress"
    data-state={projection.state}
    data-cpu-core-limit={cpuCoreLimit ?? undefined}
    data-memory-limit-bytes={memoryLimitBytes ?? undefined}
    data-temporary-disk-peak-bytes={temporaryDiskPeakBytes ?? undefined}
    data-gpu-used={gpuUsed === null ? undefined : gpuUsed ? "true" : "false"}
  >
    <div className="media-task-progress-heading">
      <strong>{LABELS[projection.state]}</strong>
      <span>{projection.progressPercent}%</span>
    </div>
    <progress max={100} value={projection.progressPercent} aria-label={LABELS[projection.state]} />
    <small>路线：{projection.route} · rev {projection.revision}</small>
    {localAsr ? <div className="media-asr-resource-notice" data-testid="media-asr-resource-notice">
      <strong>本地 SenseVoice 转写</strong>
      <p>长视频可能需要较长等待；可随时点击“取消并清理”。以下资源数值仅在 Runtime 上报时显示。</p>
      <dl>
        <div><dt>CPU 上限</dt><dd>{cpuCoreLimit === null ? UNREPORTED : `${cpuCoreLimit} 核`}</dd></div>
        <div><dt>内存上限</dt><dd>{formatMiB(memoryLimitBytes)}</dd></div>
        <div><dt>临时磁盘峰值</dt><dd>{formatMiB(temporaryDiskPeakBytes)}</dd></div>
        <div><dt>GPU</dt><dd>{gpuUsed === null ? UNREPORTED : gpuUsed ? "使用" : "不使用"}</dd></div>
      </dl>
      {lastAsr ? <p data-testid="media-asr-last-completed-device">
        上一次已完成的转写（非当前任务）· 设备：{lastAsr.lastDevice ?? "未记录"} · 模型：{lastAsr.effectiveModelId ?? "未记录"}
        {" · "}{lastAsr.fallbackActive || lastAsr.deviceFallbackReason
          ? `已降级：${lastAsr.deviceFallbackReason ?? lastAsr.fallbackReason ?? "Runtime 未给出原因"}`
          : "无降级"}
        {" · "}记录于 {lastAsr.updatedAt}
      </p> : null}
    </div> : null}
  </div>;
}
