import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { MediaAskResult, MediaOutlineTask } from "../../../runtimeClient";
import { useVideoReply } from "./VideoReply";

const ask = vi.hoisted(() => vi.fn());
vi.mock("../../../runtimeClient", () => ({askMediaOutlineTask:ask}));

it("binds the quoted draft and late answers to the current episode", async () => {
  const root = createRoot(document.createElement("div"));
  let chat!: ReturnType<typeof useVideoReply>;
  function View({part}:{part:string}) {
    chat = useVideoReply({taskId:"t",revision:4,sourceIdentity:part} as MediaOutlineTask,"session");
    return null;
  }
  let finish!: (result:Partial<MediaAskResult>)=>void;
  ask.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await act(async () => root.render(<View part="p1"/>));
  act(() => chat.begin("示例摘录"));
  act(() => chat.edit("为什么？"));
  expect(ask).not.toHaveBeenCalled();
  let pending!:Promise<void>;
  act(() => { pending = chat.send(); });
  expect(ask).toHaveBeenCalledWith("t",4,"为什么？");
  await act(async () => root.render(<View part="p2"/>));
  await act(async () => {finish({taskId:"t",taskRevision:4,answer:"旧回答"});await pending;});
  expect(chat.quote).toBeUndefined();
  expect(chat.turns).toBeUndefined();
  act(() => chat.begin("下一集"));
  act(() => chat.cancel());
  await chat.send();
  expect(ask).toHaveBeenCalledOnce();
  act(() => root.unmount());
});
