// /teacher/clips/new — set a clip lesson for a group.
// Accepts a LinguaScript /watch/<id> link or any YouTube link. A new YouTube
// video is added as a private film (only the teacher and their class can open
// it) and its subtitles are saved now, so students don't need Pro. Due dates flow into Google Calendar through the
// private feed (/teacher/calendar).
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { track } from "@/lib/analytics";
import { useTeacher } from "@/lib/classroom/teacherData";
import { lessonTemplateUrl } from "@/lib/classroom/calendar";
import { useAuth } from "@/hooks/useAuth";
import { LANGUAGES, getLanguageLabel, subtitlesLookLikeWrongLanguage } from "@/lib/languages";
import { ensureSubtitleTracks } from "@/lib/subtitleSync";
import { Icon, PageHeader, cardCls, inputCls, outlineBtn, primaryBtn } from "./ui";

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;
const YT_RE = /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/i;

const STEPS = ["Adding the video", "Getting the subtitles", "Sending it to your class"];

function Progress({ step }: { step: number }) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 rounded-2xl border border-[#34C759]/40 p-4">
      {STEPS.map((label, i) => (
        <p key={label} className={`m-0 text-sm ${i <= step ? "text-white" : "text-[#8E8E98]"}`}>
          <span aria-hidden className="mr-2 inline-block w-4">{i < step ? "✓" : i === step ? "●" : "○"}</span>{label}{i === step && "…"}
        </p>
      ))}
      {/* Subtitle-shaped bars that pulse while we work. */}
      <div aria-hidden className="flex flex-col items-center gap-1.5 rounded-xl bg-black/50 py-4">
        {["w-3/5", "w-2/5"].map((w, i) => (
          <span key={w} className={`h-2.5 rounded-full bg-[#34C759]/60 motion-safe:animate-pulse ${w}`} style={{ animationDelay: `${i * 300}ms` }} />
        ))}
      </div>
      <p className="m-0 text-xs text-[#8E8E98]">This can take a little while. Keep this page open.</p>
    </div>
  );
}

type Found = { id: string; title: string } | { error: string };

async function findFilm(link: string, language: string, userId: string, onSubtitles: () => void): Promise<Found> {
  const yt = link.match(YT_RE)?.[1];
  if (yt) return findOrAddYouTube(yt, language, userId, onSubtitles);
  const uuid = link.match(UUID_RE)?.[0];
  if (uuid) {
    const { data } = await supabase.from("films").select("id, title").eq("id", uuid).maybeSingle();
    return data ?? { error: "That LinguaScript video wasn't found." };
  }
  return { error: "Paste a YouTube link or a LinguaScript video link (linguascript.co.uk/watch/…)." };
}

async function findOrAddYouTube(ytId: string, language: string, userId: string, onSubtitles: () => void): Promise<Found> {
  const url = `https://www.youtube.com/watch?v=${ytId}`;
  // Reuse a library film, or one this teacher already added in this language.
  const { data: rows, error: findError } = await supabase.from("films").select("id, title, is_public")
    .eq("url", url).eq("language", language).or(`is_public.eq.true,created_by.eq.${userId}`);
  if (findError) return { error: findError.message };
  let film = rows?.find((r) => r.is_public) ?? rows?.[0];

  if (!film) {
    let title = "YouTube video";
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`);
      if (res.ok) title = (await res.json()).title || title;
    } catch { /* the title is nice to have */ }
    const { data, error } = await supabase.from("films").insert({
      title, url, thumbnail_url: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
      language, is_public: false, created_by: userId,
    }).select("id, title, is_public").single();
    if (error || !data) return { error: error?.message || "Couldn't add that video." };
    film = data;
  }

  if (!film.is_public) {
    onSubtitles();
    const noSubs = `Couldn't get ${getLanguageLabel(language)} subtitles for that video. Check the video language and that it has captions. (Loading a brand new video also needs Pro and has a daily limit.)`;
    try {
      // Same language twice = only save the original track; each student's
      // translation is made when they watch.
      const { primary } = await ensureSubtitleTracks({
        filmId: film.id, videoId: ytId, primaryLanguage: language, secondaryLanguage: language,
      });
      if (!primary.length || subtitlesLookLikeWrongLanguage(primary, language)) return { error: noSubs };
    } catch {
      return { error: noSubs };
    }
  }
  return film;
}

