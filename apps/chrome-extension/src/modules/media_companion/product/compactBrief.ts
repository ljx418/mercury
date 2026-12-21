/**
 * The compact brief projection.
 *
 * `compactBrief` turns a raw media summary into ONE short Chinese paragraph
 * that can be shown in a dense list. It is strictly EXTRACTIVE:
 *
 * - it never adds, paraphrases or infers a word that is not in the input;
 * - it only REMOVES noise (markdown headings, list markers, speaker labels,
 *   subtitle/SRT cue lines, timestamps, leading ASR fillers, non-speech sound
 *   tags) and only ever slices at a sentence, clause or token boundary;
 * - it never strips a qualification ("约", "可能", "尚未" …) or a number with
 *   its unit: when the cap forces a cut, a protected span is dropped WHOLE
 *   instead of being split;
 * - the result is a single paragraph (no line breaks) capped at about 100
 *   characters; a truncated brief ends with a single ellipsis.
 *
 * An input without any meaningful content yields an empty string rather than
 * an invented sentence.
 */

/** The output cap, in characters, including the trailing ellipsis. */
const MAX_LENGTH = 100;
/** The single-character ellipsis appended when the brief is truncated. */
const ELLIPSIS = "…";
/** A sentence shorter than this is treated as a label, not as content. */
const MIN_MEANINGFUL_CHARS = 8;
/** Never truncate a sentence down to a stub shorter than this. */
const MIN_TRUNCATION_CHARS = 20;

/** Clause boundaries a truncated brief may end on. */
const CLAUSE_BOUNDARIES = new Set(["，", "、", "；", "：", ",", ";", ":"]);

/** Common CJK measure units that must never be separated from their number. */
const UNIT_CHARS = "年月日时分钟秒万亿天周倍元角米厘公里克斤吨度帧页条个位次家小千瓦瓦伏安赫兹";

/** A number together with its (optional) unit — never split by a cut. */
const MEASURE_PATTERN = new RegExp(
  "\\d+(?:[.,]\\d+)?\\s*(?:%|‰|℃|°)?(?:[A-Za-z]+(?:/[A-Za-z]+)?)?\\s*[" + UNIT_CHARS + "]{0,2}",
  "g"
);

/** Qualifications and hedges — never split by a cut. */
const QUALIFIER_PATTERN =
  /(?:大约|大概|可能|也许|似乎|尚未|尚不|尚无|不确定|未验证|未确认|仅供参考|左右|至少|最多|不超过|不低于|不高于|如果|除非|但是|不过|然而|前提是|仅限|只有|待验证|需进一步|约)/g;

/** Subtitle / SRT noise lines that carry no summary content at all. */
const SRT_NOISE_LINE = /^(?:\d+|\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)$/;

/** A leading ASR filler, optionally followed by a pause mark. */
const LEADING_FILLER =
  /^(?:嗯+|呃+|额+(?=[，,、\s])|啊+|哦+|唔+|那个|就是说|然后呢|所以说|对吧|你知道吗|怎么说呢)\s*[，,、]?\s*/;

/** A speaker label at the start of a line. */
const SPEAKER_LABEL =
  /^(?:说话人\s*\d+|speaker\s*\d+|主持人|嘉宾|主讲人|提问者?|回答者?|Q|A)\s*[:：]\s*/i;

/** A bracketed timestamp such as `[00:01:23]` or `（01:02）`. */
const BRACKETED_TIMESTAMP =
  /[\[【(（]\s*\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*[\]】)）]/g;

/** A timestamp at the very start of a line. */
const LEADING_TIMESTAMP = /^\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s*/;

/** A bracketed non-speech sound tag such as `（音乐）` or `[applause]`. */
const NON_SPEECH_TAG =
  /[\[【(（][^\]】)）]{0,12}(?:音乐|笑声|掌声|噪音|静音|咳嗽|听不清|无法辨认|无法识别|未识别|inaudible|music|applause|laughter|noise|silence)[\]】)）]/gi;

