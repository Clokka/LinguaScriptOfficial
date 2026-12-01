import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Loader2, Sparkles, ChevronRight, RefreshCw } from "lucide-react";
import { ExperienceNav, MovingWords } from "@/components/premium/ExperienceNav";
import { ChameleonMascot } from "@/components/ChameleonMascot";
import "@/components/premium/cinema.css";
import { PageLoading } from "@/components/PageLoading";
import { motion } from "framer-motion";
import { GlassCard, CountUp } from "@/components/premium";
import { Button } from "@/components/ui/button";
import { FlashcardReview } from "@/components/FlashcardReview";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { ScanPageButton } from "@/components/ScanPageButton";
import { STORE_LINKS } from "@/components/landing/StoreBadges";
import { getGuestWords } from "@/lib/guestWords";
import { DeckState, isReviewDue, normalizeToken } from "@/lib/vocab";
import { cn } from "@/lib/utils";
import { useTour } from "@/contexts/TourContext";
import { useXp } from "@/contexts/XpContext";
import { consumeReinforcementPending } from "@/lib/dailyVideo";
import { ActiveLanguageBadge } from "@/components/ActiveLanguageBadge";
import { LevelBadge } from "@/components/LevelBadge";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "sonner";
import { loadFrequencyCoverage, headlineBand, type CoverageBand } from "@/lib/frequencyCoverage";

function CommonWordsBadge({ language }: { language: string }) {
  const [bands, setBands] = useState<CoverageBand[]>([]);
  useEffect(() => {
    let alive = true;
    loadFrequencyCoverage(language).then((b) => alive && setBands(b));
    return () => { alive = false; };
  }, [language]);
  const h = headlineBand(bands);
  const pct = h && h.total ? Math.min(100, Math.round((h.known / h.total) * 100)) : 0;
  return (
    <div className="shrink-0 w-16 rounded-xl border border-primary/30 bg-primary/10 px-2 py-2 text-center">
      <p className="text-sm font-bold tabular-nums text-foreground leading-none">
        {h ? h.known : 0}<span className="text-muted-foreground font-medium">/{h ? h.band : 50}</span>
      </p>
      <div className="mt-2 h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1 text-[10px] text-muted-foreground leading-none">known</p>
    </div>
  );
}

interface SavedWord {
  id: string;
  word: string;
  translation: string;
  pronunciation: string;
  ipa: string;
  context: string;
  contextTranslation?: string;
  language?: string;
  next_review: string;
  review_count: number;
  state: DeckState;
  times_correct: number;
  is_phrase?: boolean;
  ease_factor?: number;
  interval_days?: number;
  image_url?: string | null;
  lemma?: string | null;
  lemma_translation?: string | null;
  is_inflected?: boolean;
  grammar_note?: string | null;
  pos?: string | null;
  /** When the card last changed colour (red → orange → green). */
  state_changed_at?: string | null;
}

interface StarterDeck {
  id: string;
  slug: string;
  name: string;
  emoji: string;
  description: string;
  language: string;
  card_count: number;
}

type DeckKey = "red" | "orange" | "green";

const DECK_GRADIENT: Record<DeckKey, [string, string]> = {
  red: ["#FF453A", "#B3150D"],
  orange: ["#FF9F0A", "#E2550B"],
  green: ["#34C759", "#14853A"],
};

const DECK_CONFIG: Record<DeckKey, { label: string; subtitle: string; color: string; emoji: string; cta: string }> = {
  red:    { label: "UNKNOWN",  subtitle: "Newly saved words",   color: "#FF3B30", emoji: "🔴", cta: "Review" },
  orange: { label: "LEARNING", subtitle: "Strengthening words", color: "#FF8A00", emoji: "🟠", cta: "Review" },
  green:  { label: "KNOWN",    subtitle: "Acquired words",      color: "#34C759", emoji: "🟢", cta: "Browse" },
};

