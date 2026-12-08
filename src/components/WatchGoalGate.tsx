// One review reminder per learner, language and day; never a permanent watch lock.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Layers, Play } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { shouldShowWatchGoal } from "@/lib/watchGoal";

const day = () => new Date().toISOString().slice(0, 10);
const key = (language: string) => `ls-watch-seconds-${day()}-${language.toLowerCase()}`;
interface Props {
  goal: number;
  playerRef: React.MutableRefObject<any>;
  savedToday?: number;
  language: string;
}
export function WatchGoalGate({ goal, playerRef, language }: Props) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const seconds = useRef(0);
  const pending = useRef(0);
  const acknowledged = useRef(false);
  const reminderKey = `ls-watch-reminder-${user?.id ?? "guest"}-${language.toLowerCase()}-${day()}`;

  useEffect(() => {
    setOpen(false);
    pending.current = 0;
    try {
      seconds.current = Number(localStorage.getItem(key(language)) || 0);
      acknowledged.current = localStorage.getItem(reminderKey) === "1";
    } catch { seconds.current = 0; acknowledged.current = false; }
    let alive = true;
    const refresh = async () => {
      if (!user || !language) return;
      const { count, error } = await supabase.from("saved_words")
        .select("id", { count: "exact", head: true }).eq("user_id", user.id)
        .eq("language", language).in("state", ["red", "orange"]);
      // A failed count must not trap the learner in a review loop.
      if (!alive || error) return;
      pending.current = count ?? 0;
      if (pending.current === 0) setOpen(false);
    };
    void refresh();
    window.addEventListener("focus", refresh);
    window.addEventListener("ls:words-saved", refresh);
    return () => {
      alive = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("ls:words-saved", refresh);
    };
  }, [language, user?.id, reminderKey]);

  useEffect(() => {
    const id = setInterval(() => {
      let playing = false;
      try { playing = playerRef.current?.getPlayerState?.() === 1; } catch { /* player unavailable */ }
      if (!playing) return;
      seconds.current += 1;
      try { localStorage.setItem(key(language), String(seconds.current)); } catch { /* storage unavailable */ }
      if (shouldShowWatchGoal(seconds.current, goal, pending.current, acknowledged.current)) {
        try { playerRef.current?.pauseVideo?.(); } catch { /* player unavailable */ }
        setOpen(true);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [goal, language, playerRef]);

  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => { try { playerRef.current?.pauseVideo?.(); } catch { /* player unavailable */ } }, 500);
    return () => clearInterval(id);
  }, [open, playerRef]);

  const dismiss = () => {
    acknowledged.current = true;
    try { localStorage.setItem(reminderKey, "1"); } catch { /* in-memory acknowledgement still works */ }
    setOpen(false);
  };
  if (!open) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="watch-goal-title" className="fixed inset-0 z-[9999] flex items-center justify-center bg-background/90 backdrop-blur-md p-6">
      <div className="w-full max-w-sm rounded-lg border border-primary/40 bg-card p-6 text-center">
        <div className="flex justify-center"><BrandMark variant="pin" size={48} /></div>
        <p className="mt-4 text-xs font-semibold uppercase text-primary">Daily watch goal done</p>
        <h2 id="watch-goal-title" className="mt-1 text-2xl font-bold text-foreground">{goal} {goal === 1 ? "minute" : "minutes"} watched today</h2>
        <p className="mt-2 text-sm text-muted-foreground">Review your new words, or keep watching.</p>
        <Button className="mt-5 w-full gap-2" onClick={() => { dismiss(); navigate("/flashcards"); }}><Layers className="h-5 w-5" />Review cards</Button>
        <Button variant="outline" className="mt-2 w-full gap-2" onClick={() => { dismiss(); try { playerRef.current?.playVideo?.(); } catch { /* player unavailable */ } }}><Play className="h-5 w-5" />Keep watching</Button>
        <Button variant="ghost" className="mt-2 w-full gap-2" onClick={() => { dismiss(); navigate("/home"); }}><ArrowLeft className="h-5 w-5" />Back</Button>
      </div>
    </div>, document.body,
  );
}
