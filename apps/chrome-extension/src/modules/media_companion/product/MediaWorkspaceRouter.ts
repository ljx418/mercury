export type MediaWorkspaceRoute =
  | { kind: "task_library"; path: "/media/tasks" }
  | { kind: "task_overview"; path: string; taskId: string }
  | { kind: "outline" | "timeline" | "mindmap" | "ask" | "export"; path: string; taskId: string }
  | { kind: "evidence"; path: string; taskId: string; evidenceId: string };

export type MediaWorkspaceResolution =
  | { ok: true; route: MediaWorkspaceRoute; legacyReplacement: string | null }
  | { ok: false; attemptedPath: string; failureCode: "INVALID_MEDIA_ROUTE" };

const TASK_ID = "media_task_[a-f0-9]{32}";
const EVIDENCE_ID = "(?:mev|mtr)_[a-f0-9]{32}";

export function resolveMediaWorkspaceRoute(hash: string): MediaWorkspaceResolution | null {
  if (!hash.startsWith("#/media/")) return null;
  const path = hash.slice(1).split("?", 1)[0];
  if (path === "/media/tasks") return { ok: true, route: { kind: "task_library", path }, legacyReplacement: null };

  const legacy = new RegExp(`^/media/transcript/(${TASK_ID})$`).exec(path);
  if (legacy) {
    const replacement = `/media/tasks/${legacy[1]}`;
    return {
      ok: true,
      route: { kind: "task_overview", path: replacement, taskId: legacy[1] },
      legacyReplacement: `#${replacement}`,
    };
  }

  const evidence = new RegExp(`^/media/tasks/(${TASK_ID})/evidence/(${EVIDENCE_ID})$`).exec(path);
  if (evidence) {
    return { ok: true, route: { kind: "evidence", path, taskId: evidence[1], evidenceId: evidence[2] }, legacyReplacement: null };
  }
  const child = new RegExp(`^/media/tasks/(${TASK_ID})/(outline|timeline|mindmap|ask|export)$`).exec(path);
  if (child) {
    return {
      ok: true,
      route: { kind: child[2] as "outline" | "timeline" | "mindmap" | "ask" | "export", path, taskId: child[1] },
      legacyReplacement: null,
    };
  }
  const overview = new RegExp(`^/media/tasks/(${TASK_ID})$`).exec(path);
  if (overview) {
    return { ok: true, route: { kind: "task_overview", path, taskId: overview[1] }, legacyReplacement: null };
  }
  return { ok: false, attemptedPath: path, failureCode: "INVALID_MEDIA_ROUTE" };
}

export function mediaTaskPath(taskId: string, child?: "outline" | "timeline" | "mindmap" | "ask" | "export"): string {
  return `#/media/tasks/${taskId}${child ? `/${child}` : ""}`;
}

export function mediaChapterPath(taskId: string, chapterId: string): string {
  return `${mediaTaskPath(taskId, "outline")}?chapter=${encodeURIComponent(chapterId)}`;
}

/**
 * The VIEW MODE of the mindmap surface.
 *
 * The default and every unknown value is the unchanged chapter TREE.  The
 * concept graph is ONE explicit alternative of the SAME surface: the mode
 * is a query of the existing path, so it never refetches the task and it
 * never creates an operation by itself.
 */
export type MediaWorkspaceMode = "tree" | "concept";

export function selectedMediaWorkspaceMode(hash: string): MediaWorkspaceMode {
  const query = hash.split("?", 2)[1];
  const value = query ? new URLSearchParams(query).get("mode") : null;
  return value === "concept" ? "concept" : "tree";
}

export function mediaConceptPath(taskId: string): string {
  return `${mediaTaskPath(taskId, "mindmap")}?mode=concept`;
}

export function selectedMediaChapter(hash: string): string | null {
  const query = hash.split("?", 2)[1];
  const value = query ? new URLSearchParams(query).get("chapter") : null;
  return value && /^chapter_[a-f0-9]{16}$/.test(value) ? value : null;
}

/**
 * The CURRENT selection of the media workspace.
 *
 * The ROUTER owns the URL and its query: the task identity and the selected
 * chapter are read here and nowhere else.  A view never parses the hash
 * itself, so a query only navigation, a Back and a reload all resolve to the
 * same selection.
 */
export type MediaWorkspaceSelection = {
  hash: string;
  taskId: string | null;
  chapterId: string | null;
};

export function mediaWorkspaceSelection(hash: string): MediaWorkspaceSelection {
  const resolution = resolveMediaWorkspaceRoute(hash);
  const route = resolution?.ok ? resolution.route : null;
  const taskId = route && "taskId" in route ? route.taskId : null;
  return { hash, taskId, chapterId: selectedMediaChapter(hash) };
}
