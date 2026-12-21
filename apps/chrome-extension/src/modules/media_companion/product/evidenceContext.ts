export type EvidenceStance = "rebuttal" | "attributed" | "question" | "uncertain" | "neutral";

export type EvidenceDatum = {
  value: string;
  unit: string;
  period: string;
  comparison: string;
  sentence: string;
};

export type EvidenceContext = {
  stance: EvidenceStance;
  data: EvidenceDatum[];
  entities: string[];
};

const UNIT_WORDS = [
  "亿元人民币", "万元人民币", "亿人民币", "万人民币", "万平方米", "平方公里", "平方米", "亿元", "万元", "亿美元", "万美元", "万人次",
  "万人", "万户", "万辆", "万吨", "万亿", "亿", "万", "元", "美元", "个百分点",
  "百分点", "%", "％", "倍", "吨", "公斤", "千克", "公里", "千米", "米", "人次",
  "人", "个", "次", "家", "户", "辆", "件", "起", "座", "台", "套", "名", "条",
  "项", "种", "款",
];
const UNITS = [...UNIT_WORDS].sort((a, b) => b.length - a.length);

const TIME_TAIL = /^(?:月|星期|周|季度|小时|分钟|秒|工作日)/;

const TIME_RANGE_SOURCE = "\\d{4}年(?:\\d{1,2}月(?:\\d{1,2}日)?)?\\s*(?:至|到|—|–|-|~|～)\\s*(?:\\d{4}年(?:\\d{1,2}月(?:\\d{1,2}日)?)?|\\d{1,2}月(?:\\d{1,2}日)?)";
const TIME_SINGLE_SOURCE = "\\d{4}年(?:\\d{1,2}月(?:\\d{1,2}日)?)?|\\d{1,2}月(?:\\d{1,2}日)?";

const NEGATION_SOURCE = "(?:并未|没有|没|未|不|毫无|并非)";
const QUALIFIER_SOURCE = "(?:同比增长|环比增长|同比下降|环比下降|增长|增加|上升|提高|提升|上涨|回升|下降|减少|下滑|回落|降低|下跌|缩减|翻倍|同比|环比|较上年|较去年|比去年|比前年|高出|低于|高于|超过|超出|不足|不到|约|近|逾|至少|最多|仅为|只有)";
const QUALIFIER = new RegExp(`${NEGATION_SOURCE}?${QUALIFIER_SOURCE}`, "g");

const TERMINATORS = "。！？!?；;\n";
const CLOSERS = "”’」』）)】》\"'";
const HAS_CONTENT = /[\u4e00-\u9fa5A-Za-z0-9]/;

const PLACE_SOURCE = "[\\u4e00-\\u9fa5]{1,4}(?:自治区|自治州|自治县|特别行政区|省|市|县|区|镇|乡|村|州|盟|旗)";
const PLACE_SUFFIXES = ["自治区", "自治州", "自治县", "特别行政区", "省", "市", "县", "区", "镇", "乡", "村", "州", "盟", "旗"];
const PLACE_STOP_WORDS = [
  "我们", "他们", "你们", "两个", "一个", "这个", "那个", "位于", "根据", "来自", "据称", "报道", "通报", "以及", "并且", "或者", "关于",
  "针对", "对于", "目前", "此前", "其中", "同时", "此外", "不过", "但是", "然而",
  "因此", "所以", "由于", "因为", "如果", "虽然", "包括", "涉及",
];
const PLACE_STOP_CHARS = "个在的与及或而但该其此这被以由向给让已过看说称并且虽因据即却则是了有到";
const PLACE_GENERIC_STEMS = [
  "部分", "地区", "市区", "城市", "城镇", "乡村", "农村", "当地", "本地", "各地",
  "全国", "全省", "全市", "全县", "全区", "该市", "该区", "该县", "某市", "某区",
  "某县", "本市", "本区", "本县", "各县", "各区", "各市", "城区", "郊区", "新区",
  "老区", "山区", "平原", "沿海", "内地", "辖区", "片区",
];

const REBUTTAL_PATTERNS = [
  /没有任何[^。！？；\n]{0,40}(?:报道|记载|证据|来源|记录|消息)/,
  /(?:从未|并未|并无|毫无)[^。！？；\n]{0,20}(?:报道|记载|证据|证实|来源)/,
  /纯属[^。！？；\n]{0,12}(?:谣言|虚构|捏造|子虚乌有|无稽之谈|杜撰|编造)/,
  /不是[^。！？；\n]{0,25}而是/,
  /所谓[^。！？；\n]{0,20}(?:实为|其实是|纯属)/,
  /(?:辟谣|不实信息|不实报道|不实言论)/,
];

const ATTRIBUTED_PATTERNS = [
  /(?:据|根据)[^。！？；\n]{0,20}(?:称|表示|报道|透露|通报|公布|介绍|说|披露)/,
  /(?:表示|称|指出|透露|声称|宣称|回应称|报道称|介绍称|强调|补充说)/,
  /(?:官方|有关部门|发言人|负责人)[^。！？；\n]{0,12}(?:表示|称|说|指出|透露|通报|证实|确认)/,
];

const QUESTION_MARKERS = /难道|岂不|岂非|何来|谈何|安能|岂有此理|怎么能|怎么可能/;

