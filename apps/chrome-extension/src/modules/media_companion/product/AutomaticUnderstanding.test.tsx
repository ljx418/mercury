import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AutomaticUnderstanding } from "./AutomaticUnderstanding";

const api = vi.hoisted(() => ({
  runtimeReadingPreference: vi.fn(),
  getMediaSynthesisStatus: vi.fn(),
  getMediaWorkspaceComprehension: vi.fn(),
  queueReading: vi.fn(),
  synthesizeMediaWorkspaceComprehension: vi.fn()
}));
vi.mock("../../../runtimeClient", () => api);
const key = "navia.structured-reading.v1";
const backgroundKey = "navia.background-reading.v1";
const recipient = { providerId: "demo", modelId: "model", providerConfigSha256: "a".repeat(64) };
const el = document.createElement("div");
let root: ReturnType<typeof createRoot>;
const result = vi.fn();
const clickText = (text: string) => {
  const button = Array.from(el.querySelectorAll("button")).find(node => node.textContent === text);
  if (!button) throw new Error(`missing button ${text}`);
  act(() => button.click());
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(el);
  api.getMediaSynthesisStatus.mockResolvedValue({ state: "eligible", recipient });
  api.runtimeReadingPreference.mockImplementation(async update => ({
    preference: update ?? { mode: "manual", providerConfigSha256: null, configured: false },
    recipient, configuration: "available"
  }));
  api.queueReading.mockResolvedValue(undefined);
});
afterEach(() => {
  act(() => root.unmount());
  localStorage.removeItem(key);
  localStorage.removeItem("navia.reading.manual.explicit");
  localStorage.removeItem(backgroundKey);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function open() {
  await act(async () => root.render(<StrictMode><AutomaticUnderstanding taskId="task" revision={1}
    grounded={false} onResult={result} onState={vi.fn()} /></StrictMode>));
}
it("keeps automatic selectable and never grants without explicit consent", async () => {
  api.runtimeReadingPreference.mockResolvedValue({ preference: { mode: "manual", providerConfigSha256: null, configured: false }, recipient: null, configuration: "missing" });
  api.getMediaSynthesisStatus.mockResolvedValue({ state: "unavailable", recipient: null });
  await open();
  const option = el.querySelector<HTMLOptionElement>('option[value="auto"]')!;
  expect(option.disabled).toBe(false);
  expect(el.querySelector("select")!.value).toBe("auto");
  expect(el.textContent).toContain("尚未配置理解模型");
  expect(el.querySelector("a")!.getAttribute("href")).toBe("sidepanel.html#settings");
  await act(async () => { option.selected = true; el.querySelector("select")!.dispatchEvent(new Event("change", { bubbles: true })); });
  const primary = Array.from(el.querySelectorAll("button")).find(node => node.textContent === "同意并启用自动理解")!;
  expect(primary.disabled).toBe(true);
  await act(async () => primary.click());
  expect(api.runtimeReadingPreference).toHaveBeenCalled();
  expect(api.runtimeReadingPreference.mock.calls.every(args => !args.length)).toBe(true);
  expect(api.queueReading).not.toHaveBeenCalled();
});

it("patches auto and queues the current task once after explicit consent", async () => {
  await open();
  const select = el.querySelector("select")!;
  act(() => { select.value = "auto"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(el.textContent).toContain("demo");
  expect(api.queueReading).not.toHaveBeenCalled();
  await act(async () => { clickText("同意并启用自动理解"); });
  expect(api.runtimeReadingPreference).toHaveBeenCalledWith({ mode: "auto", providerConfigSha256: recipient.providerConfigSha256 });
  expect(localStorage.getItem(backgroundKey)).toBe(recipient.providerConfigSha256);
  expect(localStorage.getItem(key)).toBe(recipient.providerConfigSha256);
  expect(api.queueReading).toHaveBeenCalledExactlyOnceWith("task", 1, recipient.providerConfigSha256);
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});

it("never queues on render, reload or another window's grant", async () => {
  localStorage.setItem(key, recipient.providerConfigSha256);
  localStorage.setItem(backgroundKey, recipient.providerConfigSha256);
  await open();
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(api.queueReading).not.toHaveBeenCalled();
  localStorage.removeItem(backgroundKey);
  localStorage.setItem(key, "manual");
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key })); });
  expect(el.textContent).toContain("自动理解授权已撤销");
  expect(api.queueReading).not.toHaveBeenCalled();
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});

