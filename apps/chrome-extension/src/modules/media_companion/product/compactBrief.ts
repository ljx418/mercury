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
  return truncateSentence(sentence).replace(/\s+/g, " ").trim();
}