/** The number of letter/digit characters, i.e. the real content length. */
function contentLength(text: string): number {
  const matched = text.match(/[\p{L}\p{N}]/gu);
  return matched === null ? 0 : matched.length;
}

/** Whether a line is a heading / label rather than summary content. */
function isHeading(raw: string): boolean {
  const text = raw.trim();
  if (text.length === 0) return true;
  if (/^#{1,6}\s*\S/.test(text)) return true;
  if (/^\*\*[^*]{1,40}\*\*$/.test(text)) return true;
  if (/^【[^】]{1,40}】$/.test(text)) return true;
  if (/^《[^》]{1,40}》$/.test(text)) return true;
  if (/[:：]$/.test(text)) return true;
  if (/[。！？；]/.test(text)) return false;
  if (/^第[一二三四五六七八九十百零\d]+[章节部分篇条]\s*\S{0,24}$/.test(text)) return true;
  if (/^[一二三四五六七八九十]+[、.．]\s*\S{0,24}$/.test(text)) return true;
  if (/^\d+[.、．)](?!\d)\s*\S{0,24}$/.test(text)) return true;
  return false;
}

/** Whether a line is subtitle scaffolding (cue number, timing, time only). */
function isSubtitleNoise(raw: string): boolean {
  const text = raw.trim();
  if (text.includes("-->")) return true;
  return SRT_NOISE_LINE.test(text);
}

/** Remove leading ASR fillers, repeatedly but bounded. */
function stripLeadingFillers(line: string): string {
  let current = line;
  for (let index = 0; index < 8; index += 1) {
    const next = current.replace(LEADING_FILLER, "");
    if (next === current) break;
    current = next;
  }
  return current;
}

/** Clean one content line: markers, labels, timestamps and sound tags. */
function cleanLine(raw: string): string {
  let line = raw.replace(/\*\*+/g, "").replace(/^#{1,6}\s*/, "");
  line = line.replace(BRACKETED_TIMESTAMP, " ");
  line = line.replace(LEADING_TIMESTAMP, "");
  line = line.replace(NON_SPEECH_TAG, " ");
  line = line.replace(SPEAKER_LABEL, "");
  line = line.replace(/^[-*•·]\s+/, "");
  line = stripLeadingFillers(line);
  return line.replace(/\s{2,}/g, " ").trim();
}

/** Drop headings and subtitle scaffolding and flatten to one paragraph. */
function normalizeSummary(summary: string): string {
  const kept: string[] = [];
  for (const raw of summary.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (line.length === 0) continue;
    if (isSubtitleNoise(line)) continue;
    if (isHeading(line)) continue;
    const cleaned = cleanLine(line);
    if (cleaned.length === 0) continue;
    kept.push(cleaned);
  }
  let text = kept.join(" ");
  text = text.replace(/\s*([，。！？；：、])\s*/g, "$1");
  text = text.replace(/([，。！？；：、])\1+/g, "$1");
  text = text.replace(/([,!?;:])\1+/g, "$1");
  return text.replace(/ {2,}/g, " ").trim();
}

/** Pick the first meaningful sentence, falling back to the first sentence. */
function pickFirstMeaningfulSentence(text: string): string {
  const sentences = text
    .split(/(?<=[。！？；!?;])/u)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
  let fallback = "";
  for (const raw of sentences) {
    const sentence = stripLeadingFillers(raw.replace(/^[-*•·]\s+/, ""))
      .replace(/^[，、；：,;:]+\s*/, "")
      .trim();
    if (sentence.length === 0) continue;
    if (fallback.length === 0) fallback = sentence;
    if (isHeading(sentence)) continue;
    if (contentLength(sentence) < MIN_MEANINGFUL_CHARS) continue;
    return sentence;
  }
  return fallback;
}

/** Collect the spans a cut may never land inside. */
function protectedSpans(text: string): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  for (const pattern of [QUALIFIER_PATTERN, MEASURE_PATTERN]) {
    const regexp = new RegExp(pattern.source, "g");
    let match = regexp.exec(text);
    while (match !== null) {
      if (match[0].length === 0) {
        regexp.lastIndex += 1;
      } else {
        spans.push({ start: match.index, end: match.index + match[0].length });
      }
      match = regexp.exec(text);
    }
  }
  return spans;
}

