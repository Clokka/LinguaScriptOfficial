// "Remove video": takes a video off someone's account so nothing on it shows they had it. Saved words stay.
import { supabase } from "@/integrations/supabase/client";

/** Videos set as class homework. Deleting one of those would delete the homework for the whole class. */
export async function homeworkIds(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const { data, error } = await supabase.from("class_assignments").select("film_id").in("film_id", ids);
  if (error) throw error;
  return new Set((data ?? []).map((a) => a.film_id));
}

/** Throws when any part failed, so we never say "removed" when it isn't. Safe to run again. */
export async function removeVideo(userId: string, filmId: string, youtubeId: string | null) {
  const ok = ({ error }: { error: unknown }) => { if (error) throw error; };
  const homework = await homeworkIds([filmId]);
  // History, scores, sessions and where they stopped.
  ok(await supabase.rpc("forget_video", { _film_id: filmId, _video_id: youtubeId }));
  // Friends can read a profile, so the last video must not stay on it.
  ok(await supabase.from("profiles").update({ last_video_id: null }).eq("user_id", userId).eq("last_video_id", filmId));
  if (youtubeId) ok(await supabase.from("user_lessons").delete().eq("user_id", userId).eq("youtube_id", youtubeId));
  // The video they added themselves. Never a public one, never someone else's.
  if (!homework.has(filmId)) ok(await supabase.from("films").delete().eq("id", filmId).eq("created_by", userId).eq("is_public", false));
  // The copy of the list kept on this device (ContinueWatchingRail.tsx).
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(`ls.rewatch:${userId}:`))
      localStorage.setItem(k, JSON.stringify((JSON.parse(localStorage.getItem(k) || "[]") as { film_id: string }[]).filter((r) => r.film_id !== filmId)));
  } catch { /* private window */ }
}
