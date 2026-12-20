import type { MediaDisplayWorkspace, MediaOutlineTask } from "../../../runtimeClient";
import type { MediaComprehensionViewProjection as MediaComprehensionProjection } from "./ComprehensionViews";
import { canonicalJson } from "./mediaDisplayTarget";

export function currentSemanticProjection(workspace: MediaDisplayWorkspace, task: MediaOutlineTask): MediaComprehensionProjection | null {
  const binding = workspace.binding;
  const projection = workspace.semanticProjection as MediaComprehensionProjection | null;
  if (workspace.schemaVersion !== "navia-media-workspace/v2" || workspace.semanticState !== "current"
    || !binding || binding.taskId !== task.taskId || binding.taskRevision !== task.revision
    || binding.sourceIdentity !== task.sourceIdentity
    || !projection || projection.schemaVersion !== "navia-semantic-projection/v1"
    || projection.task?.taskId !== binding.taskId || projection.task.taskRevision !== binding.taskRevision
    || projection.task.sourceIdentity !== binding.sourceIdentity
    || projection.outline?.taskId !== binding.taskId || projection.outline.taskRevision !== binding.taskRevision
    || projection.task.outlineId !== projection.outline.outlineId
    || projection.authorization?.groundedTextCloudStatus !== "granted"
    || projection.quality?.mode !== "grounded_model"
    || !["complete", "limited"].includes(projection.quality.status ?? "")
    || !projection.grounded?.brief || projection.outline.summary !== projection.grounded.brief.text
    || !Array.isArray(projection.outline.chapters) || !Array.isArray(projection.evidenceCatalog)
    || !Array.isArray(projection.timeline?.chapterIds) || !Array.isArray(projection.timeline.moments)
    || !Array.isArray(projection.mindmap?.nodes)) return null;
  const chapters = projection.outline.chapters;
  if (chapters.length < 2 || chapters.length > 12
    || new Set(chapters.map((chapter) => chapter.chapterId)).size !== chapters.length
    || chapters.some((chapter, index) => !/^chapter_[a-f0-9]{16}$/.test(chapter.chapterId)
      || chapter.order !== index || chapter.parentChapterId !== null || chapter.depth !== 1
      || canonicalJson(chapter.keyPoints) !== canonicalJson([chapter.thesis])
      || !Array.isArray(chapter.evidenceIds))
    || canonicalJson(projection.timeline.chapterIds) !== canonicalJson(chapters.map((chapter) => chapter.chapterId))
    || projection.evidenceCatalog.some((record) => record.taskId !== binding.taskId)) return null;
  return projection;
}