/** Move a cut out of any protected span, dropping that span whole. */
function moveCutOutOfProtectedSpans(text: string, cut: number): number {
  const spans = protectedSpans(text);
  let index = cut;
  let moved = true;
  let guard = 0;
  while (moved && guard < 32) {
    moved = false;
    guard += 1;
    for (const span of spans) {
      if (span.start < index && index < span.end) {
        index = span.start;
        moved = true;
      }
    }
  }
  return index;
}

/** Cap a sentence at the limit, preferring a clause boundary, with ellipsis. */
function truncateSentence(sentence: string): string {
  if (sentence.length <= MAX_LENGTH) return sentence;
  let cut = MAX_LENGTH - ELLIPSIS.length;
  for (let index = cut - 1; index >= MIN_TRUNCATION_CHARS; index -= 1) {
    const char = sentence.charAt(index);
    if (CLAUSE_BOUNDARIES.has(char)) {
      cut = index + 1;
      break;
    }
  }
  cut = moveCutOutOfProtectedSpans(sentence, cut);
  if (/[\uD800-\uDBFF]/.test(sentence[cut - 1])) cut--;
  const head = sentence.slice(0, cut).replace(/[\s，、；：,;:。！？!?]+$/u, "");
  if (head.length === 0) return "";
  return head + ELLIPSIS;
}

/** The cap of an unpunctuated, space-delimited transcript brief. */
const TRANSCRIPT_MAX_LENGTH = 88;
/** The shortest acceptable phrase cut for such a transcript. */
const TRANSCRIPT_MIN_LENGTH = 60;
/** Any sentence or clause punctuation; its absence marks a raw transcript. */
const ANY_PUNCTUATION = /[，。！？；：、,.;:!?…]/;

/**
 * Cut an unpunctuated, space-delimited transcript at a whole phrase.
 *
 * A raw ASR transcript carries no sentence or clause punctuation, so the
 * ordinary truncation would end mid-word. Here the cut lands on the LAST
 * space boundary that still fits the cap, never inside a protected span (a
 * number with its unit or a qualification), and no ellipsis is appended:
 * the result is a complete phrase sequence, not a broken word.
 *
 * @returns The cut paragraph, or null when this path does not apply.
 */
function cutTranscriptAtPhrase(sentence: string): string | null {
  if (ANY_PUNCTUATION.test(sentence)) return null;
  if (sentence.length <= TRANSCRIPT_MAX_LENGTH) return null;
  if (!sentence.includes(" ")) return null;
  const spans = protectedSpans(sentence);
  let cut = -1;
  for (let index = 0; index <= TRANSCRIPT_MAX_LENGTH && index < sentence.length; index += 1) {
    if (sentence.charAt(index) !== " ") continue;
    const insideProtected = spans.some((span) => span.start < index && index < span.end);
    if (insideProtected) continue;
    cut = index;
  }
  if (cut < MIN_TRUNCATION_CHARS) return null;
  const head = sentence.slice(0, cut).trim();
  if (head.length === 0) return null;
  if (cut < TRANSCRIPT_MIN_LENGTH && contentLength(head) < MIN_TRUNCATION_CHARS) return null;
  return head;
}

/**
 * Build the compact brief of a media summary.
 *
 * @param summary The raw summary text (markdown, subtitle or plain prose).
 * @returns One extractive paragraph capped at about 100 characters, or an
 *   empty string when the input carries no meaningful content.
 */
export function compactBrief(summary: string): string {
  const normalized = normalizeSummary(summary);
  if (normalized.length === 0) return "";
  const sentence = pickFirstMeaningfulSentence(normalized);
  if (sentence.length === 0) return "";
  const transcript = cutTranscriptAtPhrase(sentence);
  if (transcript !== null) return transcript.replace(/\s+/g, " ").trim();
  return truncateSentence(sentence).replace(/\s+/g, " ").trim();
}

/** One span of the brief, either emphasized or plain. */
export interface BriefHighlightSpan {
  text: string;
  strong: boolean;
}