export default function TeacherNewClip() {
  const { groups, reload } = useTeacher();
  const { toast } = useToast();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [groupId, setGroupId] = useState(params.get("group") || groups[0]?.school_id || "");
  const [link, setLink] = useState(params.get("video") || "");
  const [language, setLanguage] = useState("en");
  const [note, setNote] = useState("");
  const [due, setDue] = useState("");
  const [time, setTime] = useState("18:00");
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<{ title: string; filmId: string; group: string; dueAt: Date | null } | null>(null);

  const save = async () => {
    if (!groupId || !user) return;
    setBusy(true);
    setStep(0);
    const film = await findFilm(link.trim(), language, user.id, () => setStep(1));
    if ("error" in film) { setBusy(false); toast({ title: "Couldn't use that video", description: film.error, variant: "destructive" }); return; }
    const dueAt = due ? new Date(`${due}T${time || "23:59"}:00`) : null;
    setStep(2);
    const { error } = await supabase.rpc("create_class_assignment", {
      _school_id: groupId, _film_id: film.id, _note: note.trim() || null, _due_at: dueAt ? dueAt.toISOString() : null,
    });
    setBusy(false);
    if (error) { toast({ title: "Couldn't set the clip", description: error.message, variant: "destructive" }); return; }
    track("teacher_clip_created", { has_due_date: !!dueAt });
    await reload();
    setDone({ title: film.title, filmId: film.id, group: groups.find((g) => g.school_id === groupId)?.name || "your group", dueAt });
  };

  if (done) {
    return (
      <section className={`${cardCls} mx-auto flex w-full max-w-xl flex-col gap-4 p-8`}>
        <span className="text-xs font-bold uppercase tracking-[0.08em] text-[#34C759]">Clip set</span>
        <h1 className="m-0 text-[28px] font-extrabold tracking-[-0.02em]">{done.title}</h1>
        <p className="m-0 text-[15px] text-[#A1A1AA]">
          Students in {done.group} see it in My classes now{done.dueAt ? `, due ${done.dueAt.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}` : ""}.
          They're told you can see their progress on this video only.
        </p>
        <div className="flex flex-wrap gap-2.5">
          <a className={primaryBtn} target="_blank" rel="noreferrer"
            href={lessonTemplateUrl({ clipTitle: done.title, group: done.group, filmId: done.filmId })}>
            <Icon.calendar />Add to a lesson in Google Calendar
          </a>
          <Link to={`/watch/${done.filmId}`} className={outlineBtn}>Check the video</Link>
          <Link to="/teacher/clips" className={outlineBtn}>See clip lessons</Link>
          <button type="button" className={outlineBtn} onClick={() => { setDone(null); setLink(""); setNote(""); setDue(""); }}>Set another</button>
        </div>
      </section>
    );
  }

  return (
    <>
      <PageHeader title="New clip lesson" sub="Short videos work best: 1–3 minutes students can watch twice until the words turn green." />
      <form className={`${cardCls} flex max-w-2xl flex-col gap-5 p-6`} onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
          Group
          <select className={inputCls} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
            {groups.map((g) => <option key={g.school_id} value={g.school_id}>{g.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
          Video link
          <input className={inputCls} value={link} required onChange={(e) => setLink(e.target.value)}
            placeholder="https://www.youtube.com/watch?v=…" />
          <span className="text-xs font-normal">Paste any YouTube link with subtitles.</span>
        </label>
        {YT_RE.test(link) && (
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
            Language spoken in the video
            <select className={inputCls} value={language} onChange={(e) => setLanguage(e.target.value)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
          Note for students (optional)
          <input className={inputCls} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Watch twice and save 5 words" />
        </label>
        <div className="flex flex-wrap gap-4">
          <label className="flex flex-[1_1_200px] flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
            Due date (optional)
            <input className={inputCls} type="date" value={due} onChange={(e) => setDue(e.target.value)} />
          </label>
          <label className="flex flex-[1_1_140px] flex-col gap-1.5 text-[13px] font-medium text-[#8E8E98]">
            Due time
            <input className={inputCls} type="time" value={time} disabled={!due} onChange={(e) => setTime(e.target.value)} />
          </label>
        </div>
        {busy && <Progress step={step} />}
        <div className="flex flex-wrap gap-2.5">
          <button type="submit" className={primaryBtn} disabled={busy || !link.trim() || !groupId}><Icon.plus />{busy ? "Adding video…" : "Set clip"}</button>
          <button type="button" className={outlineBtn} onClick={() => navigate(-1)}>Cancel</button>
        </div>
      </form>
    </>
  );
}
