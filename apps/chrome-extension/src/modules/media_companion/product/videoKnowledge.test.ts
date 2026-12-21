import { describe, expect, it } from "vitest";
import { deriveKnowledge } from "./videoKnowledge";
import type { MediaComprehensionProjection } from "../../../runtimeClient";

type Chapter = MediaComprehensionProjection["outline"]["chapters"][number];

const evidence = (
  evidenceId: string,
  timestampStartMs: number,
  timestampEndMs: number,
  excerpt = "",
  taskId = "task_1"
) => ({
  evidenceId,
  taskId,
  kind: "transcript",
  timestampStartMs,
  timestampEndMs,
  contentSha256: `sha_${evidenceId}`,
  relativeArtifactRef: `artifacts/${evidenceId}.json`,
  thumbnailAvailable: false,
  excerpt
});

const chapter = (input: Partial<Chapter> & Pick<Chapter, "chapterId" | "title" | "thesis">): Chapter => ({
  parentChapterId: null,
  depth: 0,
  order: 0,
  startMs: 0,
  endMs: 1000,
  keyPoints: [],
  evidenceIds: [],
  representativeFrameEvidenceId: null,
  ...input
});

const projection = (
  overrides: Partial<MediaComprehensionProjection> = {}
): MediaComprehensionProjection => ({
  schemaVersion: "v3-media-workspace-comprehension-projection/v2",
  task: { taskId: "task_1", taskRevision: 7, sourceIdentity: "src_1", mediaDurationMs: 60_000, outlineId: "outline_1" },
  authorization: { groundedTextCloudStatus: "granted", providerId: "p", modelId: "m", outboundDerivedTextSha256: "abc", rawMediaUploadCount: 0 },
  quality: { mode: "grounded_model", humanQualityReviewRequired: true, warning: null, style: "structured", styleRisk: null },
  evidenceCatalog: [evidence("e1", 0, 2000, "The queue waits 30 秒 before retry."), evidence("e2", 2000, 4000, "no numbers here")],
  outline: {
    outlineId: "outline_1",
    taskId: "task_1",
    taskRevision: 7,
    title: "T",
    summary: "S",
    chapters: [],
    contentSha256: "sha_outline"
  },
  timeline: { projectionId: "tl", outlineId: "outline_1", chapterIds: [], moments: [], contentSha256: "sha_tl" },
  mindmap: { projectionId: "mm", outlineId: "outline_1", nodes: [], contentSha256: "sha_mm" },
  ...overrides
});