/** At most this many emphasized spans. */
const MAX_STRONG_SPANS = 3;
/** Emphasized text never exceeds this share of the brief. */
const MAX_STRONG_RATIO = 0.5;

/** A number together with a real unit — the highest-signal emphasis. */
const METRIC_WITH_UNIT = new RegExp(
  "\\d+(?:[.,]\\d+)?\\s*(?:%|‰|℃|°|万元|亿元|美元|毫秒|分钟|小时|秒钟|个月|公斤|千克|公里|千米|元|万|亿|秒|天|周|年|月|倍|克|吨|米|帧|页|条|个|位|次|家|度|[A-Za-z]{1,6}(?:/[A-Za-z]{1,6})?)",
  "g"
);

/** A contrasting outcome phrase such as 但成本翻倍 / 不过仍需验证. */
const CONTRAST_PHRASE =
  /(?:但是|然而|不过|反而|相反|但|却)[^，。！？；：、,.;:!?…\s]{2,12}/g;

/** A quoted topic phrase such as 《量子计算》. */
const TOPIC_PHRASE = /《[^》]{2,12}》|「[^」]{2,12}」|“[^”]{2,12}”/g;

/** Collect the candidate emphasis spans of one pattern, in text order. */
function candidateSpans(text: string, pattern: RegExp, priority: number): { start: number; end: number; priority: number }[] {
  const found: { start: number; end: number; priority: number }[] = [];
  const regexp = new RegExp(pattern.source, "g");
  let match = regexp.exec(text);
  while (match !== null) {
    if (match[0].length === 0) {
      regexp.lastIndex += 1;
    } else if (match[0].trim().length > 0) {
      found.push({ start: match.index, end: match.index + match[0].length, priority });
    }
    match = regexp.exec(text);
  }
  return found;
}

/**
 * Split a brief into plain and emphasized spans.
 *
 * The function is pure and EXTRACTIVE: concatenating the returned spans
 * reproduces the input string exactly. It emphasizes at most three
 * non-overlapping, non-adjacent spans — key metrics with their unit first,
 * then contrasting outcomes and quoted topic phrases — and keeps at least
 * half of the text plain, so a brief is never entirely bold.
 *
 * @param text The brief to split.
 * @returns The spans in text order; an empty array for an empty input.
 */
export function highlightBrief(text: string): BriefHighlightSpan[] {
  if (text.length === 0) return [];
  const candidates = [
    ...candidateSpans(text, METRIC_WITH_UNIT, 0),
    ...candidateSpans(text, CONTRAST_PHRASE, 1),
    ...candidateSpans(text, TOPIC_PHRASE, 1),
    ...candidateSpans(text, /(?:因为|因此|导致|取决于|关键是|前提是|原因是|后脚)[^，。！？；：、,.;:!?…\s]{2,12}/g, 2)
  ].sort((left, right) => left.priority - right.priority || left.start - right.start);

  const chosen: { start: number; end: number }[] = [];
  let strongLength = 0;
  const strongBudget = Math.floor(text.length * MAX_STRONG_RATIO);
  for (const candidate of candidates) {
    if (chosen.length >= MAX_STRONG_SPANS) break;
    const length = candidate.end - candidate.start;
    if (strongLength + length > strongBudget) continue;
    const touches = chosen.some(
      (span) => candidate.start < span.end + 1 && span.start < candidate.end + 1
    );
    if (touches) continue;
    chosen.push({ start: candidate.start, end: candidate.end });
    strongLength += length;
  }
  if (chosen.length === 0) return [{ text, strong: false }];

  chosen.sort((left, right) => left.start - right.start);
  const spans: BriefHighlightSpan[] = [];
  let cursor = 0;
  for (const span of chosen) {
    if (span.start > cursor) spans.push({ text: text.slice(cursor, span.start), strong: false });
    spans.push({ text: text.slice(span.start, span.end), strong: true });
    cursor = span.end;
  }
  if (cursor < text.length) spans.push({ text: text.slice(cursor), strong: false });
  return spans;
}