it.each(["local", "manual", "b".repeat(64)])("never sends for %s", async value => {
  localStorage.setItem(key, value);
  await open();
  expect(api.queueReading).not.toHaveBeenCalled();
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});

it("offers a migration choice for an ambiguous manual preference and preserves it", async () => {
  localStorage.setItem(key, "manual");
  await open();
  expect(el.textContent).toContain("检测到历史设置为每次确认");
  expect(api.queueReading).not.toHaveBeenCalled();
  await act(async () => { clickText("保持每次确认"); });
  expect(localStorage.getItem(key)).toBe("manual");
  expect(api.queueReading).not.toHaveBeenCalled();
});

it("re-reads the configuration when the window regains focus", async () => {
  await open();
  const before = api.runtimeReadingPreference.mock.calls.length;
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(api.runtimeReadingPreference.mock.calls.length).toBeGreaterThan(before);
  expect(api.queueReading).not.toHaveBeenCalled();
});

it("distinguishes unverified configuration, network failure and a changed recipient", async () => {
  api.runtimeReadingPreference.mockResolvedValue({ preference: { mode: "manual", providerConfigSha256: null, configured: true }, recipient: null, configuration: "unverified" });
  await open();
  expect(el.textContent).toContain("尚未通过验证");
  api.runtimeReadingPreference.mockRejectedValue(new Error("offline"));
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(el.textContent).toContain("无法连接本机伴侣");
  api.runtimeReadingPreference.mockResolvedValue({ preference: { mode: "auto", providerConfigSha256: recipient.providerConfigSha256, configured: true }, recipient: { ...recipient, providerConfigSha256: "c".repeat(64) }, configuration: "available" });
  localStorage.setItem(key, recipient.providerConfigSha256);
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key })); });
  expect(el.textContent).toContain("模型配置已变更");
  expect(api.queueReading).not.toHaveBeenCalled();
});

it("disables manual generation and never suggests retry at the task cap", async () => {
  const state = vi.fn();
  api.getMediaSynthesisStatus.mockResolvedValue({ state: "blocked", recipient: null, budgetExhausted: true });
  await act(async () => root.render(<AutomaticUnderstanding taskId="task" revision={1}
    grounded={false} onResult={result} onState={state} />));
  expect(state).toHaveBeenLastCalledWith(true);
  expect(el.textContent).toContain("8/8");
  expect(el.textContent).not.toContain("手动生成");
  expect(api.queueReading).not.toHaveBeenCalled();
});

it("observes a publication without sending anything", async () => {
  localStorage.setItem(key, recipient.providerConfigSha256);
  api.getMediaSynthesisStatus.mockResolvedValue({ state: "published", recipient: null });
  api.getMediaWorkspaceComprehension.mockResolvedValue({ grounded: true });
  await open();
  expect(result).toHaveBeenCalledWith({ grounded: true }, true);
  expect(api.queueReading).not.toHaveBeenCalled();
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});

it("does not resubmit after a refused queue", async () => {
  vi.useFakeTimers();
  api.queueReading.mockRejectedValue(new Error("offline"));
  await open();
  act(() => { const select = el.querySelector("select")!; select.value = "auto"; select.dispatchEvent(new Event("change", { bubbles: true })); });
  await act(async () => { clickText("同意并启用自动理解"); });
  await act(async () => { await vi.advanceTimersByTimeAsync(4000); });
  expect(api.queueReading).toHaveBeenCalledTimes(1);
  expect(el.textContent).toContain("不会自动重发");
});
