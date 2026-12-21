/**
 * UX006 — the VIDEO KNOWLEDGE derivation of a comprehension projection.
 *
 * This module is PURE and DETERMINISTIC: it reads one Runtime projection and
 * returns a view over it.  It never invents a chapter, a claim, a relation, a
 * number or an evidence id, and it never rewrites a sentence: every string it
 * returns is copied literally from the projection.
 *
 * It returns null when the projection is NOT grounded, or when the task and
 * the outline do not describe the SAME task revision.
 */

import { evidenceContext } from "./evidenceContext";
import type { MediaComprehensionViewProjection as MediaComprehensionProjection } from "./ComprehensionViews";

type ProjectionEvidence = MediaComprehensionProjection["evidenceCatalog"][number];
type ProjectionChapter = MediaComprehensionProjection["outline"]["chapters"][number];

/** One evidence unit: the raw provenance plus its numbers, never rewritten. */
export type VideoKnowledgeUnit = {
  evidenceId: string;
  taskId: string;
  kind: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  contentSha256: string;
  relativeArtifactRef: string;
  thumbnailAvailable: boolean;
  excerpt: string;
};

/** One claim: exactly one valid cited chapter of the outline. */
export type VideoKnowledgeClaim = {
  id: string;
  title: string;
  thesis: string;
  points: string[];
  evidenceIds: string[];
  note: string;
  relation: string;
  startMs: number;
  data: string[];
};

/** One explicit relation between two ADJACENT valid chapters. */
export type VideoKnowledgeLink = {
  from: string;
  to: string;
  label: string;
  evidenceIds: string[];
};

export type VideoKnowledge = {
  arguments: { id: string; text: string; evidenceIds: string[]; chapterIds: string[] }[];
  source: { identity: string; revision: number; outlineId: string };
  overview: string;
  inquiry: ReturnType<typeof deriveInquiry>;
  units: VideoKnowledgeUnit[];
  claims: VideoKnowledgeClaim[];
  links: VideoKnowledgeLink[];
};

/** A relation value that is stated by the Runtime itself. */
const KNOWN_RELATIONS = new Set([
  "opening",
  "continuation",
  "contrast",
  "cause_effect",
  "example",
  "conclusion"
]);

/** Used only when the Runtime states a relation this module does not know. */
const NEUTRAL_RELATION_LABEL = "related";

const UNIT_PATTERN = /\d[\d,.]*\s*(?:%|％|ms|毫秒|秒钟?|分钟|小时|天|年|月|日|倍|万|亿|元|美元|kg|km|cm|mm|mb|gb|kb|°c|℃|次|个|人|家|款|吨|公里|兆瓦)/i;

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function distinct(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

/**
 * Split a text into sentences WITHOUT touching the text itself: the pieces are
 * literal substrings of the input.  A "." between two digits is a decimal
 * point, never a sentence end.
 */
function splitSentences(text: string): string[] {
  const sentences: string[] = [];
  let current = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const previous = index > 0 ? text[index - 1] : "";
    const next = index + 1 < text.length ? text[index + 1] : "";
    const decimalPoint = char === "." && /\d/.test(previous) && /\d/.test(next);
    if (char === "\n" || char === "\r") {
      if (current.trim()) sentences.push(current.trim());
      current = "";
      continue;
    }
    current += char;
    if (!decimalPoint && (char === "。" || char === "！" || char === "？" || char === "!" || char === "?" || char === ".")) {
      if (current.trim()) sentences.push(current.trim());
      current = "";
    }
  }
  if (current.trim()) sentences.push(current.trim());
  return sentences;
}

/** Every sentence that carries a number AND a unit, copied literally. */
function quantitativeSentences(texts: readonly string[]): string[] {
  const sentences: string[] = [];
  for (const text of texts) {
    if (!isNonEmptyText(text)) continue;
    for (const sentence of splitSentences(text)) {
      if (UNIT_PATTERN.test(sentence)) sentences.push(sentence);
    }
  }
  return distinct(sentences);
}

/** True when the projection may be read as grounded derived text. */
function isGrounded(projection: MediaComprehensionProjection): boolean {
  const authorization = projection.authorization;
  if (!authorization) return false;
  if (authorization.groundedTextCloudStatus !== "granted") return false;
  if (authorization.rawMediaUploadCount !== 0) return false;
  return projection.quality?.mode === "grounded_model";
}

/** True when the outline describes the SAME task and revision as the task. */
function isTaskOutlineConsistent(projection: MediaComprehensionProjection): boolean {
  const task = projection.task;
  const outline = projection.outline;
  if (!task || !outline || !isNonEmptyText(task.sourceIdentity) || !Number.isSafeInteger(task.taskRevision)) return false;
  if (!isNonEmptyText(task.taskId) || !isNonEmptyText(outline.taskId)) return false;
  if (outline.taskId !== task.taskId) return false;
  if (!isFiniteNumber(outline.taskRevision) || outline.taskRevision !== task.taskRevision) return false;
  return isNonEmptyText(outline.outlineId) && outline.outlineId === task.outlineId;
}

