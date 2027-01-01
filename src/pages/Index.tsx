import { isGift } from "@/lib/giftLink";
import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import LiveHome from "@/components/landing/LiveHome";
import { supabase } from "@/integrations/supabase/client";
import { applyGuestOnboarding } from "@/lib/guestOnboarding";
import { PageLoading } from "@/components/PageLoading";
import { AppWelcome, isInApp } from "@/components/AppWelcome";

// Root route: unauthenticated visitors get the homepage published in HQ
// (LiveHome; falls back to the built-in LandingPageTest) — or, inside the phone app,
// the app's own welcome screens (AppWelcome).
// Authenticated users go to /home (the learner home, "remote control") — unless they've never completed
// onboarding (e.g. brand-new Google sign-ups), in which case they are
// sent through the onboarding flow first.
const isHomePreview = () => /[?&](lp|sitepreview)=/.test(window.location.search);

const Index = () => {
  const { user, loading } = useAuth();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setOnboarded(null);
      return;
    }
    (async () => {
      // Redeem any school invite captured before an OAuth redirect.
      const invite = localStorage.getItem("pendingSchoolInvite");
      if (invite) {
        localStorage.removeItem("pendingSchoolInvite");
        await supabase.rpc("accept_school_invite", { _token: invite });
      }
      const pendingNext = localStorage.getItem("pendingAuthNext");
      if (pendingNext) localStorage.removeItem("pendingAuthNext");

      const { data } = await supabase
        .from("profiles")
        .select("onboarded, cef_level")
        .eq("user_id", user.id)
        .maybeSingle();
      // A guest who already finished onboarding before signing in keeps
      // their answers instead of being onboarded again.
      const done = Boolean((data as any)?.onboarded || (data as any)?.cef_level)
        || await applyGuestOnboarding(user.id);
      if (!cancelled) {
        // Only same-origin app paths are honoured.
        setNext(pendingNext && pendingNext.startsWith("/") && !pendingNext.startsWith("//") ? pendingNext : null);
        setOnboarded(done);
      }
    })().catch(() => { if (!cancelled) setOnboarded(false); });
    return () => {
      cancelled = true;
    };
  }, [user]);

  // HQ and Studio previews (?sitepreview=1, ?lp=…) show the homepage even to signed-in team members.
  if (isHomePreview()) return <LiveHome />;
  if (loading) return <PageLoading />;
  if (!user) return isInApp() ? <AppWelcome /> : <LiveHome />;
  if (onboarded === null) return <PageLoading />;
  return <Navigate to={onboarded || isGift(next) ? next ?? "/home" : "/onboarding"} replace />;
};


export default Index;
