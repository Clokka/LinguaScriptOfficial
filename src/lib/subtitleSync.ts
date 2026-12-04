import { supabase } from "@/integrations/supabase/client";
import { browserTranslateLines } from "@/lib/browserTranslate";
import { getLanguageLabel, subtitlesLookLikeWrongLanguage } from "@/lib/languages";
import { fetchCaptionsFromBrowser } from "@/lib/browserCaptionFetcher";

export interface SubtitleSegment {
  start: number;
  end: number;
  text: string;
}

function mapRowsToSegments(rows: Array<{ start_time: number; end_time: number; text: string }>): SubtitleSegment[] {
  return rows.map((row) => ({
    start: row.start_time,
    end: row.end_time,
    text: row.text,
  }));
}

export async function loadStoredSubtitleTracks(
  filmId: string,
  primaryLanguage: string,
  secondaryLanguage: string,
) {
  const [primaryRes, secondaryRes] = await Promise.all([
    supabase
      .from("subtitles")
      .select("start_time, end_time, text")
      .eq("film_id", filmId)
      .eq("language", primaryLanguage)
      .order("sort_order", { ascending: true }),
    supabase
      .from("subtitles")
      .select("start_time, end_time, text")
      .eq("film_id", filmId)
      .eq("language", secondaryLanguage)
      .order("sort_order", { ascending: true }),
  ]);

  if (primaryRes.error) throw primaryRes.error;
  if (secondaryRes.error) throw secondaryRes.error;
  return {
    primary: mapRowsToSegments(primaryRes.data || []),
    secondary: mapRowsToSegments(secondaryRes.data || []),
  };
}

export async function fetchSubtitleTrackFromBackend(
  videoId: string,
  language: string,
): Promise<SubtitleSegment[]> {
  try {
    const { data, error } = await supabase.functions.invoke("fetch-captions", {
      body: { videoId, language },
    });

    if (error || !data?.subtitles?.length) {
      return [];
    }

    return data.subtitles.map((subtitle: any) => ({
      start: subtitle.start,
      end: subtitle.end,
      text: subtitle.text,
    }));
  } catch {
    return [];
  }
}

export async function translateSubtitleTrack(
  subtitles: SubtitleSegment[],
  fromLanguage: string,
  toLanguage: string,
): Promise<SubtitleSegment[]> {
  if (!subtitles.length || fromLanguage === toLanguage) {
    return [];
  }

  let lines: string[] = [];
  try {
    const { data, error } = await supabase.functions.invoke("translate-subtitles", {
      body: {
        subtitles,
        fromLanguage: getLanguageLabel(fromLanguage),
        toLanguage: getLanguageLabel(toLanguage),
      },
    });
    if (!error && data?.translations?.length) {
      lines = subtitles.map((_, index) => data.translations[index]?.translation || "");
    }
  } catch { /* fall through to the browser */ }

  // Server failed or came back empty: translate from the learner's browser.
  if (!lines.some((line) => line.trim())) {
    try {
      lines = await browserTranslateLines(subtitles.map((subtitle) => subtitle.text), fromLanguage, toLanguage);
    } catch {
      return [];
    }
  }

  return subtitles
    .map((subtitle, index) => ({ ...subtitle, text: lines[index] || "" }))
    .filter((subtitle) => subtitle.text.trim().length > 0);
}

export async function persistSubtitleTrack(
  filmId: string,
  language: string,
  subtitles: SubtitleSegment[],
) {
  if (!subtitles.length) {
    return;
  }

  const { error: deleteError } = await supabase.from("subtitles").delete().eq("film_id", filmId).eq("language", language);
  if (deleteError) throw deleteError;

  for (let i = 0; i < subtitles.length; i += 100) {
    const batch = subtitles.slice(i, i + 100).map((subtitle, index) => ({
      film_id: filmId,
      start_time: subtitle.start,
      end_time: subtitle.end,
      text: subtitle.text,
      sort_order: i + index,
      language,
    }));

    const { error } = await supabase.from("subtitles").insert(batch);
    if (error) {
      throw error;
    }
  }
}

/**
 * Supadata (and YouTube's caption endpoint) often returns the video's
 * ORIGINAL-language track when the requested language isn't actually
 * available — so a "secondary" fetch/store can end up being a byte-for-byte
 * copy of the primary. Detect that so we can fall back to AI translation
 * instead of showing the same line twice.
 */
