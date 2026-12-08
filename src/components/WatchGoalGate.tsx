// Daily watch-time gate: goal of N words = N minutes of watching per day.
// Once today's watch time reaches the goal, the video pauses and learners
// must leave the player — to review their cards or go back — like the demo.
// After reviewing (all orange/red cards turned green) learners can unlock an
// extra 10 minutes per review session so they don't get permanently blocked.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Layers, Play } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { useAuth } from "@/hooks/useAuth";
import { shouldShowWatchGoal } from "@/lib/watchGoal";

// One watch timer per language per day: Chinese minutes don't use up Japanese.
const key = (language: string) =>
  `ls-watch-seconds-${new Date().toISOString().slice(0, 10)}-${(language || "").toLowerCase()}`;

// Track how many extra bonus sessions have been granted today (each review = +10 min).
const bonusKey = (language: string) =>
  `ls-watch-bonus-${new Date().toISOString().slice(0, 10)}-${(language || "").toLowerCase()}`;

interface Props {
  goal: number;
  playerRef: React.MutableRefObject<any>;
  savedToday?: number;
  /** Orange words still needing review; 0 means all reviewed = unlock more watching. */
  orangeCount?: number;
  /** The video's language; each language gets its own daily minutes. */
  language: string;
}

export function WatchGoalGate({ goal, playerRef, savedToday = 0, orangeCount, language }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const secondsRef = useRef<number>(0);
  const bonusRef = useRef<number>(0);

  // Load this language's seconds so far today (and again if the language changes).
  useEffect(() => {
    try {
      secondsRef.current = Number(localStorage.getItem(key(language)) || 0);
      bonusRef.current = Number(localStorage.getItem(bonusKey(language)) || 0);
    } catch { secondsRef.current = 0; bonusRef.current = 0; }
  }, [language]);

  // Base limit + 10 extra minutes per bonus unlock earned today.
  const baseLimit = Math.max(1, goal) * 60;
  const getLimitWithBonus = () => baseLimit + bonusRef.current * 600;

  // "Save one first" lets them keep watching until a word is saved.
  const [grace, setGrace] = useState(false);
  const graceRef = useRef(false);
  graceRef.current = grace && savedToday === 0;

  // Whether all orange/red cards are reviewed (unlock available).
  const allReviewed = orangeCount === 0;

  useEffect(() => {
    const id = setInterval(() => {
      let playing = false;
      try { playing = playerRef.current?.getPlayerState?.() === 1; } catch { /* player unavailable */ }
      if (!playing) return;
      secondsRef.current += 1;
      try { localStorage.setItem(key(language), String(secondsRef.current)); } catch { /* storage blocked */ }
      if (secondsRef.current >= getLimitWithBonus() && !graceRef.current) {
        try { playerRef.current?.pauseVideo?.(); } catch { /* noop */ }
        setOpen(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [baseLimit, playerRef, language]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => { try { playerRef.current?.pauseVideo?.(); } catch { /* player unavailable */ } }, 500);
    return () => clearInterval(id);
  }, [open, playerRef]);

  if (!open) return null;

  const noWords = savedToday === 0;
  if (noWords) {
    return createPortal(
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/90 backdrop-blur-md p-6">
        <div className="w-full max-w-sm rounded-2xl border border-[#FBBF24]/50 bg-card p-6 text-center">
          <div className="flex justify-center"><BrandMark variant="pin" size={48} /></div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#FBBF24]">
            One more thing
          </p>
          <h2 className="mt-1 text-2xl font-bold text-foreground">Save one word first</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            You've watched your {goal} {goal === 1 ? "minute" : "minutes"} but saved no words yet. Tap a word with an orange ring to save it.
          </p>
          <button
            onClick={() => {
              setGrace(true);
              setOpen(false);
              try { playerRef.current?.playVideo?.(); } catch { /* noop */ }
            }}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#FBBF24] py-3 font-semibold text-background"
          >
            Keep watching and save one
          </button>
          <button
            onClick={() => navigate("/discover")}
            className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-border py-3 font-semibold text-foreground"
          >
            Skip today
          </button>
        </div>
      </div>,
      document.body,
    );
  }

  // All cards reviewed — unlock 10 more minutes and resume immediately.
  const handleKeepWatching = () => {
    bonusRef.current += 1;
    try { localStorage.setItem(bonusKey(language), String(bonusRef.current)); } catch { /* noop */ }
    setOpen(false);
    try { playerRef.current?.playVideo?.(); } catch { /* noop */ }
  };

  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="watch-goal-title" className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/90 backdrop-blur-md p-6">
      <div className="w-full max-w-sm rounded-lg border border-primary/40 bg-card p-6 text-center">
        <div className="flex justify-center"><BrandMark variant="pin" size={48} /></div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[#34C759]">
          Daily watch goal done
        </p>
        <h2 id="watch-goal-title" className="mt-1 text-2xl font-bold text-foreground">
          {goal} {goal === 1 ? "minute" : "minutes"} watched today
        </h2>

        {allReviewed ? (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              All your cards are green 🦎 You've earned 10 more minutes of watching!
            </p>
            <button
              onClick={handleKeepWatching}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#34C759] py-3 font-semibold text-background"
            >
              <Play className="h-5 w-5" /> Keep watching (+10 min)
            </button>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-muted-foreground">
              Time to lock in your words. Review your cards to turn them green — then you can keep watching.
            </p>
            <button
              onClick={() => navigate("/flashcards?focus=today")}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-[#34C759] py-3 font-semibold text-background"
            >
              <Layers className="h-5 w-5" /> Review cards
            </button>
          </>
        )}

        <button
          onClick={() => navigate("/discover")}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-border py-3 font-semibold text-foreground"
        >
          <ArrowLeft className="h-5 w-5" /> Back
        </button>
      </div>
    </div>, document.body,
  );
}
