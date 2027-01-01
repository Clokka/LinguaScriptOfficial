import { useState, useEffect, useMemo, useRef, type CSSProperties, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { X, Undo2, SlidersHorizontal, Volume2, Trophy } from "lucide-react";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { DeckState, promote, applySrsReview, nextReviewInterval, syncLemmaState } from "@/lib/vocab";
import { useXp } from "@/contexts/XpContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { bumpActivity } from "@/lib/activityLog";
import { isPlaceholderMeaning, translateWord } from "@/lib/browserTranslate";
import { getLanguageLabel } from "@/lib/languages";
import { toast } from "sonner";
import { playDing } from "@/lib/sound";
import { track } from "@/lib/analytics";
import "./FlashcardReview.css";

/**
 * The review session, in the "Proposed" format from the flashcard mock-up:
 * 10 cards at a time, a fixed Again / Good / Easy row that shows when each card
 * comes back, swipe or key gestures, a missed card returning a few cards later,
 * undo, sound on the learning-language side, and mixed-in listening and typing
 * cards. The review rules themselves (promote, the 5-minute / 1 / 3 / 7 / 14 /
 * 30-day ladder) live in packages/core and are only called from here.
 */

export type Direction = "learn-to-native" | "native-to-learn";
const DIR_KEY = "flashcardDirection";
const AUTO_KEY = "flashcardAutoSound";
const MIX_KEY = "flashcardMixed";
const SESSION_SIZE = 10;

/** Kept for existing imports. The Proposed session always shows text cards. */
export type CardType = "text" | "image";

const COLOUR: Record<DeckState, string> = { red: "#FF3B30", orange: "#FF8A00", green: "#34C759" };

type Grade = "again" | "good" | "easy";
type Kind = "flip" | "listen" | "type";
interface Plan { kind: Kind; options?: string[] }
interface Moved { id: string; word: string; from: DeckState; to: DeckState; days: number }
interface Stats { first: number; againCount: number; correct: number; wrong: number; moved: Moved[]; total: number }
interface Snap { queue: string[]; stats: Stats; missed: string[]; cardId: string; prev: Partial<FlashcardData> }

interface FlashcardData {
  id: string;
  word: string;
  translation: string;
  pronunciation: string;
  ipa: string;
  context?: string;
  contextTranslation?: string;
  language?: string;
  state?: DeckState;
  times_correct?: number;
  is_phrase?: boolean;
  ease_factor?: number;
  interval_days?: number;
  review_count?: number;
  next_review?: string | null;
  state_changed_at?: string | null;
  image_url?: string | null;
  lemma?: string | null;
  lemma_translation?: string | null;
  is_inflected?: boolean;
  grammar_note?: string | null;
  pos?: string | null;
}

interface FlashcardReviewProps {
  cards: FlashcardData[];
  onClose: () => void;
  onCardReviewed?: (
    id: string,
    patch: Pick<FlashcardData, "state" | "times_correct"> & { state_changed_at?: string },
  ) => void;
  className?: string;
}

const usable = (c: FlashcardData) => !!c.translation && !isPlaceholderMeaning(c.translation, c.word);

const shuffle = <T,>(xs: T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Plans one session: the card ids, and which cards are listening or typing ones. */
function buildSession(all: FlashcardData[], start: number, mixed: boolean) {
  const slice = all.slice(start, start + SESSION_SIZE);
  const meanings = Array.from(new Set(slice.filter(usable).map((c) => c.translation)));
  const plan: Record<string, Plan> = {};
  slice.forEach((c, i) => {
    plan[c.id] = { kind: "flip" };
    if (!mixed || !usable(c)) return;
    const others = meanings.filter((m) => m !== c.translation);
    if (i % 5 === 2 && others.length >= 2) {
      plan[c.id] = { kind: "listen", options: shuffle([c.translation, others[0], others[1]]) };
    } else if (i % 5 === 4) {
      plan[c.id] = { kind: "type" };
    }
  });
  return { ids: slice.map((c) => c.id), plan };
}

const emptyStats = (total: number): Stats => ({ first: 0, againCount: 0, correct: 0, wrong: 0, moved: [], total });

/** "5 min" for the first gold review, otherwise days. */
const previewLabel = (days: number) => (days === 0 ? "5 min" : days === 1 ? "1 day" : `${days} days`);

/** Accent-tolerant, article-tolerant comparison for typed answers. */
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/^(le|la|l'|les|un|une)\s+/, "").trim();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A short window of the example sentence around the learning word. */
function excerpt(text: string, word: string, max = 120) {
  if (text.length <= max) return text;
  const i = text.toLowerCase().indexOf(word.toLowerCase());
  if (i < 0) return text.slice(0, max).trimEnd() + "…";
  const start = Math.max(0, Math.min(i - 40, text.length - max));
  return (start > 0 ? "…" : "") + text.slice(start, start + max).trim() + (start + max < text.length ? "…" : "");
}

function highlight(text: string, word: string, colour: string) {
  if (!word) return text;
  const parts = text.split(new RegExp(`(${escapeRe(word)})`, "gi"));
  return parts.map((p, i) =>
    i % 2 === 1
      ? <mark key={i} className="fcp-hit" style={{ color: colour }}>{p}</mark>
      : <span key={i}>{p}</span>,
  );
}

const Dot = ({ state }: { state: DeckState }) => (
  <span className="fcp-dot" style={{ background: COLOUR[state] }} aria-hidden="true" />
);

export const FlashcardReview = ({ cards: initialCards, onClose, onCardReviewed, className }: FlashcardReviewProps) => {
  const { user } = useAuth();
  const { award } = useXp();
  const { languageContext, speak } = useLanguage();

  const [cards, setCards] = useState<FlashcardData[]>(initialCards);
  useEffect(() => { setCards(initialCards); }, [initialCards]);

  const [settings, setSettings] = useState(() => ({
    direction: ((localStorage.getItem(DIR_KEY) as Direction) || "native-to-learn") as Direction,
    autoSound: localStorage.getItem(AUTO_KEY) !== "0",
    mixed: localStorage.getItem(MIX_KEY) !== "0",
  }));
  useEffect(() => { localStorage.setItem(DIR_KEY, settings.direction); }, [settings.direction]);
  useEffect(() => { localStorage.setItem(AUTO_KEY, settings.autoSound ? "1" : "0"); }, [settings.autoSound]);
  useEffect(() => { localStorage.setItem(MIX_KEY, settings.mixed ? "1" : "0"); }, [settings.mixed]);

  // Session state
  const [first] = useState(() => buildSession(initialCards, 0, settings.mixed));
  const [sessionStart, setSessionStart] = useState(0);
  const [plan, setPlan] = useState<Record<string, Plan>>(first.plan);
  const [queue, setQueue] = useState<string[]>(first.ids);
  const [stats, setStats] = useState<Stats>(() => emptyStats(Math.min(SESSION_SIZE, initialCards.length)));
  const [missed, setMissed] = useState<string[]>([]);
  const [history, setHistory] = useState<Snap[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exit, setExit] = useState<"left" | "right" | "up" | null>(null);
  const [chip, setChip] = useState<{ key: number; word: string; from: DeckState; to: DeckState; days: number; again: boolean } | null>(null);
  const [answer, setAnswer] = useState<{ ok: boolean; picked?: string } | null>(null);
  const [typed, setTyped] = useState("");
  const [sheet, setSheet] = useState(false);
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const promotedRef = useRef(0);
  const awardedRef = useRef(false);
  const [nativeLang, setNativeLang] = useState("en");

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("native_language")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        const n = (data as { native_language?: string } | null)?.native_language?.toLowerCase();
        if (n) setNativeLang(n);
      });
  }, [user]);

  const current = queue.length ? cards.find((c) => c.id === queue[0]) : undefined;
  const finished = !current;
  const kind: Kind = current ? plan[current.id]?.kind ?? "flip" : "flip";
  const cardLang = (current?.language || languageContext || "").toLowerCase();
  const useLemma = !!current?.is_inflected && !!current?.lemma && current.lemma.toLowerCase() !== current.word.toLowerCase();
  const learningWord = current ? (useLemma ? current.lemma! : current.word) : "";
  const meaning = current
    ? useLemma && current.lemma_translation
      ? current.lemma_translation
      : isPlaceholderMeaning(current.translation, learningWord) ? "…" : current.translation
    : "";
  const colour = COLOUR[(current?.state ?? "red") as DeckState];
  const learnLabel = getLanguageLabel(cardLang);
  const nativeLabel = getLanguageLabel(nativeLang);
  const dirLabel = settings.direction === "native-to-learn"
    ? `${nativeLabel} → ${learnLabel}`
    : `${learnLabel} → ${nativeLabel}`;

  // A card saved without a real meaning gets one the first time it is shown.
  const meaningFetchTried = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!current || !isPlaceholderMeaning(current.translation, current.word)) return;
    if (meaningFetchTried.current.has(current.id)) return;
    meaningFetchTried.current.add(current.id);
    const id = current.id;
    const from = current.language || languageContext || "";
    translateWord(
      (body) => supabase.functions.invoke("translate-word", { body }),
      current.word, current.context || "", from, nativeLang,
      { from: getLanguageLabel(from), to: getLanguageLabel(nativeLang) },
    )
      .then((t) => {
        if (isPlaceholderMeaning(t.translation, current.word)) return;
        setCards((prev) => prev.map((c) => (c.id === id ? { ...c, translation: t.translation } : c)));
        if (user && !id.startsWith("guest-")) {
          void supabase.from("saved_words").update({ translation: t.translation }).eq("id", id).eq("user_id", user.id);
        }
      })
      .catch(() => { /* tried again next session */ });
  }, [current, languageContext, nativeLang, user]);

  // Sound on a listening card plays by itself; on a flip card when the learning word is on the front.
  useEffect(() => {
    if (!current || !settings.autoSound) return;
    if (kind === "listen" || (kind === "flip" && settings.direction === "learn-to-native")) {
      speak(learningWord, cardLang);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const persist = (id: string, patch: Record<string, unknown>, attempt = 1) => {
    if (!user || id.startsWith("guest-")) return;
    const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    void Promise.resolve(
      // Supabase types the patch per column; the review patch is validated by the ladder rules above.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      supabase.from("saved_words").update(clean as any).eq("id", id).eq("user_id", user.id).select("id").maybeSingle(),
    )
      .then(({ data, error }) => {
        if (error) throw error;
        if (!data) throw new Error(`No saved_words row updated for ${id}`);
      })
      .catch((err) => {
        console.error("[SRS] failed to persist review", err);
        // Try once more after a short pause, then tell the learner so the deck isn't silently wrong.
        if (attempt < 2) { setTimeout(() => persist(id, patch, attempt + 1), 1500); return; }
        toast.error("Couldn't save that answer", {
          description: "Check your connection. The card may not move until it saves.",
          duration: 6000,
        });
      });
  };

  const logReview = () => {
    if (!user || !current) return;
    void bumpActivity(user.id, current.language || languageContext || "", { words_reviewed: 1 });
  };

  /** Daily level-up: first real session of the day tops XP up to the next level. */
  const maybeDailyLevelUp = (reviewed: number) => {
    if (reviewed < Math.min(5, SESSION_SIZE)) return;
    const today = new Date().toLocaleDateString("en-CA");
    try {
      if (localStorage.getItem("ls.lastLevelUpDay") === today) return;
    } catch { /* ignore */ }
    award("daily_goal_reached");
    track("daily_goal_reached", { reviewed });
  };

  const begin = (start: number) => {
    const built = buildSession(cards, start, settings.mixed);
    setSessionStart(start);
    setPlan(built.plan);
    setQueue(built.ids);
    setStats(emptyStats(built.ids.length));
    setMissed([]);
    setHistory([]);
    setFlipped(false);
    setRevealed(false);
    setAnswer(null);
    setTyped("");
    setBusy(false);
    setExit(null);
    promotedRef.current = 0;
    awardedRef.current = false;
  };

  // Session end: XP once per session, and a toast for words that reached green.
  useEffect(() => {
    if (!finished || awardedRef.current) return;
    awardedRef.current = true;
    award("session_end", { cards: stats.total });
    const promoted = promotedRef.current;
    if (promoted > 0) {
      const langDelta = Math.round((promoted / 5000) * 1000) / 10;
      toast.success(`+${promoted} word${promoted === 1 ? "" : "s"} learned`, {
        description: `+${langDelta}% language understanding · your saved videos just got easier.`,
        duration: 6000,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  /** Apply one answer: Again keeps the deck, Good moves one deck, Easy moves two (the core rules). */
  const grade = (g: Grade, how: "left" | "right" | "up") => {
    if (busy || !current) return;
    const card = current;
    const prevState = (card.state ?? "red") as DeckState;
    const correct = g !== "again";
    let newState: DeckState = prevState;
    if (correct) {
      newState = promote(prevState, true);
      if (g === "easy") newState = promote(newState, true);
    }
    const newTimes = (card.times_correct ?? 0) + (correct ? 1 : 0);
    const srs = applySrsReview(
      { ease_factor: card.ease_factor, interval_days: card.interval_days, review_count: card.review_count },
      correct,
      { wasGreen: prevState === "green", isGreen: newState === "green" },
    );
    const changedAt = newState !== prevState ? new Date().toISOString() : null;
    if (newState !== prevState) {
      const deckName = { red: "Red", orange: "Orange", green: "Green" } as const;
      toast(`Moved to ${deckName[newState]}`, {
        description: newState === "green" ? "Next review in 5 minutes" : undefined,
        duration: 1800,
      });
    }
    const patch = {
      state: newState,
      times_correct: newTimes,
      ...srs,
      ...(changedAt ? { state_changed_at: changedAt } : {}),
    };
    const prev: Partial<FlashcardData> = {
      state: card.state,
      times_correct: card.times_correct,
      ease_factor: card.ease_factor,
      interval_days: card.interval_days,
      review_count: card.review_count,
      next_review: card.next_review,
      state_changed_at: card.state_changed_at,
    };

    setHistory((h) => [...h.slice(-29), { queue, stats, missed, cardId: card.id, prev }]);
    setCards((prevCards) => prevCards.map((c) => (c.id === card.id ? { ...c, ...patch } : c)));
    onCardReviewed?.(card.id, {
      state: newState,
      times_correct: newTimes,
      ...(changedAt ? { state_changed_at: changedAt } : {}),
    });
    persist(card.id, patch);

    if (card.lemma && card.language && user && !card.id.startsWith("guest-")) {
      void syncLemmaState(user.id, card.language, card.lemma, card.id, newState)
        .then((result) => {
          if (!result || result.updatedIds.length === 0) return;
          setCards((prevCards) =>
            prevCards.map((c) => (result.updatedIds.includes(c.id) ? { ...c, state: result.target } : c)),
          );
        })
        .catch((err) => console.error("[SRS] failed to sync lemma siblings", err));
    }

    if (newState === "green" && prevState !== "green") {
      promotedRef.current += 1;
      track("word_turned_green", { language: card.language || "" });
    }
    track("flashcard_reviewed", { correct, from_state: prevState, to_state: newState, language: card.language || "" });
    playDing(correct ? "success" : "soft");
    logReview();
    award("review_card", { correct });
    maybeDailyLevelUp(stats.correct + stats.wrong + 1);

    const nextQueue = queue.slice(1);
    const wasMissed = missed.includes(card.id);
    const nextStats: Stats = {
      ...stats,
      correct: stats.correct + (correct ? 1 : 0),
      wrong: stats.wrong + (correct ? 0 : 1),
      againCount: stats.againCount + (correct ? 0 : 1),
      first: stats.first + (correct && !wasMissed ? 1 : 0),
      moved: correct
        ? [...stats.moved, { id: card.id, word: card.word, from: prevState, to: newState, days: srs.interval_days }]
        : stats.moved,
    };
    let nextMissed = missed;
    if (!correct) {
      // A missed card comes back a few cards later in this same session.
      nextQueue.splice(Math.min(3, nextQueue.length), 0, card.id);
      if (!wasMissed) nextMissed = [...missed, card.id];
    }

    setBusy(true);
    setExit(how);
    setChip({ key: Date.now(), word: card.word, from: prevState, to: newState, days: srs.interval_days, again: !correct });
    window.setTimeout(() => {
      setQueue(nextQueue);
      setStats(nextStats);
      setMissed(nextMissed);
      setFlipped(false);
      setRevealed(false);
      setAnswer(null);
      setTyped("");
      setExit(null);
      setBusy(false);
    }, 240);
  };

  // Listening and typing cards grade themselves after a short pause; this keeps the latest grade.
  const gradeRef = useRef(grade);
  gradeRef.current = grade;
  const gradeLater = (g: Grade, how: "left" | "right" | "up", ms: number) => {
    window.setTimeout(() => gradeRef.current(g, how), ms);
  };

  const undo = () => {
    if (busy || history.length === 0) return;
    const h = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setQueue(h.queue);
    setStats(h.stats);
    setMissed(h.missed);
    setFlipped(false);
    setRevealed(false);
    setAnswer(null);
    setTyped("");
    setCards((prev) => prev.map((c) => (c.id === h.cardId ? { ...c, ...h.prev } : c)));
    onCardReviewed?.(h.cardId, { state: (h.prev.state ?? "red") as DeckState, times_correct: h.prev.times_correct ?? 0 });
    persist(h.cardId, h.prev as Record<string, unknown>);
  };

  const reveal = () => {
    if (busy || !current || kind !== "flip") return;
    const next = !flipped;
    setFlipped(next);
    if (next) setRevealed(true);
    if (next && settings.autoSound && settings.direction === "native-to-learn") speak(learningWord, cardLang);
  };

  const choose = (opt: string) => {
    if (busy || answer || !current) return;
    const ok = opt === current.translation;
    setAnswer({ ok, picked: opt });
    speak(learningWord, cardLang);
    gradeLater(ok ? "good" : "again", ok ? "right" : "left", ok ? 900 : 1400);
  };

  const check = (e: FormEvent) => {
    e.preventDefault();
    if (busy || answer || !current) return;
    const ok = norm(typed) === norm(learningWord);
    setAnswer({ ok });
    speak(learningWord, cardLang);
    gradeLater(ok ? "good" : "again", ok ? "right" : "left", ok ? 900 : 1500);
  };

  /** "Too hard": move the card one deck down, due today, and take it out of this session. */
  const moveBack = () => {
    if (!current) return;
    const prevState = (current.state ?? "red") as DeckState;
    if (prevState === "red") return;
    const down: DeckState = prevState === "green" ? "orange" : "red";
    const now = new Date().toISOString();
    setCards((cs) => cs.map((c) => (c.id === current.id ? { ...c, state: down, state_changed_at: now } : c)));
    onCardReviewed?.(current.id, { state: down, times_correct: current.times_correct ?? 0, state_changed_at: now });
    persist(current.id, { state: down, next_review: new Date().toISOString().slice(0, 10), state_changed_at: now });
    toast(`Moved back to ${down === "orange" ? "Learning" : "Unknown"}`);
    setSheet(false);
    setQueue((q) => q.slice(1));
    setFlipped(false);
    setRevealed(false);
    setAnswer(null);
  };

  // Keyboard: space/enter reveal, 1-2-3 (or arrows) grade, U undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (!current || busy) return;
      if (e.key === "u" || e.key === "U") { undo(); return; }
      if (kind !== "flip") return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); reveal(); return; }
      if (!revealed) return;
      if (e.key === "1" || e.key === "ArrowLeft") grade("again", "left");
      else if (e.key === "2" || e.key === "ArrowRight") grade("good", "right");
      else if (e.key === "3" || e.key === "ArrowUp") grade("easy", "up");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Swipe: left = Again, right = Good, up = Easy, only once the card has been revealed.
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (busy || kind !== "flip") return;
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = { x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (Math.hypot(dx, dy) > 8) d.moved = true;
    if (d.moved && revealed) setDrag({ dx, dy: Math.min(0, dy) });
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d) return;
    if (!d.moved) { reveal(); return; }
    if (!revealed) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (dy < -90 && dy < -Math.abs(dx)) grade("easy", "up");
    else if (dx > 90) grade("good", "right");
    else if (dx < -90) grade("again", "left");
  };

  // What happens next, for the fixed Good / Easy buttons, from the real ladder.
  const previews = useMemo(() => {
    if (!current) return null;
    const prev = (current.state ?? "red") as DeckState;
    const good = promote(prev, true);
    const easy = promote(good, true);
    // Red and orange words: say the colour the word turns ("5 min" under Easy and "1 day" under Good looked swapped).
    const says = (to: DeckState) => (prev === "green" ? previewLabel(nextReviewInterval(current.interval_days, true, true, true)) : `turns ${to}`);
    return {
      good: says(good),
      easy: says(easy),
    };
  }, [current]);

  // ---------- finished ----------
  if (finished) {
    const left = cards.length - (sessionStart + SESSION_SIZE);
    return (
      <div className={cn("fcp", className)}>
        <div className="fcp-done">
          <Trophy className="fcp-trophy" aria-hidden="true" />
          <h2>Session done</h2>
          <p>
            {stats.total} words. {stats.first} right first time.{" "}
            {stats.againCount === 0
              ? "No misses."
              : `${stats.againCount} ${stats.againCount === 1 ? "miss" : "misses"} came back and were fixed.`}
          </p>
          {stats.moved.length > 0 && (
            <ul className="fcp-moves">
              {stats.moved.slice().reverse().map((m) => (
                <li key={m.id}>
                  <span translate="no">{m.word}</span>
                  <span className="fcp-arrow">
                    <Dot state={m.from} />→<Dot state={m.to} /> {previewLabel(m.days)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <div className="fcp-btns">
            {left > 0 && (
              <Button variant="hero" className="flex-1" onClick={() => begin(sessionStart + SESSION_SIZE)}>
                Next {Math.min(SESSION_SIZE, left)} words
              </Button>
            )}
            <Button variant="outline" className="flex-1" onClick={() => begin(0)}>
              Study again
            </Button>
          </div>
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </div>
      </div>
    );
  }

  // ---------- session ----------
  const doneCount = Math.max(0, stats.total - queue.length);
  const comingBack = queue.filter((id) => missed.includes(id)).length;
  const frontIsLearning = settings.direction === "learn-to-native";
  const exitTransform =
    exit === "left" ? "translate(-130%, 0) rotate(-14deg)"
      : exit === "right" ? "translate(130%, 0) rotate(14deg)"
      : exit === "up" ? "translate(0, -130%)"
      : undefined;
  const wrapStyle: CSSProperties = drag
    ? { transform: `translate(${drag.dx}px, ${drag.dy}px) rotate(${drag.dx / 18}deg)`, transition: "none" }
    : exit
      ? { transform: exitTransform, opacity: 0 }
      : {};

  const SoundButton = ({ big = false }: { big?: boolean }) => (
    <button
      type="button"
      className={cn("fcp-snd", big && "big")}
      aria-label="Play pronunciation"
      onClick={(e) => { e.stopPropagation(); speak(learningWord, cardLang); }}
    >
      <Volume2 className={big ? "w-8 h-8" : "w-5 h-5"} />
    </button>
  );

  const flipFace = current && (
    <>
      <div className="fcp-face">
        <span className="fcp-lbl">{frontIsLearning ? "Learning language" : "Your language"}</span>
        <p className="fcp-word" translate={frontIsLearning ? "no" : undefined} style={frontIsLearning ? { color: colour } : undefined}>
          {frontIsLearning ? learningWord : meaning || "—"}
        </p>
        {frontIsLearning && current.ipa && <p className="fcp-sub" translate="no">{current.ipa}</p>}
        {frontIsLearning && <SoundButton />}
        <p className="fcp-hint">{frontIsLearning ? "Tap to reveal the meaning" : "Tap to reveal the word"}</p>
      </div>
      <div className="fcp-face fcp-back">
        <span className="fcp-lbl">{frontIsLearning ? "Your language" : "Learning language"}</span>
        <p className="fcp-word" translate={frontIsLearning ? undefined : "no"} style={frontIsLearning ? undefined : { color: colour }}>
          {frontIsLearning ? meaning || "—" : learningWord}
        </p>
        {!frontIsLearning && current.ipa && <p className="fcp-sub" translate="no">{current.ipa}</p>}
        {!frontIsLearning && <SoundButton />}
        {current.context && (
          <>
            <span className="fcp-divider" />
            <p className="fcp-ex" translate="no">
              {highlight(excerpt(current.context, learningWord), learningWord, colour)}
            </p>
            {current.contextTranslation && <p className="fcp-ex-t">{current.contextTranslation}</p>}
          </>
        )}
      </div>
    </>
  );

  const listenFace = current && (
    <div className="fcp-face">
      <span className="fcp-lbl">Listen</span>
      <SoundButton big />
      <p className="fcp-hint">
        {answer
          ? <span className="fcp-revealed" translate="no" style={{ color: colour }}>{learningWord}</span>
          : "What does it mean?"}
      </p>
    </div>
  );

  const typeFace = current && (
    <div className="fcp-face">
      <span className="fcp-lbl">Type it in {learnLabel}</span>
      <p className="fcp-word">{meaning}</p>
      <p className="fcp-hint">
        {answer ? (answer.ok ? "Yes!" : `It was: ${learningWord}`) : "Accents are forgiven"}
      </p>
    </div>
  );

  return (
    <div className={cn("fcp", className)}>
      <div className="fcp-top">
        <button type="button" className="fcp-ib" onClick={onClose} aria-label="Close">
          <X className="w-5 h-5" />
        </button>
        <div className="fcp-segs" aria-hidden="true">
          {Array.from({ length: stats.total }, (_, i) => (
            <i key={i} className={i < doneCount ? "on" : i === doneCount ? "cur" : ""} />
          ))}
        </div>
        <button type="button" className="fcp-ib" onClick={undo} disabled={!history.length || busy} aria-label="Undo last answer">
          <Undo2 className="w-5 h-5" />
        </button>
        <button
          type="button"
          className="fcp-ib"
          onClick={() => setSheet((s) => !s)}
          aria-label="Settings"
          aria-expanded={sheet}
        >
          <SlidersHorizontal className="w-5 h-5" />
        </button>
      </div>

      {sheet && (
        <div className="fcp-sheet">
          <div className="fcp-row">
            <span>Direction</span>
            <div className="fcp-opt">
              <button
                type="button"
                aria-pressed={settings.direction === "native-to-learn"}
                onClick={() => setSettings((s) => ({ ...s, direction: "native-to-learn" }))}
              >
                {nativeLabel} → {learnLabel}
              </button>
              <button
                type="button"
                aria-pressed={settings.direction === "learn-to-native"}
                onClick={() => setSettings((s) => ({ ...s, direction: "learn-to-native" }))}
              >
                {learnLabel} → {nativeLabel}
              </button>
            </div>
          </div>
          <label className="fcp-switch">
            Play sound automatically
            <input
              type="checkbox"
              checked={settings.autoSound}
              onChange={(e) => setSettings((s) => ({ ...s, autoSound: e.target.checked }))}
            />
          </label>
          <label className="fcp-switch">
            Mix in listening and typing
            <input
              type="checkbox"
              checked={settings.mixed}
              onChange={(e) => {
                const mixed = e.target.checked;
                setSettings((s) => ({ ...s, mixed }));
                setPlan(buildSession(cards, sessionStart, mixed).plan);
              }}
            />
          </label>
          {current && (current.state ?? "red") !== "red" && (
            <button type="button" className="fcp-linkbtn" onClick={moveBack}>
              Too hard – move this word back a deck
            </button>
          )}
        </div>
      )}

      <div className="fcp-meta">
        <span>
          {queue.length} left{comingBack > 0 ? ` · ${comingBack} coming back` : ""}
        </span>
        <span>{dirLabel}</span>
      </div>

      <div className="fcp-stage">
        {chip && (
          <div key={chip.key} className="fcp-chip" aria-live="polite">
            <b translate="no">{chip.word}</b>
            <Dot state={chip.from} />→<Dot state={chip.to} />
            <span>{chip.again ? "back in a few cards" : `next ${previewLabel(chip.days)}`}</span>
          </div>
        )}

        {kind === "flip" && revealed && (
          <>
            <span className="fcp-swipe l" style={{ opacity: drag && drag.dx < 0 && Math.abs(drag.dx) > Math.abs(drag.dy) ? Math.min(1, -drag.dx / 90) : 0 }}>Don't know</span>
            <span className="fcp-swipe r" style={{ opacity: drag && drag.dx > 0 && drag.dx > -drag.dy ? Math.min(1, drag.dx / 90) : 0 }}>Good</span>
            <span className="fcp-swipe u" style={{ opacity: drag && -drag.dy > Math.abs(drag.dx) ? Math.min(1, -drag.dy / 90) : 0 }}>Easy</span>
          </>
        )}

        <div
          key={current?.id}
          className="fcp-wrap"
          style={wrapStyle}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { dragRef.current = null; setDrag(null); }}
        >
          {kind === "flip" && (
            <div className={cn("fcp-card", flipped && "is-flipped")} data-tour="flashcard">
              {flipFace}
            </div>
          )}
          {kind === "listen" && <div className="fcp-card">{listenFace}</div>}
          {kind === "type" && <div className="fcp-card">{typeFace}</div>}
        </div>
      </div>

      <div className="fcp-dock">
        {kind === "listen" && current && (
          <div className="fcp-choices">
            {(plan[current.id]?.options ?? []).map((opt) => {
              const isRight = opt === current.translation;
              const cls = answer
                ? isRight ? "right" : answer.picked === opt ? "wrong" : "dim"
                : "";
              return (
                <button key={opt} type="button" className={cn("fcp-choice", cls)} onClick={() => choose(opt)} disabled={!!answer}>
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {kind === "type" && (
          <form className="fcp-typeform" onSubmit={check}>
            <div className="fcp-typerow">
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                disabled={!!answer}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder={`Type the ${learnLabel} word`}
                aria-label="Your answer"
                translate="no"
              />
              <button type="submit" disabled={!!answer || !typed.trim()}>Check</button>
            </div>
            {cardLang === "fr" && !answer && (
              <div className="fcp-accents">
                {["é", "è", "ê", "à", "ç"].map((ch) => (
                  <button key={ch} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setTyped((t) => t + ch)}>
                    {ch}
                  </button>
                ))}
              </div>
            )}
          </form>
        )}

        {kind === "flip" && previews && (
          <>
            <div className={cn("fcp-grades", !revealed && "is-off")}>
              <button type="button" onClick={() => grade("again", "left")} disabled={!revealed || busy}>
                Don't know<small>see it again</small>
              </button>
              <button type="button" className="primary" onClick={() => grade("good", "right")} disabled={!revealed || busy}>
                Good<small>{previews.good}</small>
              </button>
              <button type="button" onClick={() => grade("easy", "up")} disabled={!revealed || busy}>
                Easy<small>{previews.easy}</small>
              </button>
            </div>
            <p className="fcp-tip">
              {revealed ? "Swipe: left Don't know · right Good · up Easy" : "Tap the card to reveal"}
            </p>
          </>
        )}
      </div>
    </div>
  );
};
