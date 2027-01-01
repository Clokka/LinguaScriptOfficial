import { useState, useEffect, useCallback, useRef } from "react";
import { FlashcardReview } from "@/components/FlashcardReview";
import { WordsHome } from "@/components/WordsHome";
import { fiveToday } from "@/lib/fiveToday";
import { takeForCards } from "@/lib/wordLists";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { getGuestWords } from "@/lib/guestWords";
import { DeckState, isReviewDue, normalizeToken } from "@/lib/vocab";
import { useTour } from "@/contexts/TourContext";
import { useXp } from "@/contexts/XpContext";
import { consumeReinforcementPending } from "@/lib/dailyVideo";
import { useLanguage } from "@/contexts/LanguageContext";
import { toast } from "sonner";

export interface SavedWord {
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

type DeckKey = "red" | "orange" | "green";

const Flashcards = () => {
  const { user, loading: authLoading } = useAuth();
  const { active: tourActive } = useTour();
  const { award } = useXp();
  const { learningLanguage, setLearningLanguage } = useLanguage();
  const [allCards, setAllCards] = useState<SavedWord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeDeck, setActiveDeck] = useState<DeckKey | null>(null);
  const [reviewCards, setReviewCards] = useState<SavedWord[]>([]);
  // How many words each deck won in the session that just closed: the decks show it as "+3".
  const [gained, setGained] = useState<Partial<Record<DeckKey, number>>>({});
  const before = useRef<Record<DeckKey, number> | null>(null);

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

  // ?five=today (Friends, "Do mine"): only the 5 words you share with your buddy today. ?five=list: the words just picked in Lists.
  const fiveDone = useRef(false);
  useEffect(() => {
    if (loading || fiveDone.current || !freshCards.current) return;
    const which = new URLSearchParams(window.location.search).get("five");
    if (which !== "today" && which !== "list") return;
    fiveDone.current = true;
    window.history.replaceState(null, "", window.location.pathname);
    if (which === "list") {
      const want = takeForCards(), cards = allCards.filter((c) => want.has(normalizeToken(c.word)));
      if (cards.length) { setReviewCards(cards); setActiveDeck((cards[0].state ?? "red") as DeckKey); }
      return;
    }
    void fiveToday((learningLanguage || "fr").toLowerCase()).then((five) => {
      const cards = five.map((w) => allCards.find((c) => normalizeToken(c.word) === normalizeToken(w.w))).filter(Boolean) as SavedWord[];
      if (!cards.length) return;
      setReviewCards(cards);
      setActiveDeck((cards[0].state ?? "red") as DeckKey);
    });
  }, [loading, allCards, learningLanguage]);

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
    before.current ??= { ...counts };
    return (
      <div className="min-h-screen px-4 py-5" style={{ background: "#09090B" }}>
        <FlashcardReview
          cards={flashcardData}
          onCardReviewed={(id, patch) => {
            setAllCards((prev) => prev.map((card) => (card.id === id ? { ...card, ...patch } : card)));
            setReviewCards((prev) => prev.map((card) => (card.id === id ? { ...card, ...patch } : card)));
          }}
          onClose={() => {
            const was = before.current;
            before.current = null;
            if (was) setGained({ red: counts.red - was.red, orange: counts.orange - was.orange, green: counts.green - was.green });
            setActiveDeck(null); setReviewCards([]);
            window.scrollTo(0, 0);
          }}
        />
      </div>
    );
  }

  return (
    <WordsHome
      cards={allCards} gained={gained} lang={(learningLanguage || "fr").toLowerCase()} signedIn={!!user}
      loading={loading} error={loadError} refresh={() => fetchCards(false)} openDeck={openDeck}
      startWith={(cards) => { setReviewCards(tourActive ? cards.slice(0, 1) : cards); setActiveDeck((cards[0]?.state ?? "red") as DeckKey); }}
    />
  );
};

export default Flashcards;