describe("deriveKnowledge", () => {
  it("returns null when the projection is not grounded", () => {
    expect(deriveKnowledge(projection({ authorization: { groundedTextCloudStatus: "disabled", providerId: null, modelId: null, outboundDerivedTextSha256: null, rawMediaUploadCount: 0 } }))).toBeNull();
    expect(deriveKnowledge(projection({ quality: { mode: "local_extract_only", humanQualityReviewRequired: true, warning: null, style: null, styleRisk: null } }))).toBeNull();
  });

  it("returns null when the outline does not match the task or the revision", () => {
    expect(deriveKnowledge(projection({ outline: { ...projection().outline, taskId: "task_other" } }))).toBeNull();
    expect(deriveKnowledge(projection({ outline: { ...projection().outline, taskRevision: 6 } }))).toBeNull();
    expect(deriveKnowledge(projection({ outline: { ...projection().outline, outlineId: "outline_other" } }))).toBeNull();
  });

  it("exposes every evidence unit with its provenance and its numbers", () => {
    const knowledge = deriveKnowledge(projection());
    expect(knowledge?.units).toEqual([
      { evidenceId: "e1", taskId: "task_1", kind: "transcript", startMs: 0, endMs: 2000, durationMs: 2000, contentSha256: "sha_e1", relativeArtifactRef: "artifacts/e1.json", thumbnailAvailable: false, excerpt: "The queue waits 30 秒 before retry." },
      { evidenceId: "e2", taskId: "task_1", kind: "transcript", startMs: 2000, endMs: 4000, durationMs: 2000, contentSha256: "sha_e2", relativeArtifactRef: "artifacts/e2.json", thumbnailAvailable: false, excerpt: "no numbers here" }
    ]);
  });

  it("drops evidence of another task and keeps only cited chapters", () => {
    const knowledge = deriveKnowledge(projection({
      evidenceCatalog: [evidence("e1", 0, 2000), evidence("e9", 0, 100, "", "task_other")],
      outline: {
        ...projection().outline,
        chapters: [
          chapter({ chapterId: "c1", title: "One", thesis: "First thesis", startMs: 0, order: 0, evidenceIds: ["e1", "e_missing"] }),
          chapter({ chapterId: "c2", title: "Two", thesis: "Second thesis", startMs: 5000, order: 1, evidenceIds: ["e_unknown"] })
        ]
      }
    }));
    expect(knowledge?.units.map((unit) => unit.evidenceId)).toEqual(["e1"]);
    expect(knowledge?.claims).toHaveLength(1);
    expect(knowledge?.claims[0].id).toBe("c1");
    expect(knowledge?.claims[0].evidenceIds).toEqual(["e1"]);
  });

  it("copies quantitative sentences literally and never rewrites them", () => {
    const knowledge = deriveKnowledge(projection({
      outline: {
        ...projection().outline,
        chapters: [chapter({
          chapterId: "c1",
          title: "延迟",
          thesis: "平均延迟 120 ms。",
          keyPoints: ["缓存命中 3 次", "no quantity", "增长 2.5 倍"],
          evidenceIds: ["e1"],
          startMs: 1000,
          evidenceNote: "样本 40 个"
        })]
      }
    }));
    expect(knowledge?.claims[0].data).toEqual([
      "平均延迟 120 ms。",
      "缓存命中 3 次",
      "增长 2.5 倍",
      "样本 40 个",
      "The queue waits 30 秒 before retry."
    ]);
    expect(knowledge?.claims[0].note).toBe("样本 40 个");
    expect(knowledge?.claims[0].startMs).toBe(1000);
  });

  it("links only explicit relations of adjacent valid chapters and stays neutral when unknown", () => {
    const knowledge = deriveKnowledge(projection({
      outline: {
        ...projection().outline,
        chapters: [
          chapter({ chapterId: "c1", title: "One", thesis: "A", order: 0, evidenceIds: ["e1"] }),
          chapter({ chapterId: "c2", title: "Two", thesis: "B", order: 1, evidenceIds: ["e2"], relationToPrevious: "contrast" }),
          chapter({ chapterId: "c3", title: "Three", thesis: "C", order: 2, evidenceIds: ["e2"] }),
          chapter({ chapterId: "c4", title: "Four", thesis: "D", order: 3, evidenceIds: ["e2"], relationToPrevious: "mystery" as never })
        ]
      }
    }));
    expect(knowledge?.links).toEqual([
      { from: "c1", to: "c2", label: "contrast", evidenceIds: ["e1", "e2"] },
      { from: "c3", to: "c4", label: "related", evidenceIds: ["e2"] }
    ]);
  });

  it("never links across an invalid chapter and never infers a relation", () => {
    const knowledge = deriveKnowledge(projection({
      outline: {
        ...projection().outline,
        chapters: [
          chapter({ chapterId: "c1", title: "One", thesis: "A", order: 0, evidenceIds: ["e1"] }),
          chapter({ chapterId: "c2", title: "Two", thesis: "B", order: 1, evidenceIds: ["e_missing"] }),
          chapter({ chapterId: "c3", title: "Three", thesis: "C", order: 2, evidenceIds: ["e2"], relationToPrevious: "cause_effect" })
        ]
      }
    }));
    expect(knowledge?.claims.map((claim) => claim.id)).toEqual(["c1", "c3"]);
    expect(knowledge?.links).toEqual([]);
  });

  it("is pure: the same projection always yields the same knowledge", () => {
    const input = projection({
      outline: {
        ...projection().outline,
        chapters: [chapter({ chapterId: "c1", title: "One", thesis: "A", order: 0, evidenceIds: ["e1"] })]
      }
    });
    expect(deriveKnowledge(input)).toEqual(deriveKnowledge(input));
  });
});
  it("joins citations across chapters without implying causation or accepting foreign evidence", () => {
    const p = projection();
    p.outline.chapters = ["e1", "e2"].map(id => chapter({chapterId:id, title:id, thesis:id, evidenceIds:[id]}));
    p.grounded = {brief:{text:"", evidenceIds:[], regions:[]}, regions:[], claims:[
      {claimId:"a", text:"共同变化", evidenceIds:["e1","e2"], regions:[]},
      {claimId:"b", text:"无依据", evidenceIds:["e1","foreign"], regions:[]}
    ]};
    const k = deriveKnowledge(p);
    expect(k?.arguments.map(a=>a.chapterIds)).toEqual([["e1","e2"]]);
    expect(k?.links).toEqual([]);
  });
  it("pairs a quoted figure and denial even inside a single original excerpt", () => {
    const item = evidence("e1", 0, 200, "据称投资25亿人民币。没有任何媒体报道投资25亿。");
    const result = deriveKnowledge(projection({ evidenceCatalog:[item] }));
    expect(result?.inquiry.comparisons[0]?.[0]).toBe("25亿");
    expect(deriveKnowledge(projection({ evidenceCatalog:[item,item] }))).toBeNull();
  });