function toUnit(evidence: ProjectionEvidence): VideoKnowledgeUnit | null {
  if (!evidence || !isNonEmptyText(evidence.evidenceId)) return null;
  if (!isNonEmptyText(evidence.taskId)) return null;
  if (!isFiniteNumber(evidence.timestampStartMs) || !isFiniteNumber(evidence.timestampEndMs)) return null;
  if (evidence.timestampEndMs < evidence.timestampStartMs) return null;
  return {
    evidenceId: evidence.evidenceId,
    taskId: evidence.taskId,
    kind: typeof evidence.kind === "string" ? evidence.kind : "",
    startMs: evidence.timestampStartMs,
    endMs: evidence.timestampEndMs,
    durationMs: evidence.timestampEndMs - evidence.timestampStartMs,
    contentSha256: typeof evidence.contentSha256 === "string" ? evidence.contentSha256 : "",
    relativeArtifactRef: typeof evidence.relativeArtifactRef === "string" ? evidence.relativeArtifactRef : "",
    thumbnailAvailable: evidence.thumbnailAvailable === true,
    excerpt: typeof evidence.excerpt === "string" ? evidence.excerpt : ""
  };
}

function classifyExcerpt(unit: VideoKnowledgeUnit) {
  const text = unit.kind === "frame" ? "" : unit.excerpt;
  const context = evidenceContext(text);
  const cues: string[] = [];
  const stance = {rebuttal:"否定或质疑", attributed:"引述", uncertain:"不确定", question:"设问", neutral:""}[context.stance];
  if (stance) cues.push(stance);
  if (/前提|仅当|除非|取决于|仅限|如果|只有|局限|并不意味着/.test(text)) cues.push("条件与限制");
  if (/例如|比如|举例|以.{1,15}为例|案例/.test(text)) cues.push("案例");
  if (/相比|相较|不同于|反之|另一方面|对比/.test(text)) cues.push("对照");
  if (/相关|同步|伴随|同时出现/.test(text)) cues.push("共变线索");
  if (/导致|造成|之所以|因为|从而/.test(text)) cues.push("因果措辞");
  if (context.data.length) cues.push("数据");
  return { ...context, cues, id:unit.evidenceId, text, kind:unit.kind, startMs:unit.startMs };
}

function deriveInquiry(units: VideoKnowledgeUnit[], claims: VideoKnowledgeClaim[]) {
  const passages = units.map(classifyExcerpt).sort((a,b) => a.startMs - b.startMs);
  const byId = new Map(passages.map(p => [p.id,p]));
  const questions = passages.flatMap(p => {
    if (p.kind === "vision_caption") return [];
    const text = p.text.match(/[^。！？?!\n]{4,}[?？]/u)?.[0];
    return text && text.length <= 120 ? [{text,id:p.id}] : [];
  });
  // An objection may be outside the citations selected by the summary. Keep
  // the distinction between time-local context and direct support.
  const chapters = claims.map(c => {
    const direct = c.evidenceIds.flatMap(id => byId.get(id) ?? []);
    const contrast = direct.some(p => p.stance === "rebuttal");
    const research = contrast ? "被质疑的说法有一手出处吗？"
      : c.relation === "cause_effect" ? "材料解释了作用机制，还是只给出了先后顺序？"
      : direct.some(p => p.data.length) ? "这些数字的时间和统计口径可以直接比较吗？"
      : "换一个对象或前提，这个结论还成立吗？";
    return {id:c.id, direct, contrast, research};
  });
  const names = new Map<string, string[]>();
  for (const p of passages) for (const name of p.entities) {
    const ids = names.get(name) ?? [];
    ids.push(p.id);
    names.set(name, ids);
  }
  const places = Array.from(names, ([name, ids]) => ({name, ids})).filter(p => p.ids.length > 1
    || [...names.keys()].some(other => other !== p.name && other.slice(0, -1) === p.name.slice(0,-1)));
  const prior = new Map<string, {id:string; sentence:string; disputed:boolean}>();
  const comparisons = new Map<string, {id:string; sentence:string}[]>();
  for (const p of passages) for (const d of p.data) {
    if (!/元|币|亿|万|%|％|倍|百分点/.test(d.unit)) continue;
    // Match numeric mentions for comparison only. Never propagate missing currency.
    const key = d.value + d.unit.replace(/^([万亿])人民币$/, "$1");
    const first = prior.get(key);
    const current = {id:p.id, sentence:d.sentence, disputed:evidenceContext(d.sentence).stance === "rebuttal"};
    if (!first) prior.set(key, current);
    else if (first.sentence !== current.sentence && first.disputed !== current.disputed && !comparisons.has(key))
      comparisons.set(key, [first, current]);
  }
  places.sort((a,b) => b.ids.length - a.ids.length);
  return { passages, questions, chapters, places, comparisons: Array.from(comparisons) };
}

