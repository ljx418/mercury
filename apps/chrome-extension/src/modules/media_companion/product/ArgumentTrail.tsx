import { useMemo, useState } from "react";
import "./ArgumentTrail.css";

export type ArgumentTrailItem = {
  id: string;
  role: string;
  text: string;
  kind: string;
  time: string;
};

export type ArgumentTrailProps = {
  /** Direct evidence items of the selected chapter, in published order. */
  items: Array<ArgumentTrailItem>;
  /** Jumps to ONE cited evidence; the caller owns navigation. */
  onEvidence: (id: string) => void;
};

/** Raw cue kinds: shown as direct excerpts, never as verified truth. */
const RAW_KIND_LABEL: Record<string, string> = {
  transcript: "字幕",
  transcript_segment: "字幕",
  ocr_block: "画面文字",
  vision_caption: "画面描述",
  frame: "帧截图"
};

const LONG_TEXT_LIMIT = 88;

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function roleOf(item: ArgumentTrailItem): string {
  const role = str(item?.role).trim();
  return role === "" ? "未标注角色" : role;
}

function timeOf(item: ArgumentTrailItem): string {
  const time = str(item?.time).trim();
  return time === "" ? "--:--" : time;
}

function textOf(item: ArgumentTrailItem): string {
  const text = str(item?.text).trim();
  return text === "" ? "（该条没有可用文本）" : text;
}

function previewOf(text: string): string {
  return text.length > LONG_TEXT_LIMIT ? `${text.slice(0, LONG_TEXT_LIMIT)}…` : text;
}

export function ArgumentTrail({ items, onEvidence }: ArgumentTrailProps) {
  const list = useMemo(() => (Array.isArray(items) ? items : []), [items]);
  /** Chapter switch resets the filter; a caller key remount does the same. */
  const signature = useMemo(
    () => list.map((item) => `${str(item?.id)}#${roleOf(item)}#${timeOf(item)}`).join("|"),
    [list]
  );
  const [filter, setFilter] = useState<string | null>(null);
  const [seen, setSeen] = useState(signature);
  if (seen !== signature) {
    setSeen(signature);
    setFilter(null);
  }

  const roles = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of list) {
      const role = roleOf(item);
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
    return Array.from(counts, ([role, count]) => ({ role, count }));
  }, [list]);

  const rawTotal = list.filter((item) => RAW_KIND_LABEL[str(item?.kind)] !== undefined).length;
  const visible = filter === null ? list : list.filter((item) => roleOf(item) === filter);

  return (
    <section className="argument-trail" aria-label="章节直接证据线索">
      <header className="argument-trail__head">
        <h3 className="argument-trail__title">直接证据线索</h3>
        <p className="argument-trail__meta">
          {list.length} 条 · 原始线索 {rawTotal} 条 · 模型整理 {list.length - rawTotal} 条
        </p>
      </header>

      {list.length > 0 && (
        <div className="argument-trail__roles" role="group" aria-label="按角色筛选">
          <button type="button" className="argument-trail__role-btn" aria-pressed={filter === null}
            onClick={() => setFilter(null)}>
            全部 {list.length}
          </button>
          {roles.map((entry) => (
            <button type="button" key={entry.role} className="argument-trail__role-btn"
              aria-pressed={filter === entry.role} onClick={() => setFilter(entry.role)}>
              {entry.role} {entry.count}
            </button>
          ))}
        </div>
      )}

      {list.length > 0 && (
        <p className="argument-trail__legend">
          原始线索为直接摘录；模型整理仅为归纳，此处不作真值判定。
        </p>
      )}

      {visible.length === 0 ? (
        <p className="argument-trail__empty">
          {list.length === 0
            ? "本章节暂无直接证据线索；此处不补充推测内容。"
            : "该角色下没有线索；可切换回「全部」。"}
        </p>
      ) : (
        <ul className="argument-trail__list">
          {visible.map((item, index) => {
            const id = str(item?.id);
            const rawLabel = RAW_KIND_LABEL[str(item?.kind)];
            const text = textOf(item);
            const isLong = text.length > LONG_TEXT_LIMIT;
            return (
              <li className="argument-trail__item" key={`${id}::${index}`}>
                <button type="button" className="argument-trail__time"
                  aria-label={`查看 ${timeOf(item)} 的证据`} title="查看该条证据"
                  onClick={() => onEvidence(id)}>
                  {timeOf(item)}
                </button>
                <span className="argument-trail__role">{roleOf(item)}</span>
                <span className={`argument-trail__origin${rawLabel ? " is-raw" : " is-model"}`}>
                  {rawLabel ? `原始线索 · ${rawLabel}` : "模型整理 · 待核对"}
                </span>
                {isLong ? (
                  <details className="argument-trail__text">
                    <summary>
                      <span className="argument-trail__preview">{previewOf(text)}</span>
                      <span className="argument-trail__more">展开全文</span>
                    </summary>
                    <p className="argument-trail__full">{text}</p>
                  </details>
                ) : (
                  <p className="argument-trail__text">{text}</p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
