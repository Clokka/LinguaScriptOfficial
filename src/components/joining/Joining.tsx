// The new joining flows inside the site: saves the words, the goal and the language, then account or films.
import { useEffect, useRef, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useCookieGap } from "@/components/gift/useCookieGap";
import { useLanguage, PENDING_LANGUAGE_KEY } from "@/contexts/LanguageContext";
import { languageProps, setPerson, track } from "@/lib/analytics";
import { supabase } from "@/integrations/supabase/client";
import { trackAll } from "@/lib/experiments";
import { applyGuestOnboarding, rememberGuestOnboarding } from "@/lib/guestOnboarding";
import { migrateGuestWords, saveGuestWord } from "@/lib/guestWords";
import { mountJoining, type FlowId } from "./flows";
import "./joining.css";

export default function Joining({ flow, onOther }: { flow: FlowId; onOther: (language: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const { setLearningLanguage } = useLanguage();
  const cookies = useCookieGap();
  // The flow is built once, so it reads the newest values from here.
  const now = useRef({ user, navigate, setLearningLanguage, onOther });
  now.current = { user, navigate, setLearningLanguage, onOther };

  // Someone who joined before goes straight in, as on the usual onboarding.
  useEffect(() => {
    if (!user) return;
    void supabase.from("profiles").select("onboarded").eq("user_id", user.id).maybeSingle().then(({ data }) => {
      if (data?.onboarded) navigate("/discover", { replace: true });
    });
  }, [user, navigate]);

  useEffect(() => {
    if (loading || !box.current) return;
    return mountJoining(box.current, flow, {
      onWord: ([word, translation, reading], language, context) => {
        saveGuestWord({ word, translation, pronunciation: reading ?? "", ipa: "", language, context });
        track("word_saved", { language, source: "joining", flow });
      },
      onStep: (step, language) => {
        track("onboarding_step_completed", { step, flow, language });
        if (step === "language" && language) track("onboarding_language_chosen", { ...languageProps({ native: "en", learning: language }), flow });
      },
      onOther: (language) => now.current.onOther(language),
      onDone: async (a, next) => {
        const { user, navigate, setLearningLanguage } = now.current;
        try { localStorage.setItem(PENDING_LANGUAGE_KEY, a.language); } catch { /* ignore */ }
        rememberGuestOnboarding({ native: "en", target: a.language, level: "beginner", mode: "fluency", school: "", wordGoal: a.wordGoal, goal: a.goalText, interests: [], showOnLeaderboard: false });
        // Their own words stay out of the tracking: only which kind of goal.
        track("onboarding_completed", { flow, goal: a.goal, language: a.language, guest: !user, next });
        if (user) trackAll("signup", { goal: a.goal });
        setPerson({ goal: a.goal });
        setLearningLanguage(a.language);
        if (user) { await applyGuestOnboarding(user.id); await migrateGuestWords(user.id); }
        navigate(!user && next === "account" ? "/auth?mode=signup&next=/discover" : "/discover");
      },
    }, !!now.current.user);
  }, [flow, loading]);

  return <main ref={box} className="jf" style={{ "--cookies": `${cookies}px` } as CSSProperties} />;
}
