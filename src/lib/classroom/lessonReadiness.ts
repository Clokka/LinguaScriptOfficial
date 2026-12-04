import { subtitlesLookLikeWrongLanguage } from "@/lib/languages";
import type { SubtitleSegment } from "@/lib/subtitleSync";

/** An assignment is ready only with valid, saved original-language captions. */
export function lessonCaptionsReady(rows: SubtitleSegment[], language: string): boolean {
  return rows.length > 0 && rows.every((row) => Number.isFinite(row.start) && Number.isFinite(row.end) && row.end > row.start && !!row.text.trim())
    && !subtitlesLookLikeWrongLanguage(rows, language);
}