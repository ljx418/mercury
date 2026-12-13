/**
 * The shared TIME and RANGE rules of the media timeline.
 *
 * The timeline keeps an internal Date origin so that the existing vis
 * timeline can be used unchanged, but every VISIBLE time of the product is
 * the ELAPSED video time of the current source: the axis, the tooltips, the
 * chapter labels, the playback cursor and the seek receipts all use the one
 * formatter of this module.
 *
 * The elapsed time is never a wall clock: zero is `0:00`, and a video of
 * more than one hour is `h:mm:ss` and never a silent `60:00`.
 */

/** The keyboard step of the timeline cursor, in milliseconds. */
export const TIMELINE_KEYBOARD_STEP_MS = 5_000;

/**
 * The ELAPSED video time of a millisecond offset.
 *
 * Under one hour the label is `m:ss`; at and over one hour it is
 * `h:mm:ss`.  A negative or non finite offset is zero: a time before the
 * start of the video does not exist.
 */
export function formatElapsedVideoTime(valueMs: number): string {
  const raw = Number.isFinite(valueMs) ? Math.floor(valueMs) : 0;
  const totalSeconds = Math.max(0, Math.floor(raw / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const paddedMinutes = String(minutes).padStart(2, "0");
  const paddedSeconds = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${paddedMinutes}:${paddedSeconds}` : `${minutes}:${paddedSeconds}`;
}

/**
 * The DATE LIKE value that the installed timeline library hands to a label
 * formatter.
 *
 * The library converts a Date into its own moment object BEFORE it calls
 * the formatter, and a moment has no `getTime`.  The numeric epoch
 * interface (`valueOf`) is the one that BOTH a Date and a moment implement,
 * so the formatter works with the real argument of the installed library.
 */
export type ElapsedTimeLabelDate = { valueOf(): number };

/**
 * The ELAPSED video time of a label date.
 *
 * The origin is the internal Date origin of the timeline; the label is the
 * elapsed time of the video and never the wall clock of the origin.
 */
export function elapsedVideoTimeAxisLabel(date: ElapsedTimeLabelDate, originMs: number): string {
  const epoch = Number(date.valueOf());
  return formatElapsedVideoTime(Number.isFinite(epoch) ? epoch - originMs : 0);
}

/**
 * The CONFIGURED label callbacks of the media timeline.
 *
 * The timeline owns the origin and the production owner configures exactly
 * these callbacks, so a caller and a test exercise the same functions.
 */
export function elapsedVideoTimeAxisLabels(originMs: number): {
  minorLabels: (date: ElapsedTimeLabelDate) => string;
  majorLabels: (date: ElapsedTimeLabelDate) => string;
} {
  const label = (date: ElapsedTimeLabelDate) => elapsedVideoTimeAxisLabel(date, originMs);
  return { minorLabels: label, majorLabels: label };
}

/**
 * The ZOOM bounds of a timeline of one duration.
 *
 * The window can never be shorter than the whole video and never longer
 * than it: a short video is not zoomed past its own duration and the whole
 * video always fits.
 */
export function timelineZoomBounds(durationMs: number): { zoomMin: number; zoomMax: number } {
  const duration = Math.max(1000, Math.floor(Number.isFinite(durationMs) ? durationMs : 0));
  return { zoomMin: Math.min(15_000, duration), zoomMax: duration };
}

/** An elapsed offset inside the duration of the video. */
export function clampElapsedMs(valueMs: number, durationMs: number): number {
  const duration = Math.max(0, Math.floor(Number.isFinite(durationMs) ? durationMs : 0));
  if (!Number.isFinite(valueMs)) return 0;
  return Math.max(0, Math.min(duration, Math.floor(valueMs)));
}

/**
 * The next cursor offset of a KEYBOARD navigation of the timeline.
 *
 * It is the keyboard equivalent of the pointer navigation of the timeline:
 * the arrows move the cursor, Home and End reach the two ends of the video
 * and every target stays inside the duration.  An unknown key is null and
 * the caller keeps its own behaviour.
 */
export function nextTimelineCursorMs(
  currentMs: number | null,
  key: string,
  durationMs: number
): number | null {
  const duration = Math.max(0, Math.floor(Number.isFinite(durationMs) ? durationMs : 0));
  const current = currentMs === null ? 0 : clampElapsedMs(currentMs, duration);
  if (key === "ArrowLeft") return clampElapsedMs(current - TIMELINE_KEYBOARD_STEP_MS, duration);
  if (key === "ArrowRight") return clampElapsedMs(current + TIMELINE_KEYBOARD_STEP_MS, duration);
  if (key === "Home") return 0;
  if (key === "End") return duration;
  return null;
}

/**
 * The chapter that contains an elapsed offset.
 *
 * The chapters are the truth of the outline; an offset outside every
 * chapter has no chapter and the caller shows no active chapter.
 */
export function chapterIdAtElapsed(
  chapters: Array<{ chapterId: string; startMs: number; endMs: number }>,
  valueMs: number
): string | null {
  const at = clampElapsedMs(valueMs, Number.MAX_SAFE_INTEGER);
  return chapters.find((chapter) => chapter.startMs <= at && at <= chapter.endMs)?.chapterId ?? null;
}
