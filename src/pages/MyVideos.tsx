// /my-videos: carry on with your last video, see your others, or add one from YouTube.
// Films to watch elsewhere (Netflix and so on) are on /discover. Languages: /profile. The black look: black.css.
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { X } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useLanguage } from "@/contexts/LanguageContext";
import { useTour } from "@/contexts/TourContext";
import { supabase } from "@/integrations/supabase/client";
import { track } from "@/lib/analytics";
import { LANGS } from "@/lib/filmPicks";
import { getLanguageLabel } from "@/lib/languages";
import { passesContentLengthPolicy } from "@/lib/contentLengthPolicy";
import { computeVideoComprehension } from "@/lib/videoComprehension";
import { addYoutubeVideo, youtubeId } from "@/lib/addYoutubeVideo";
import { homeworkIds, removeVideo } from "@/lib/removeVideo";
import { Seo } from "@/components/Seo";
import { FilmTabs, FilmTopLinks } from "@/components/FilmNav";
import { HomeworkCard } from "@/components/HomeworkCard";
import { ProLockDialog } from "@/components/ProLockDialog";
import "./discover.css";
import "./black.css";

type Video = { id: string; ytId: string | null; title: string; pic: string | null; at: number; long: number; watched: boolean };
type Group = "all" | "easy" | "right";

/** Words you know out of every 20 in this video. Rounded down, so we never promise too much. */
const outOf20 = (green: number, total: number) => (total ? Math.floor((green / total) * 20 + 1e-9) : null);
const left = (v: Video) => {
  const s = v.long - v.at;
  if (!v.watched) return "Not started yet";
  if (!v.long || s < 20 || v.at / v.long > 0.95) return "Watched to the end";
  const m = Math.ceil(s / 60);
  return `${m} minute${m === 1 ? "" : "s"} left`;
};
/** A video you finished starts again from the beginning. */
const link = (v: Video) => `/watch/${v.id}${v.watched && v.at > 10 && left(v) !== "Watched to the end" ? `?t=${Math.max(0, v.at - 3)}` : ""}`;

