import { act, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AutomaticUnderstanding } from "./AutomaticUnderstanding";

const api = vi.hoisted(() => ({
  runtimeReadingPreference: vi.fn(),
  getMediaSynthesisStatus: vi.fn(),
  getMediaWorkspaceComprehension: vi.fn(),
  synthesizeMediaWorkspaceComprehension: vi.fn()
}));
vi.mock("../../../runtimeClient", () => api);
const key = "navia.structured-reading.v1";
const recipient = { providerId: "demo", modelId: "model", providerConfigSha256: "a".repeat(64) };
const el = document.createElement("div");
let root: ReturnType<typeof createRoot>;
const result = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  root = createRoot(el);
  api.getMediaSynthesisStatus.mockResolvedValue({ state: "eligible", recipient });
  api.runtimeReadingPreference.mockImplementation(async preference => ({preference, recipient}));
  api.synthesizeMediaWorkspaceComprehension.mockResolvedValue({ grounded: true });
});
afterEach(() => {
  act(() => root.unmount());
  localStorage.removeItem(key);
  localStorage.removeItem("navia.background-reading.v1");
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
async function open() {
  await act(async () => root.render(<StrictMode><AutomaticUnderstanding taskId="task" revision={1}
    grounded={false} onResult={result} onState={vi.fn()} /></StrictMode>));
}
it("only authorizes the displayed recipient after explicit opt-in", async () => {
  await open();
  const select = el.querySelector("select")!;
  act(() => { select.value = "auto"; select.dispatchEvent(new Event("change", {bubbles:true})); });
  expect(el.textContent).toContain("demo");
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
  await act(async () => el.querySelector("button")!.click());
  expect(api.runtimeReadingPreference).toHaveBeenCalledWith({mode:"auto", providerConfigSha256:recipient.providerConfigSha256});
  expect(localStorage.getItem("navia.background-reading.v1")).toBe(recipient.providerConfigSha256);
  expect(api.synthesizeMediaWorkspaceComprehension).toHaveBeenCalledExactlyOnceWith("task",1,"structured",{automaticRecipient: recipient.providerConfigSha256});
});
it("does not charge an already open window after a different window opts in", async () => {
  await open();
  localStorage.setItem(key, recipient.providerConfigSha256);
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key })); });
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});
it.each(["local", "manual", "b".repeat(64)])("never sends for %s", async value => {
  localStorage.setItem(key, value);
  await open();
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});
it("disables manual generation and never suggests retry at the task cap", async () => {
  const state = vi.fn();
  api.getMediaSynthesisStatus.mockResolvedValue({state:"blocked", recipient:null, budgetExhausted:true});
  await act(async () => root.render(<AutomaticUnderstanding taskId="task" revision={1}
    grounded={false} onResult={result} onState={state} />));
  expect(state).toHaveBeenLastCalledWith(true);
  expect(el.textContent).toContain("8/8");
  expect(el.textContent).not.toContain("手动生成");
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});
it("observes a different window's publication without another send", async () => {
  localStorage.setItem(key, recipient.providerConfigSha256);
  api.getMediaSynthesisStatus.mockResolvedValue({state:"published", recipient:null});
  api.getMediaWorkspaceComprehension.mockResolvedValue({grounded:true});
  await open();
  expect(result).toHaveBeenCalledWith({grounded:true}, true);
  expect(api.synthesizeMediaWorkspaceComprehension).not.toHaveBeenCalled();
});
it("does not retry a rejected request even when a subsequent read says eligible", async () => {
  vi.useFakeTimers();
  localStorage.setItem(key, recipient.providerConfigSha256);
  api.synthesizeMediaWorkspaceComprehension.mockRejectedValue(new Error("offline"));
  await open();
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(api.synthesizeMediaWorkspaceComprehension).toHaveBeenCalledTimes(1);
});
