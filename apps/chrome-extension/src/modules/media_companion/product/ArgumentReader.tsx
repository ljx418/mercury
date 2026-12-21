import { useMemo, useState } from "react";
import type { MediaComprehensionViewProjection as MediaComprehensionProjection } from "./ComprehensionViews";
import { deriveKnowledge } from "./videoKnowledge";
import { ArgumentTrail } from "./ArgumentTrail";
import "./ArgumentReader.css";

export type ArgumentReaderProps = {
  projection: MediaComprehensionProjection;
  /** Jumps to ONE cited evidence; the caller owns navigation. */
  onEvidence: (id: string) => void;
};

type View = "path" | "data";

const RELATION_LABEL: Record<string, string> = {
  opening: "开篇",
  continuation: "承接",
  contrast: "对比",
  cause_effect: "因果主张 · 待核对机制",
  example: "例证",
  conclusion: "结论"
};

const KIND_LABEL: Record<string, string> = {
  transcript: "字幕",
  transcript_segment: "字幕",
  ocr_block: "画面文字",
  vision_caption: "画面描述",
  frame: "帧截图"
};

/** Evidence excerpts are shown as a creative-material pool, never rewritten. */
const MATERIAL_LIMIT = 24;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function relationLabel(relation: string): string {
  // An unmapped relation is shown as published, never translated into a guess.
  return RELATION_LABEL[relation] ?? "关系未判定";
}

function kindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? (kind || "证据");
}

