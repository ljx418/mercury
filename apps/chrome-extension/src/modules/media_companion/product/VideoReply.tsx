import { useEffect, useRef, useState } from "react";
import { askMediaOutlineTask, type MediaOutlineTask, type MediaAskResult } from "../../../runtimeClient";
import { formatElapsedVideoTime } from "./mediaTimelineState";

type Turn = { quote: string; question: string; reply?: MediaAskResult; error?: string };

export function useVideoReply(task: MediaOutlineTask | null, session: string | null) {
  const scope = task && JSON.stringify([session, task.sourceIdentity, task.taskId, task.revision, task.currentOutlineId]);
  const [thread, setThread] = useState<{scope:string; quote:string; draft:string; turns:Turn[]}>();
  const active = thread?.scope === scope ? thread : undefined;
  const epoch = useRef(0);
  function reset() {
    epoch.current++;
    setThread(undefined);
  }
  useEffect(() => {
    reset();
    return () => { epoch.current++; };
  }, [scope]);
  function begin(quote: string) {
    if (scope) setThread({scope, quote, draft:active?.draft ?? "", turns:active?.turns ?? []});
  }
  function cancel() {
    if (active) setThread({...active, quote:"", draft:""});
  }
  async function send() {
    if (!task || !active?.quote || !active.draft.trim()) return;
    const question = active.draft.trim();
    const turn: Turn = {quote:active.quote, question};
    const serial = ++epoch.current;
    setThread({...active,draft:"",turns:[...active.turns,turn]});
    let completed: Turn;
    try {
      const result = await askMediaOutlineTask(task.taskId, task.revision, question);
      if (result.taskId !== task.taskId || result.taskRevision !== task.revision) throw Error();
      completed = {...turn, reply:result};
    } catch {
      completed = {...turn,error:"未能读取当前视频的回答。请确认视频和本机连接后再提问。"};
    }
    if (epoch.current === serial) setThread(t => t && ({...t,turns:[...active.turns,completed]}));
  }
  return {
    reset, begin, cancel, send, quote:active?.quote, draft:active?.draft ?? "",
    edit:(draft:string) => { if (active) setThread({...active,draft}); },
    turns:active?.turns
  };
}

export function QuotedVideo({text, onCancel}:{text:string;onCancel:()=>void}) {
  return <div className="video-quote">
    <span><strong>引用视频简报</strong>{text}</span>
    <button type="button" aria-label="取消引用" onClick={onCancel}>×</button>
  </div>;
}

export function VideoTurns({turns}:{turns?:Turn[]}) {
  return turns?.map(({quote,question,reply,error},index) => <div className="video-thread" key={index}>
    <div className="video-question"><small>视频简报 · {quote}</small>{question}</div>
    <div className="video-answer">{error ?? (!reply ? "正在查找视频依据…" :
      reply.status === "blocked" ? "当前视频暂不能回答这个问题。" :
      reply.status === "insufficient_evidence" ? "当前视频中没有足够的证据。" :
      reply.answerBlocks?.length ? reply.answerBlocks.map((b,i) => <p key={i}>
        <time>{formatElapsedVideoTime(b.timestampMs)}</time> {b.text}</p>) : reply.answer)}</div>
  </div>);
}