export default function MyVideos() {
  const { user, loading: authLoading } = useAuth();
  const { learningLanguage, isPro } = useLanguage();
  const tour = useTour();
  const location = useLocation();
  const navigate = useNavigate();
  const lang = (learningLanguage || "").toLowerCase();
  const [videos, setVideos] = useState<Video[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [ours, setOurs] = useState<Video[]>([]);
  const [score, setScore] = useState<Record<string, number>>({});
  const [saved, setSaved] = useState<Record<string, number>>({});
  const [group, setGroup] = useState<Group>("all");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState("");
  const [locked, setLocked] = useState(false);
  const [bin, setBin] = useState(false);
  const [asked, setAsked] = useState<string | null>(null); // the video whose X was tapped
  const [gone, setGone] = useState("");
  const box = useRef<HTMLDialogElement>(null);

  const load = useCallback(async () => {
    if (!user || !lang) return;
    const [history, mine] = await Promise.all([
      supabase.from("watch_history").select("film_id, video_id, title, thumbnail_url, position_seconds, duration_seconds, watched_at").eq("user_id", user.id).eq("language", lang).not("film_id", "is", null).order("watched_at", { ascending: false }).limit(60),
      supabase.from("films").select("id, title, thumbnail_url, url, duration_seconds").eq("created_by", user.id).eq("is_public", false).eq("language", lang).order("created_at", { ascending: false }).limit(60),
    ]);
    if (history.error && mine.error) { setFailed(true); return; }
    // Homework you set for a class stays in the class, so it's only here while it's in your history.
    const homework = await homeworkIds((mine.data ?? []).map((f) => f.id)).catch(() => new Set<string>());
    const all = new Map<string, Video>();
    for (const h of history.data ?? []) if (h.film_id && !all.has(h.film_id))
      all.set(h.film_id, { id: h.film_id, ytId: h.video_id, title: h.title || "Video", pic: h.thumbnail_url, at: h.position_seconds ?? 0, long: h.duration_seconds ?? 0, watched: true });
    for (const f of mine.data ?? []) if (!all.has(f.id) && !homework.has(f.id))
      all.set(f.id, { id: f.id, ytId: youtubeId(f.url ?? ""), title: f.title || "Video", pic: f.thumbnail_url, at: 0, long: f.duration_seconds ?? 0, watched: false });
    setFailed(false);
    setVideos([...all.values()]);
  }, [user, lang]);
  useEffect(() => { setVideos(null); setGroup("all"); void load(); }, [load]);

  // A few videos of ours in your language, so the page is never empty.
  useEffect(() => {
    if (!lang) return;
    let on = true;
    supabase.from("films").select("*").eq("is_public", true).eq("language", lang).then(({ data }) => {
      if (on) setOurs((data ?? []).filter(passesContentLengthPolicy).map((f) => ({ id: f.id, ytId: null, title: f.title || "Video", pic: f.thumbnail_url, at: 0, long: f.duration_seconds ?? 0, watched: false })));
    });
    return () => { on = false; };
  }, [lang]);

  // How many of each video's words you know now, and how many you saved from it. One video at a time.
  const ids = useMemo(() => (videos ?? []).slice(0, 12).map((v) => v.id).join(), [videos]);
  useEffect(() => {
    if (!user || !ids) return;
    let on = true;
    const list = ids.split(",");
    supabase.from("saved_words").select("film_id").eq("user_id", user.id).in("film_id", list).then(({ data }) => {
      if (!on) return;
      const n: Record<string, number> = {};
      for (const w of data ?? []) if (w.film_id) n[w.film_id] = (n[w.film_id] ?? 0) + 1;
      setSaved(n);
    });
    (async () => {
      for (const id of list) {
        if (!on) return;
        try {
          const c = await computeVideoComprehension(user.id, id, lang), n = outOf20(c.greenCount, c.totalTokens);
          if (on && n !== null) setScore((s) => ({ ...s, [id]: n }));
        } catch { /* no number is better than a wrong one */ }
      }
    })();
    return () => { on = false; };
  }, [ids, user, lang]);

  useEffect(() => { if (!gone) return; const t = window.setTimeout(() => setGone(""), 5000); return () => window.clearTimeout(t); }, [gone]);
  useEffect(() => { const d = box.current; if (!d) return; if (bin && !d.open) d.showModal(); if (!bin && d.open) d.close(); }, [bin]);

  if (tour.active || new URLSearchParams(location.search).has("tab"))
    return <Navigate to={`/my-videos/more${location.search}`} state={location.state} replace />;
  if (!user && !authLoading) return <Navigate to="/auth" replace />;

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setSay("");
    const id = youtubeId(url.trim());
    if (!id) { setSay("That isn’t a YouTube link. Copy the link from YouTube, then paste it here."); return; }
    if (!isPro) { setLocked(true); return; }
    setBusy(true);
    try {
      const { data: me } = await supabase.from("profiles").select("native_language").eq("user_id", user!.id).maybeSingle();
      const film = await addYoutubeVideo(user!.id, id, lang, me?.native_language || "en");
      track("video_added", { language: lang });
      navigate(`/watch/${film}`);
    } catch { setSay("We couldn’t add it. Check your internet, then try again."); setBusy(false); }
  };
  // Gone from the screen at once. It only comes back if removing it failed.
  const remove = async (v: Video) => {
    if (!user) return;
    const before = videos;
    setAsked(null);
    setVideos((all) => (all ?? []).filter((x) => x.id !== v.id));
    try {
      await removeVideo(user.id, v.id, v.ytId);
      setGone("Video removed. Your words stay.");
    } catch {
      setVideos(before);
      setGone("We couldn’t remove it. Check your internet, then try again.");
    }
  };
  const removeAll = async () => {
    if (!user) return;
    setBusy(true);
    const { data, error } = await supabase.from("watch_history").select("film_id, video_id").eq("user_id", user.id);
    let bad = error ? 1 : 0;
    for (const g of (data ?? []) as { film_id: string; video_id: string | null }[]) {
      const { error } = await supabase.rpc("forget_video", { _film_id: g.film_id, _video_id: g.video_id });
      if (error) bad++;
    }
    const { error: last } = await supabase.from("profiles").update({ last_video_id: null }).eq("user_id", user.id);
    setGone(bad || last ? "Some of it couldn’t be deleted. Please try again." : "Deleted. Your saved words are still here.");
    setBusy(false); setBin(false); void load();
  };
  const cross = (v: Video) => (
    <div className={`rm${asked === v.id ? " on" : ""}`} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setAsked((a) => (a === v.id ? null : a)); }} onKeyDown={(e) => { if (e.key === "Escape") setAsked(null); }}>
      {asked === v.id
        ? <button autoFocus onClick={(e) => { if (e.detail < 2) void remove(v); /* not on an accidental double tap */ }}>Remove video</button>
        : <button title="Remove video" aria-label={`Remove video: ${v.title}`} onClick={() => setAsked(v.id)}><X aria-hidden /></button>}
    </div>
  );

  const top = videos?.find((v) => v.watched) ?? videos?.[0];
  const inGroup = (v: Video) => group === "all" || (group === "easy" ? score[v.id] >= 19 : score[v.id] === 18);
  const rest = (videos ?? []).filter((v) => v.id !== top?.id || group !== "all").filter(inGroup);
  const more = ours.filter((o) => !videos?.some((v) => v.id === o.id));
  const adder = (
    <form className="add" onSubmit={add}>
      <input type="text" inputMode="url" aria-label="YouTube link" placeholder="Paste a YouTube link" value={url} onChange={(e) => setUrl(e.target.value)} />
      <button disabled={busy || !url.trim()}>{busy && !bin ? "Adding…" : "Add"}</button>
    </form>
  );
  const card = (v: Video, own: boolean) => (
    <div className="vid ph-no-capture" key={v.id}>
      <Link to={link(v)} aria-label={v.title}><span className="pic">{v.pic && <img src={v.pic} alt="" loading="lazy" />}{v.watched && v.long > 0 && <i style={{ width: `${Math.min(100, (v.at / v.long) * 100)}%` }} />}</span></Link>
      <div className="under"><Link to={link(v)} tabIndex={-1} aria-hidden><b translate="no">{v.title}</b></Link>
        <small>{own ? (score[v.id] !== undefined ? `You know ${score[v.id]} of 20 words` : left(v)) : v.long ? `${Math.round(v.long / 60)} minutes` : "Short video"}</small>
      </div>
      {own && cross(v)}
    </div>
  );
  const pic = top?.pic?.replace("/hqdefault.jpg", "/maxresdefault.jpg");

  return (
    <div className="fh dk myv">
      <Seo title="My videos" description="Carry on with your videos, or add one from YouTube." path="/my-videos" />
      <ProLockDialog open={locked} onOpenChange={setLocked} />
      <header className="top"><h1>My videos</h1><FilmTopLinks />
        <Link className="langpill" to="/profile?open=languages" aria-label="Change your language" translate="no">{LANGS[lang] ?? getLanguageLabel(lang)}</Link></header>
      <main>
        {top ? (
          <section className="last ph-no-capture" key={top.id}>
            <Link className="pic" to={link(top)} tabIndex={-1} aria-hidden>{top.pic && <img src={pic!} alt="" onError={(e) => { if (e.currentTarget.src !== top.pic) e.currentTarget.src = top.pic!; }} onLoad={(e) => { if (e.currentTarget.naturalWidth <= 120 && e.currentTarget.src !== top.pic) e.currentTarget.src = top.pic!; }} />}
              {top.watched && top.long > 0 && <i style={{ width: `${Math.min(100, (top.at / top.long) * 100)}%` }} />}</Link>
            {cross(top)}
            <div className="tx"><h2 translate="no">{top.title}</h2>
              <p>{left(top)}.{saved[top.id] ? ` You saved ${saved[top.id]} word${saved[top.id] === 1 ? "" : "s"}.` : ""}{score[top.id] !== undefined ? ` You know ${score[top.id]} of 20 words.` : ""}</p>
              <div className="bt"><Link className="go" to={link(top)} onClick={() => track("video_carry_on", { language: lang, watched: top.watched })}>{!top.watched ? "Watch it" : left(top) === "Watched to the end" ? "Watch it again" : "Carry on"}</Link><Link className="b2" to="/flashcards">Practise words</Link></div></div>
          </section>
        ) : (
          <section className="last none">
            {videos ? <><img src="/brand/chameleon-side.webp" alt="" /><h2>Add your first video</h2><p>Any YouTube video in the language you’re learning.</p>{adder}</>
              : <h2>{failed ? "Your videos didn’t load" : "Finding your videos…"}</h2>}
            {failed && !videos && <div className="bt"><button className="go" onClick={() => void load()}>Try again</button></div>}
          </section>
        )}
        {top && adder}
        <p className="say" role="status">{say}</p>
        {user && <div className="hw"><HomeworkCard /></div>}

        {(videos?.length ?? 0) > 1 && <>
          {videos!.some((v) => score[v.id] >= 18) && <div className="tabs" role="group" aria-label="Which videos">
            {([["all", "All"], ["easy", "Easy now"], ["right", "Just right"]] as [Group, string][]).map(([k, t]) => <button key={k} aria-pressed={group === k} onClick={() => setGroup(k)}>{t}</button>)}</div>}
          <section className="s1"><h2>My videos</h2>
            {group !== "all" && <p className="sub">{group === "easy" ? "You know at least 19 of every 20 words" : "You know 18 of every 20 words"}</p>}
            {rest.length ? <div className="vids">{rest.map((v) => card(v, true))}</div> : <p className="sub">None yet. Practise a few words, then look again.</p>}</section>
        </>}
        {more.length > 0 && <section className="s1"><h2>Try one of ours</h2><div className="vids">{more.map((v) => card(v, false))}</div></section>}

        <section className="end"><div><h2>Want a film?</h2><p>See films and series at your level.</p></div><Link className="b2" to="/discover">Find a film</Link></section>
        <div className="links">{videos?.some((v) => v.watched) && <button onClick={() => setBin(true)}>Delete my watch history</button>}</div>
      </main>

      <dialog ref={box} aria-label="Delete" onClose={() => setBin(false)}>
        {bin && <div className="ask"><h2>Delete all your watch history?</h2>
          <p>Every video you’ve watched, in every language. Your saved words stay. If someone set you a video as homework, it will show as not started. You can’t undo this.</p>
          <div className="bt"><button className="stop" disabled={busy} onClick={() => void removeAll()}>{busy ? "Deleting…" : "Delete"}</button><button className="b2" disabled={busy} onClick={() => setBin(false)}>Keep it</button></div></div>}
      </dialog>
      <p className={`gone${gone ? " on" : ""}`} role="status">{gone}</p>
      <FilmTabs />
    </div>
  );
}