export function ArgumentReader({ projection, onEvidence }: ArgumentReaderProps) {
  const knowledge = useMemo(() => deriveKnowledge(projection), [projection]);
  const [view, setView] = useState<View>("path");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const catalog = useMemo(() => {
    return new Map((knowledge?.units ?? []).map(item => [item.evidenceId, item]));
  }, [knowledge]);

  const claims = knowledge?.claims ?? [];
  const links = knowledge?.links ?? [];
  const active = claims.find((claim) => claim.id === selectedId) ?? claims[0] ?? null;
  const claimById = (id: string) => claims.find((claim) => claim.id === id) ?? null;

  const evidenceChip = (id: string, key: string) => {
    const item = catalog.get(id);
    const label = item
      ? `${kindLabel(str(item.kind))} · ${formatClock(typeof item.startMs === "number" ? item.startMs : 0)}`
      : `证据 ${id.slice(0, 8)}`;
    return (
      <button type="button" key={key} className="argument-reader__evidence" onClick={() => onEvidence(id)}
        title={item ? str(item.excerpt) : id}>
        {label}
      </button>
    );
  };

  const dataItem = (sentence: string, ids: string[]) => {
    const source = ids.map(id => catalog.get(id)).find(unit => unit && unit.kind !== "frame" && unit.excerpt.includes(sentence));
    return <li key={sentence}>
      <span className="argument-reader__origin is-model">{source ? kindLabel(source.kind) : "模型整理 · 待核对"}</span>
      {sentence} {source && evidenceChip(source.evidenceId, sentence)}
    </li>;
  };

  if (!knowledge || !active) {
    return (
      <section className="argument-reader" aria-label="论证路径">
        <p className="argument-reader__empty">当前理解尚未发布可核验的论证路径；此处不补充推测内容。</p>
      </section>
    );
  }

  const points = [...new Set(active.points)].filter(point => point.trim() !== active.thesis.trim());
  const {chapters, questions, places, passages} = knowledge.inquiry;
  const chapter = chapters.find(c => c.id === active.id)!;
  const trail = chapter.direct.filter(p=>p.text).map(p => ({
    ...p, time:formatClock(p.startMs), role:p.cues[0] ?? "其他摘录"
  }));
  const objections = passages.filter(p => p.stance === "rebuttal");
  const outgoing = links.filter((link) => link.from === active.id);
  const incoming = links.filter((link) => link.to === active.id);
  const dataClaims = claims.filter((claim) => claim.data.length > 0);
  const dataCount = dataClaims.reduce((sum, claim) => sum + claim.data.length, 0);
  const materialIds = Array.from(new Set(claims.flatMap((claim) => claim.evidenceIds)));
  const shownIds = materialIds.slice(0, MATERIAL_LIMIT);

  return (
    <section className="argument-reader" aria-label="论证路径与数据素材">
      <header className="argument-reader__head">
        <div className="argument-reader__tabs" role="group" aria-label="视图切换">
          <button type="button" className="argument-reader__tab" aria-pressed={view === "path"} onClick={() => setView("path")}>
            论证路径
          </button>
          <button type="button" className="argument-reader__tab" aria-pressed={view === "data"} onClick={() => setView("data")}>
            数据与创作素材
          </button>
        </div>
        <p className="argument-reader__meta">
          {claims.length} 个论点 · {links.length} 条关联 · {materialIds.length} 条引用证据
        </p>
      </header>

      {view === "path" ? (
        <div className="argument-reader__path">
          <nav className="argument-reader__rail" aria-label="论点列表">
            {claims.map((claim, index) => (
              <button type="button" key={claim.id}
                className={`argument-reader__node${claim.id === active.id ? " is-active" : ""}`}
                aria-current={claim.id === active.id ? "true" : undefined}
                onClick={() => setSelectedId(claim.id)}>
                <span className="argument-reader__node-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="argument-reader__node-title">{claim.title}</span>
                <span className="argument-reader__node-meta">
                  {formatClock(claim.startMs)}
                  {claim.relation ? ` · ${relationLabel(claim.relation)}` : ""}
                  {claim.data.length ? ` · ${claim.data.length} 条数据` : ""}
                </span>
              </button>
            ))}
          </nav>

          <article className="argument-reader__detail" aria-live="polite">
            <h3 className="argument-reader__title">{active.title}</h3>
            <p className="argument-reader__thesis">
              <span className="argument-reader__origin is-model">模型整理</span>
              {active.thesis}
            </p>
            {chapter.contrast && <p className="argument-reader__note">引用中有否定表述。请区分被引用的说法与作者的判断。</p>}
            {active.relation === "cause_effect" && <p className="argument-reader__note">章节标为因果主张，不代表已证明因果。请核对机制和适用条件。</p>}
            {trail.length > 0 && <ArgumentTrail key={active.id} items={trail} onEvidence={onEvidence} />}
            {points.length > 0 && (
              <ul className="argument-reader__points">
                {points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            )}
            {knowledge.arguments.filter(a => a.chapterIds.length > 1 && a.chapterIds.includes(active.id)).map(a => (
              <div key={a.id} className="argument-reader__links">
                <h4>跨章观点 · 模型归纳</h4>
                <p>{a.text}</p>
                <details><summary>核对 {a.evidenceIds.length} 条依据</summary>
                  <div className="argument-reader__chips">{a.evidenceIds.map(id => evidenceChip(id, id))}</div>
                </details>
                {a.chapterIds.filter(id => id !== active.id).map(id => (
                  <button key={id} type="button" className="argument-reader__link-target" onClick={() => setSelectedId(id)}>
                    共同引用 · {claimById(id)?.title}
                  </button>
                ))}
              </div>
            ))}
            {active.relation ? (
              <p className="argument-reader__relation">章节作用：{relationLabel(active.relation)}</p>
            ) : null}
            {active.note ? (
              <p className="argument-reader__note">
                <span className="argument-reader__origin is-model">模型校核</span>
                {active.note}
              </p>
            ) : null}

            {active.data.length > 0 && (
              <div className="argument-reader__data">
                <h4>数据线索</h4>
                <ul>
                  {active.data.map(sentence => dataItem(sentence, active.evidenceIds))}
                </ul>
              </div>
            )}

            {(outgoing.length > 0 || incoming.length > 0) && (
              <div className="argument-reader__links">
                <h4>关联章节</h4>
                {incoming.map((link) => {
                  const target = claimById(link.from);
                  return target ? (
                    <div className="argument-reader__link" key={`in-${link.from}-${link.to}-${link.label}`}>
                      <span className="argument-reader__link-dir">承接自</span>
                      <button type="button" className="argument-reader__link-target" onClick={() => setSelectedId(target.id)}>
                        {target.title}
                      </button>
                      {link.label ? <span className="argument-reader__link-label">{relationLabel(link.label)}</span> : null}
                      <details><summary>两章引用</summary>{link.evidenceIds.map((id) => evidenceChip(id, `in-${link.from}-${id}`))}</details>
                    </div>
                  ) : null;
                })}
                {outgoing.map((link) => {
                  const target = claimById(link.to);
                  return target ? (
                    <div className="argument-reader__link" key={`out-${link.from}-${link.to}-${link.label}`}>
                      <span className="argument-reader__link-dir">推进到</span>
                      <button type="button" className="argument-reader__link-target" onClick={() => setSelectedId(target.id)}>
                        {target.title}
                      </button>
                      {link.label ? <span className="argument-reader__link-label">{relationLabel(link.label)}</span> : null}
                      <details><summary>两章引用</summary>{link.evidenceIds.map((id) => evidenceChip(id, `out-${link.to}-${id}`))}</details>
                    </div>
                  ) : null;
                })}
              </div>
            )}

            {active.evidenceIds.length > 0 && (
              <div className="argument-reader__cites">
                <h4>引用证据</h4>
                <div className="argument-reader__chips">
                  {active.evidenceIds.map((id) => evidenceChip(id, `cite-${id}`))}
                </div>
              </div>
            )}
          </article>
        </div>
      ) : (
        <div className="argument-reader__materials">
          <section className="argument-reader__block">
            <h3>数据与口径</h3>
            {knowledge.inquiry.comparisons.map(([amount, pair]) => <details key={amount}>
              <summary>{amount} · 原话对照</summary>
              <p>数值相同，币种和口径未必相同，请核对否定表述针对的对象。</p>
              {pair.map((row,i) => <p key={i}>{row.sentence} {evidenceChip(row.id,row.id)}</p>)}
            </details>)}
            <details>
              <summary>核对数值 · 摘录中的时间与比较词</summary>
              {passages.filter(p=>p.data.length).map(p=><div key={p.id} className="argument-reader__data-group">
                <strong>{p.cues.join(" · ")}</strong> {evidenceChip(p.id,p.id)}
                {Array.from(new Set(p.data.map(d=>d.sentence))).map(sentence=><p key={sentence}>
                  <b>{p.data.filter(d=>d.sentence===sentence).map(d=>[d.period,d.comparison,d.value+d.unit].filter(Boolean).join(" ")).join(" / ")}</b>
                  <br/>{sentence}</p>)}
              </div>)}
            </details>
            {dataClaims.length === 0 ? (
              <p className="argument-reader__empty">已发布理解中没有可引用的数据表述；此处不推断数字。</p>
            ) : (
              <>
                <p className="argument-reader__meta">共 {dataCount} 条数据线索，来自 {dataClaims.length} 个论点。</p>
                {dataClaims.map((claim) => (
                  <div className="argument-reader__data-group" key={claim.id}>
                    <button type="button" className="argument-reader__link-target" onClick={() => { setSelectedId(claim.id); setView("path"); }}>
                      {claim.title}
                    </button>
                    <span className="argument-reader__node-meta">{formatClock(claim.startMs)}</span>
                    <ul>
                      {claim.data.map(sentence => dataItem(sentence, claim.evidenceIds))}
                    </ul>
                    <div className="argument-reader__chips">
                      {claim.evidenceIds.map((id) => evidenceChip(id, `data-${claim.id}-${id}`))}
                    </div>
                  </div>
                ))}
              </>
            )}
          </section>

          <section className="argument-reader__block">
            <h3>创作素材</h3>
            {objections.length > 0 && <details><summary>否定与质疑线索 · {objections.length}</summary>
              {objections.map(p=><p key={p.id}>{p.text} {evidenceChip(p.id,p.id)}</p>)}</details>}
            {questions.length > 0 && <details><summary>原材料中的问题 · {questions.length}</summary>
              {questions.map(q=><p key={q.id}>{q.text} {evidenceChip(q.id,q.id)}</p>)}</details>}
            {places.length > 0 && <details><summary>地名候选 · 按原名区分</summary>
              {places.map(p=><div key={p.name}><strong>{p.name}</strong>
                <div className="argument-reader__chips">{p.ids.map(id=>evidenceChip(id,id))}</div></div>)}</details>}
            <details><summary>案例线索</summary>
              {passages.filter(p=>p.cues.includes("案例")).map(p=><p key={p.id}>{p.text} {evidenceChip(p.id,p.id)}</p>)}
              {!passages.some(p=>p.cues.includes("案例")) && <p>摘录中未识别到明确的举例措辞。</p>}
            </details>
            <details>
              <summary>选题提纲 · 按章节核对</summary>
              <ol>{claims.map(c => <li key={c.id}>
                <button type="button" className="argument-reader__link-target" onClick={() => { setSelectedId(c.id); setView("path"); }}>
                  {formatClock(c.startMs)} · {c.title}
                </button>
                <p>{c.thesis}</p>
                <p className="argument-reader__note">研究建议 · {chapters.find(ch => ch.id === c.id)?.research}</p>
                <div className="argument-reader__chips">{c.evidenceIds.map(id => evidenceChip(id, id))}</div>
              </li>)}</ol>
            </details>
            {shownIds.length === 0 ? (
              <p className="argument-reader__empty">当前论点没有引用证据摘录。</p>
            ) : (
              <>
                <p className="argument-reader__meta">
                  引用证据摘录 {shownIds.length}/{materialIds.length} 条{materialIds.length > MATERIAL_LIMIT ? `（仅显示前 ${MATERIAL_LIMIT} 条）` : ""}
                </p>
                <ul className="argument-reader__excerpts">
                  {shownIds.map((id) => {
                    const item = catalog.get(id);
                    return (
                      <li key={id}>
                        <span className="argument-reader__origin is-source">{item ? kindLabel(item.kind) : "未归属"}</span>
                        <span className="argument-reader__excerpt-text">{item ? str(item.excerpt) || "（该证据没有可用摘录）" : "（证据不在当前目录中）"}</span>
                        {evidenceChip(id, `material-${id}`)}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
