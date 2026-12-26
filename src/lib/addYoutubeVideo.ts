// Add a YouTube link to someone's own videos: one private film + one lesson row, then captions in the background.
import { supabase } from "@/integrations/supabase/client";
import { bumpActivity } from "@/lib/activityLog";
import { ensureSubtitleTracks } from "@/lib/subtitleSync";

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|v\/|shorts\/|live\/))([\w-]{11})/);
  return m ? m[1] : null;
}

/** Returns the film id to open at /watch/<id>. Throws when it couldn't be saved. */
export async function addYoutubeVideo(userId: string, videoId: string, learning: string, native: string): Promise<string> {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  const thumbnail_url = `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`;
  let title = "YouTube video";
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
    if (r.ok) title = (await r.json()).title || title;
  } catch { /* the title is nice to have */ }

  const { data: had } = await supabase.from("films").select("id").eq("url", url).eq("created_by", userId).limit(1);
  let filmId = had?.[0]?.id as string | undefined;
  if (!filmId) {
    const { data, error } = await supabase.from("films").insert({ title, url, thumbnail_url, language: learning, is_public: false, created_by: userId }).select("id").single();
    if (error || !data) throw error ?? new Error("not saved");
    filmId = data.id;
  }
  const { data: lesson } = await supabase.from("user_lessons").select("id").eq("user_id", userId).eq("youtube_id", videoId).limit(1);
  if (!lesson?.length) await supabase.from("user_lessons").insert({ user_id: userId, youtube_id: videoId, title, thumbnail_url, original_language: learning });
  ensureSubtitleTracks({ filmId, videoId, primaryLanguage: learning, secondaryLanguage: native }).catch((e) => console.warn("Background caption ingest failed:", e));
  void bumpActivity(userId, learning, { videos_watched: 1 });
  return filmId;
}