function tracksAreDuplicate(a: SubtitleSegment[], b: SubtitleSegment[]): boolean {
  if (!a.length || !b.length) return false;
  const sampleSize = Math.min(6, a.length, b.length);
  let identical = 0;
  for (let i = 0; i < sampleSize; i++) {
    if ((a[i].text || "").trim() === (b[i].text || "").trim()) identical++;
  }
  // If nearly every sampled line matches, treat as duplicate.
  return identical >= Math.max(3, sampleSize - 1);
}

export async function ensureSubtitleTracks({
  filmId,
  videoId,
  primaryLanguage,
  secondaryLanguage,
}: {
  filmId: string;
  videoId: string;
  primaryLanguage: string;
  secondaryLanguage: string;
}) {
  let { primary, secondary } = await loadStoredSubtitleTracks(
    filmId,
    primaryLanguage,
    secondaryLanguage,
  );

  // Free-first: if either side is missing, try the browser-side YouTube
  // fetcher before hitting the paid Supadata edge function. Runs entirely
  // in the user's browser — no server cost.
  const needPrimary = !primary.length;
  const needSecondary = secondaryLanguage !== primaryLanguage && !secondary.length;
  if (needPrimary || needSecondary) {
    try {
      const browser = await fetchCaptionsFromBrowser(videoId, primaryLanguage, secondaryLanguage);
      if (needPrimary && browser.learning.length) {
        primary = browser.learning;
        await persistSubtitleTrack(filmId, primaryLanguage, primary);
      }
      if (
        needSecondary &&
        browser.native.length &&
        !tracksAreDuplicate(primary, browser.native) &&
        !subtitlesLookLikeWrongLanguage(browser.native, secondaryLanguage, primaryLanguage)
      ) {
        secondary = browser.native;
        await persistSubtitleTrack(filmId, secondaryLanguage, secondary);
      }
    } catch (e) {
      console.warn("[subtitleSync] Browser fetch failed, falling back to backend", e);
    }
  }

  if (!primary.length) {
    primary = await fetchSubtitleTrackFromBackend(videoId, primaryLanguage);
    if (primary.length) {
      await persistSubtitleTrack(filmId, primaryLanguage, primary);
    }
  }

  if (secondaryLanguage !== primaryLanguage) {
    // Self-heal: previously-stored secondary rows may actually be primary-language
    // duplicates from an earlier bad fetch. Discard them so we re-translate.
    if (secondary.length && tracksAreDuplicate(primary, secondary)) {
      console.warn(
        `[subtitleSync] Stored ${secondaryLanguage} track duplicates ${primaryLanguage} — regenerating via AI translation`,
      );
      await supabase.from("subtitles").delete().eq("film_id", filmId).eq("language", secondaryLanguage);
      secondary = [];
    }

    // Self-heal: a stored secondary row can also be a totally different
    // language than its own row label claims — a leftover from a provider
    // that silently returned the original track instead of translating.
    if (secondary.length && subtitlesLookLikeWrongLanguage(secondary, secondaryLanguage, primaryLanguage)) {
      console.warn(
        `[subtitleSync] Stored ${secondaryLanguage} track is actually a different language — regenerating via AI translation`,
      );
      await supabase.from("subtitles").delete().eq("film_id", filmId).eq("language", secondaryLanguage);
      secondary = [];
    }

    if (!secondary.length) {
      const fetched = await fetchSubtitleTrackFromBackend(videoId, secondaryLanguage);
      // If YT/Supadata handed back the primary track pretending to be the secondary,
      // or handed back some other wrong language entirely, ignore it and translate instead.
      if (
        fetched.length &&
        !tracksAreDuplicate(primary, fetched) &&
        !subtitlesLookLikeWrongLanguage(fetched, secondaryLanguage, primaryLanguage)
      ) {
        secondary = fetched;
      }

      if (!secondary.length && primary.length) {
        secondary = await translateSubtitleTrack(primary, primaryLanguage, secondaryLanguage);
      }

      if (secondary.length) {
        await persistSubtitleTrack(filmId, secondaryLanguage, secondary);
      }
    }
  }

  return {
    primary,
    secondary: secondaryLanguage === primaryLanguage ? primary : secondary,
  };
}