const UNCERTAIN_MARKERS = /可能|也许|或许|大概|估计|预计|或将|疑似|尚不确定|有待证实|未必|存疑|难以确认|不明|尚未/;

function splitSentences(text: string): string[] {
  const out: string[] = [];
  let current = "";
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    current += ch;
    if (!TERMINATORS.includes(ch)) continue;
    while (i + 1 < text.length && CLOSERS.includes(text[i + 1])) {
      i += 1;
      current += text[i];
    }
    const trimmed = current.trim();
    if (!trimmed) {
      current = "";
      continue;
    }
    if (!HAS_CONTENT.test(trimmed) && out.length > 0) {
      out[out.length - 1] += trimmed;
    } else if (HAS_CONTENT.test(trimmed)) {
      out.push(trimmed);
    }
    current = "";
  }
  const tail = current.trim();
  if (tail && HAS_CONTENT.test(tail)) out.push(tail);
  return out;
}

function collect(source: string, sentence: string): Array<{ text: string; start: number; end: number }> {
  const re = new RegExp(source, "g");
  const found: Array<{ text: string; start: number; end: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    found.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return found;
}

function distance(span: { start: number; end: number }, index: number): number {
  if (index >= span.start && index <= span.end) return 0;
  return index < span.start ? span.start - index : index - span.end;
}

function pickPeriod(sentence: string, index: number): string {
  const ranges = collect(TIME_RANGE_SOURCE, sentence);
  const pool = ranges.length > 0
    ? ranges
    : collect(TIME_SINGLE_SOURCE, sentence).filter(
      (single) => !ranges.some((r) => single.start < r.end && r.start < single.end),
    );
  if (pool.length === 0) return "";
  let best = pool[0];
  let bestDistance = distance(best, index);
  for (const span of pool.slice(1)) {
    const d = distance(span, index);
    if (d < bestDistance) {
      best = span;
      bestDistance = d;
    }
  }
  return best.text.trim();
}

function pickComparison(sentence: string, index: number): string {
  const re = new RegExp(QUALIFIER.source, "g");
  let best = "";
  let bestEnd = -1;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    const end = m.index + m[0].length;
    if (end <= index && index - end <= 15 && end > bestEnd) {
      best = m[0];
      bestEnd = end;
    }
  }
  return best;
}

function extractData(sentence: string): EvidenceDatum[] {
  const out: EvidenceDatum[] = [];
  const re = /[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence)) !== null) {
    const index = m.index;
    if (sentence[index - 1] === "第" || /\d[.,]$/.test(sentence.slice(0,index))) continue;
    if (/^[-−]/.test(m[0]) && /\d/.test(sentence[index - 1] ?? "")) continue;
    const rest = sentence.slice(index + m[0].length);
    const unit = UNITS.find((candidate) => rest.startsWith(candidate));
    if (!unit) continue;
    const tail = rest.slice(unit.length);
    if (TIME_TAIL.test(tail)) continue;
    out.push({
      value: m[0],
      unit,
      period: pickPeriod(sentence, index),
      comparison: pickComparison(sentence, index),
      sentence,
    });
  }
  return out;
}

function trimPlace(match: string): string | null {
  const suffix = PLACE_SUFFIXES.find((candidate) => match.endsWith(candidate));
  if (!suffix) return null;
  let stem = match.slice(0, match.length - suffix.length);
  let changed = true;
  while (changed && stem.length > 1) {
    changed = false;
    const word = PLACE_STOP_WORDS.find((candidate) => stem.startsWith(candidate) && stem.length - candidate.length >= 1);
    if (word) {
      stem = stem.slice(word.length);
      changed = true;
      continue;
    }
    if (PLACE_STOP_CHARS.includes(stem[0])) {
      stem = stem.slice(1);
      changed = true;
    }
  }
  if (stem.length < 2) return null;
  if (/(城市|地区|社区|景区|园区|新城|古城)$/.test(match) || PLACE_GENERIC_STEMS.includes(stem)) return null;
  if (/[省市区县镇乡村州盟旗]/.test(stem)) return null;
  for (const ch of PLACE_STOP_CHARS) {
    if (stem.includes(ch)) return null;
  }
  return stem + suffix;
}

function extractEntities(text: string): string[] {
  const re = new RegExp(PLACE_SOURCE, "g");
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex += 1;
      continue;
    }
    const place = trimPlace(m[0]);
    if (place && !out.includes(place)) out.push(place);
  }
  return out;
}

function detectStance(text: string, sentences: string[]): EvidenceStance {
  if (REBUTTAL_PATTERNS.some((pattern) => pattern.test(text))) return "rebuttal";
  if (sentences.some((sentence) => /[？?][”’」』）)】》"']?$/.test(sentence) || QUESTION_MARKERS.test(sentence))) return "question";
  if (ATTRIBUTED_PATTERNS.some((pattern) => pattern.test(text))) return "attributed";
  if (UNCERTAIN_MARKERS.test(text)) return "uncertain";
  return "neutral";
}

export function evidenceContext(text: string): EvidenceContext {
  if (typeof text !== "string" || text.trim() === "") {
    return { stance: "neutral", data: [], entities: [] };
  }
  const sentences = splitSentences(text);
  const data: EvidenceDatum[] = [];
  for (const sentence of sentences) {
    data.push(...extractData(sentence));
  }
  return { stance: detectStance(text, sentences), data, entities: extractEntities(text) };
}