function toClaim(
  chapter: ProjectionChapter,
  citedEvidenceIds: string[],
  excerptsById: ReadonlyMap<string, string>
): VideoKnowledgeClaim {
  const points = (Array.isArray(chapter.keyPoints) ? chapter.keyPoints : []).filter(isNonEmptyText);
  const note = isNonEmptyText(chapter.evidenceNote) ? chapter.evidenceNote : "";
  const excerpts = citedEvidenceIds.map((id) => excerptsById.get(id) ?? "");
  return {
    id: chapter.chapterId,
    title: chapter.title,
    thesis: chapter.thesis,
    points,
    evidenceIds: citedEvidenceIds,
    note,
    // "" means: the Runtime stated no relation. Nothing is inferred.
    relation: isNonEmptyText(chapter.relationToPrevious) ? chapter.relationToPrevious : "",
    startMs: chapter.startMs,
    data: quantitativeSentences([chapter.title, chapter.thesis, ...points, note, ...excerpts])
  };
}

/**
 * Derive the knowledge view of one comprehension projection.
 *
 * Returns null when the projection is not grounded, or when the outline does
 * not belong to the same task and revision as the task block.
 */
export function deriveKnowledge(projection: MediaComprehensionProjection): VideoKnowledge | null {
  if (!projection || typeof projection !== "object") return null;
  if (!isGrounded(projection)) return null;
  if (!isTaskOutlineConsistent(projection)) return null;

  const taskId = projection.task.taskId;
  const catalog = Array.isArray(projection.evidenceCatalog) ? projection.evidenceCatalog : [];

  const units: VideoKnowledgeUnit[] = [];
  const excerptsById = new Map<string, string>();
  for (const evidence of catalog) {
    if (!evidence || evidence.taskId !== taskId) continue;
    const unit = toUnit(evidence);
    if (!unit) continue;
    if (excerptsById.has(unit.evidenceId)) return null;
    excerptsById.set(unit.evidenceId, unit.kind === "frame" ? "" : unit.excerpt);
    units.push(unit);
  }

  const chapters = (Array.isArray(projection.outline.chapters) ? projection.outline.chapters : [])
    .map((chapter, index) => ({ chapter, index }))
    .filter((entry) => Boolean(entry.chapter))
    .sort((left, right) => {
      const leftOrder = isFiniteNumber(left.chapter.order) ? left.chapter.order : left.index;
      const rightOrder = isFiniteNumber(right.chapter.order) ? right.chapter.order : right.index;
      return leftOrder === rightOrder ? left.index - right.index : leftOrder - rightOrder;
    })
    .map((entry) => entry.chapter);

  const claims: VideoKnowledgeClaim[] = [];
  const claimByChapterId = new Map<string, VideoKnowledgeClaim>();
  const orderedChapters: Array<{ chapter: ProjectionChapter; claim: VideoKnowledgeClaim | null }> = [];

  for (const chapter of chapters) {
    const chapterId = isNonEmptyText(chapter.chapterId) ? chapter.chapterId : "";
    const rawIds = Array.isArray(chapter.evidenceIds) ? chapter.evidenceIds : [];
    const cited = distinct(rawIds.filter((id) => typeof id === "string" && excerptsById.has(id)));
    const valid = Boolean(chapterId)
      && isNonEmptyText(chapter.title)
      && isNonEmptyText(chapter.thesis)
      && isFiniteNumber(chapter.startMs)
      && cited.length > 0
      && !claimByChapterId.has(chapterId);
    if (!valid) {
      orderedChapters.push({ chapter, claim: null });
      continue;
    }
    const claim = toClaim(chapter, cited, excerptsById);
    claimByChapterId.set(chapterId, claim);
    claims.push(claim);
    orderedChapters.push({ chapter, claim });
  }

  const links: VideoKnowledgeLink[] = [];
  for (let index = 1; index < orderedChapters.length; index += 1) {
    const previous = orderedChapters[index - 1];
    const current = orderedChapters[index];
    // Strictly adjacent AND both valid: an invalid chapter between them breaks
    // the adjacency, so no link is produced.
    if (!previous.claim || !current.claim) continue;
    const relation = current.chapter.relationToPrevious;
    if (!isNonEmptyText(relation)) continue;
    links.push({
      from: previous.claim.id,
      to: current.claim.id,
      label: KNOWN_RELATIONS.has(relation) ? relation : NEUTRAL_RELATION_LABEL,
      evidenceIds: distinct([...previous.claim.evidenceIds, ...current.claim.evidenceIds])
    });
  }

  const citedArguments = (projection.grounded?.claims ?? []).flatMap(({claimId, text, evidenceIds}) => {
    if (!isNonEmptyText(claimId) || !isNonEmptyText(text) || !Array.isArray(evidenceIds)
      || !evidenceIds.length || !evidenceIds.every(id => excerptsById.has(id))) return [];
    const chapterIds = claims.filter(c => c.evidenceIds.some(id => evidenceIds.includes(id))).map(c => c.id);
    return [{id: claimId, text, evidenceIds: distinct(evidenceIds), chapterIds}];
  });
  return { units, claims, links, arguments: citedArguments,
    overview: projection.outline.summary,
    source: {identity:projection.task.sourceIdentity, revision:projection.task.taskRevision, outlineId:projection.outline.outlineId},
    inquiry: deriveInquiry(units,claims) };
}