const Flashcards = () => {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { active: tourActive } = useTour();
  const { award } = useXp();
  const { learningLanguage, setLearningLanguage } = useLanguage();
  const [allCards, setAllCards] = useState<SavedWord[]>([]);
  const [starterDecks, setStarterDecks] = useState<StarterDeck[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeDeck, setActiveDeck] = useState<DeckKey | null>(null);
  const [reviewCards, setReviewCards] = useState<SavedWord[]>([]);

  // True once cards came from the database (not just the on-device cache).
  const freshCards = useRef(false);
  // A ?lang= link has been checked (switched, or not one of the learner's languages).
  const [langLinkChecked, setLangLinkChecked] = useState(
    () => !new URLSearchParams(window.location.search).get("lang"),
  );
  const fetchCards = useCallback(async (showSpinner = true) => {
    // Until we know who this is, keep the spinner: treating a signed-in learner
    // as a guest showed "0 cards · Get the Chrome Extension" on every visit.
    if (authLoading) return;
    setLoadError(null);
    if (!user) {
      const guest = getGuestWords();
      setAllCards(guest as unknown as SavedWord[]);
      setLoading(false);
      return;
    }
    // Show the last copy of this deck instantly, then refresh from the server.
    const cacheKey = `ls.cards.${user.id}.${learningLanguage || "all"}`;
    freshCards.current = false;
    let hadCache = false;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) { setAllCards(JSON.parse(cached)); setLoading(false); hadCache = true; }
    } catch { /* ignore */ }
    if (showSpinner && !hadCache) setLoading(true);

    if (learningLanguage) {
      const key = `ls.focusTopUp.${user.id}.${learningLanguage}`;
      const today = new Date().toDateString();
      if (localStorage.getItem(key) !== today) {
        void (async () => { try {
          const { topUpDailyNew } = await import("@/lib/focusDeck");
          const r = await topUpDailyNew(user.id, learningLanguage);
          if (r) {
            localStorage.setItem(key, today);
            window.dispatchEvent(new Event("ls:words-saved"));
          }
        } catch (e) { console.warn("[focusDeck]", e); } })();
      }
    }
    // Large accounts exceed the 1,000-row window: get the count with the first
    // page, then fetch every other page at the same time.
    const pageSize = 1000;
    const page = (from: number, withCount = false) => {
      let q = supabase
        .from("saved_words")
        .select("id, word, translation, pronunciation, ipa, context, language, next_review, review_count, state, times_correct, is_phrase, ease_factor, interval_days, image_url, lemma, lemma_translation, is_inflected, grammar_note, created_at, state_changed_at, pos", withCount ? { count: "exact" } : undefined)
        .eq("user_id", user.id)
        .order("next_review", { ascending: true, nullsFirst: true })
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);
      if (learningLanguage) q = q.eq("language", learningLanguage);
      return q;
    };
    const first = await page(0, true);
    if (first.error) {
      console.error("Flashcards fetch failed", first.error);
      setLoadError(first.error.message);
      toast.error("Couldn't load your flashcards", { description: first.error.message });
      setLoading(false);
      return;
    }
    const rows: SavedWord[] = [...((first.data as SavedWord[]) || [])];
    const total = first.count ?? rows.length;
    if (total > pageSize) {
      const rest = await Promise.all(
        Array.from({ length: Math.ceil(total / pageSize) - 1 }, (_, i) => page((i + 1) * pageSize)),
      );
      for (const r of rest) if (!r.error) rows.push(...((r.data as SavedWord[]) || []));
    }
    // Coming from the video word counter: today's new words go first.
    if (new URLSearchParams(window.location.search).get("focus") === "today") {
      const start = new Date();
      start.setHours(0, 0, 0, 0);
      const isToday = (r: any) => r.created_at && new Date(r.created_at) >= start;
      rows.sort((a, b) => Number(isToday(b)) - Number(isToday(a)));
    }
    setAllCards(rows);
    freshCards.current = true;
    setLoading(false);
    try { localStorage.setItem(cacheKey, JSON.stringify(rows)); } catch { /* storage full: skip */ }
    setStarterDecks([]);
  }, [user, authLoading, learningLanguage]);

  // ?lang=fr (the Chrome extension's "Open your French flashcards" link) opens
  // that language's deck, if it's one of the learner's own languages.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const lang = (params.get("lang") || "").toLowerCase();
    if (!user) return;
    if (!lang || lang === learningLanguage) { setLangLinkChecked(true); return; }
    let cancelled = false;
    supabase
      .from("language_profiles")
      .select("language")
      .eq("user_id", user.id)
      .eq("language", lang)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data) setLearningLanguage(lang);
        setLangLinkChecked(true);
      }, () => { if (!cancelled) setLangLinkChecked(true); });
    return () => { cancelled = true; };
    // Only when the page opens or the account changes; switching language
    // afterwards on this page must not be undone by the link.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  useEffect(() => {
    void fetchCards();
    const refresh = () => { void fetchCards(false); };
    window.addEventListener("ls:words-saved", refresh);
    return () => window.removeEventListener("ls:words-saved", refresh);
  }, [fetchCards]);

  // Realtime: re-fetch when the extension (or any other client) inserts a new
  // word OR changes a word's state (red → orange → green). Listening to both
  // events keeps deck counts and card colors in sync across every open tab,
  // device, and the Chrome extension without a manual refresh.
  // Requires saved_words to be in the supabase_realtime publication.
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel("saved_words_ext_inserts")
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "saved_words",
        filter: `user_id=eq.${user.id}`,
      }, () => fetchCards(false))
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "saved_words",
        filter: `user_id=eq.${user.id}`,
      }, () => fetchCards(false))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, fetchCards]);

  // Reinforcement bonus when user arrives from "Review now" CTA after a video.
  useEffect(() => {
    if (consumeReinforcementPending()) {
      award("reinforcement");
    }
  }, [award]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await fetchCards(false);
    setRefreshing(false);
  };

  const counts: Record<DeckKey, number> = {
    red: allCards.filter((c) => (c.state ?? "red") === "red").length,
    orange: allCards.filter((c) => c.state === "orange").length,
    green: allCards.filter((c) => c.state === "green").length,
  };

  // During the guided tour we deliberately scope each deck to a single card
  // (the freshly-saved tour word, which sits at the top thanks to the
  // state_changed_at desc order) so the user can always reach the
  // "review-close" step regardless of how big their real deck is.
  const openDeck = (deck: DeckKey) => {
    const cards = allCards.filter((c) => (c.state ?? "red") === deck);
    // A word that just moved up (red → orange, orange → green) goes to the
    // front of its new deck, so it's practised while it's fresh instead of
    // waiting behind older cards. Red keeps its due-date order.
    if (deck !== "red") {
      const movedAt = (c: SavedWord) => (c.state_changed_at ? Date.parse(c.state_changed_at) : 0);
      cards.sort((a, b) => movedAt(b) - movedAt(a));
    }
    setReviewCards(tourActive ? cards.slice(0, 1) : cards);
    setActiveDeck(deck);
  };

  // ?deck=red|orange|green opens that deck straight away (the phone widget's
  // squares); ?deck=gold opens the green words whose review is due (its gold strip).
  // ?word=maison (the lock-screen "do you remember it?" card, the gold widget,
  // any notification) opens THAT word's flashcard first, whatever its colour,
  // then the rest of the deck — a notification must always lead to its word.
  const deckLinkDone = useRef(false);
  useEffect(() => {
    if (loading || deckLinkDone.current) return;
    const params = new URLSearchParams(window.location.search);
    const deck = params.get("deck");
    const wordParam = params.get("word");
    if (!deck && !wordParam) return;

    let match: SavedWord | undefined;
    if (wordParam) {
      const key = normalizeToken(wordParam);
      const same = (s?: string | null) => !!s && normalizeToken(s) === key;
      match = allCards.find((c) => same(c.word)) ?? allCards.find((c) => same(c.lemma));
      // Not found yet: wait for the ?lang= switch and the real database copy
      // (the instant on-device copy can be old) before giving up.
      if (!match && user && (!langLinkChecked || !freshCards.current)) return;
    }

    deckLinkDone.current = true;
    params.delete("deck");
    params.delete("word");
    const rest = params.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));

    if (wordParam) {
      if (match) {
        const state = (match.state ?? "red") as DeckKey;
        // The word first, then the other cards it belongs with.
        const others = deck === "gold"
          ? allCards.filter((c) => c.id !== match!.id && isReviewDue(c))
          : allCards.filter((c) => c.id !== match!.id && (c.state ?? "red") === state);
        setReviewCards(tourActive ? [match] : [match, ...others]);
        setActiveDeck(state);
        return;
      }
      toast(`“${wordParam}” isn't in your flashcards on this account`, {
        description: "Showing your words that are ready to review instead.",
      });
    }

    if (deck === "red" || deck === "orange" || deck === "green") {
      if (counts[deck] > 0) openDeck(deck);
    } else if (deck === "gold" || wordParam) {
      const due = allCards.filter((c) => isReviewDue(c));
      if (due.length) {
        setReviewCards(tourActive ? due.slice(0, 1) : due);
        setActiveDeck("green");
      }
    }
    // Once, after the cards load; openDeck/counts read the same allCards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, allCards, langLinkChecked]);

  const phraseCount = allCards.filter((c) => c.is_phrase).length;

  const flashcardData = reviewCards.map((c) => ({
    id: c.id,
    word: c.word,
    translation: c.translation,
    pronunciation: c.pronunciation,
    ipa: c.ipa,
    context: c.context,
    contextTranslation: c.contextTranslation,
    language: c.language,
    state: (c.state ?? "red") as DeckState,
    times_correct: c.times_correct ?? 0,
    is_phrase: !!c.is_phrase,
    ease_factor: c.ease_factor,
    interval_days: c.interval_days,
    review_count: c.review_count,
    next_review: c.next_review,
    state_changed_at: c.state_changed_at,
    image_url: c.image_url,
    lemma: c.lemma,
    lemma_translation: c.lemma_translation,
    is_inflected: c.is_inflected,
    grammar_note: c.grammar_note,
    pos: c.pos,
  }));

  if (activeDeck && flashcardData.length > 0) {
    return (
      <div className="min-h-screen bg-background px-4 py-8">
        <FlashcardReview
          cards={flashcardData}
          onCardReviewed={(id, patch) => {
            setAllCards((prev) => prev.map((card) => (card.id === id ? { ...card, ...patch } : card)));
            setReviewCards((prev) => prev.map((card) => (card.id === id ? { ...card, ...patch } : card)));
          }}
          onClose={() => { setActiveDeck(null); setReviewCards([]); }}
        />
      </div>
    );
  }

  return (
    <div className="ls-cinema min-h-screen bg-background">
      <header className="sticky top-0 z-20 bg-background/80 backdrop-blur-xl border-b border-border">
        <div className="flex items-center gap-3 px-6 py-3">
          <Button data-tour="page-back" variant="ghost" size="icon" onClick={() => navigate("/discover")}>
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <h1 className="text-lg font-bold text-foreground">Flashcards</h1>
          <div className="ml-auto flex items-center gap-2">
            <LevelBadge />
            <Button
              variant="ghost"
              size="icon"
              onClick={handleManualRefresh}
              disabled={refreshing}
              title="Refresh deck counts"
            >
              <RefreshCw className={cn("w-4 h-4", refreshing && "animate-spin")} />
            </Button>
            <ActiveLanguageBadge />
          </div>
        </div>
      </header>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-10">
        <ExperienceNav flashcardsOnly />
        <div><p className="text-xs font-semibold text-warning">YOUR VOCABULARY</p><h2 className="mt-3 text-3xl font-bold">Meet it. Remember it.</h2></div>
        <MovingWords />
        {loading ? (
          <PageLoading />
        ) : (
          <>
            {loadError && (
              <section className="glass-panel-strong rounded-2xl p-4 border-destructive/40">
                <p className="text-sm font-semibold text-destructive">Flashcards could not be fetched.</p>
                <p className="text-xs text-muted-foreground mt-1">{loadError}</p>
              </section>
            )}
            {allCards.length === 0 && (
              <section className="glass-panel-strong rounded-3xl p-8 text-center space-y-4">
                <div className="text-5xl">🧩</div>
                <h2 className="text-xl font-bold">No saved words yet</h2>
                <p className="text-muted-foreground max-w-md mx-auto">
                  Save words on Netflix using the LinguaScript Chrome extension to add flashcards here, or photograph a book page where you circled words.
                </p>
                <ScanPageButton onSaved={() => fetchCards(false)} />
                <Button asChild variant="default" size="lg">
                  <a
                    href={STORE_LINKS.chrome}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Get the Chrome Extension
                  </a>
                </Button>
              </section>
            )}
            {/* 3 deck cards */}
            <section>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-2xl font-bold">Your Decks</h2>
                <ScanPageButton onSaved={() => fetchCards(false)} className="ml-auto mr-3" />
                {phraseCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-400/40">
                    💜 {phraseCount} phrase{phraseCount === 1 ? "" : "s"} saved
                  </span>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                {(Object.keys(DECK_CONFIG) as DeckKey[]).map((key, i) => {
                  const cfg = DECK_CONFIG[key];
                  const n = counts[key];
                  const disabled = n === 0;
                  const [a, b] = DECK_GRADIENT[key];
                  if (disabled) {
                    return (
                      <GlassCard key={key} data-tour={`deck-${key}`} accent={key} className="flex min-h-[200px] flex-col gap-3 p-7" aria-label={`${cfg.label}: no cards yet`}>
                        <ChameleonMascot tier={key} className="ls-deck-mascot" />
                        <div className="text-xs font-bold tracking-[0.2em]" style={{ color: a }}>{cfg.label}</div>
                        <div className="text-5xl font-black leading-none text-foreground">0</div>
                        <div className="text-sm text-muted-foreground">{cfg.subtitle}</div>
                        <div className="mt-auto text-sm text-muted-foreground">Tap a word in any video to start</div>
                      </GlassCard>
                    );
                  }
                  return (
                    <motion.button
                      key={key}
                      data-tour={`deck-${key}`}
                      onClick={() => openDeck(key)}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 * i, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                      className="ls-deck ls-press ls-shine flex min-h-[200px] flex-col gap-3 p-7 text-left"
                      style={{ ["--deck-a" as string]: a, ["--deck-b" as string]: b }}
                    >
                      <span className="ls-orb" aria-hidden />
                      <ChameleonMascot tier={key} className="ls-deck-mascot" />
                      <div className="relative text-xs font-bold tracking-[0.2em] opacity-90">{cfg.label}</div>
                      <div className="relative text-5xl font-black leading-none drop-shadow-sm"><CountUp value={n} /></div>
                      <div className="relative text-sm opacity-90">{cfg.subtitle}</div>
                      <div className="relative mt-auto inline-flex w-fit items-center gap-1 rounded-full bg-black/15 px-3 py-1.5 text-sm font-semibold backdrop-blur">
                        {cfg.cta} <ChevronRight className="w-4 h-4" />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </section>

            {/* Most common words deck */}
            <GlassCard
              as="button"
              accent="green"
              onClick={() => navigate("/flashcards/common")}
              className="ls-press flex w-full items-center gap-4 p-5 text-left"
            >
              <CommonWordsBadge language={learningLanguage || "fr"} />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-foreground">Most common words</p>
                <p className="text-sm text-muted-foreground">Learn the words you'll hear most, in order.</p>
              </div>
              <ChevronRight className="w-5 h-5 shrink-0 text-muted-foreground" />
            </GlassCard>

            {/* Starter decks */}
            {false && starterDecks.length > 0 && (
              <section>
                <div className="flex items-center gap-2 mb-4">
                  <Sparkles className="w-5 h-5 text-primary" />
                  <h2 className="text-2xl font-bold">Starter Decks</h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {starterDecks.map((d) => (
                    <button
                      key={d.id}
                      onClick={() => navigate(`/flashcards/starter/${d.slug}`)}
                      className="glass-panel-strong rounded-2xl p-5 text-left hover:scale-[1.01] transition-transform flex items-center gap-4"
                    >
                      <div className="text-4xl">{d.emoji}</div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-foreground truncate">{d.name}</div>
                        <div className="text-sm text-muted-foreground truncate">{d.description}</div>
                        <div className="text-xs text-muted-foreground mt-1">{d.card_count} cards</div>
                      </div>
                      <ChevronRight className="w-5 h-5 text-muted-foreground" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Flashcards;
