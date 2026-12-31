// Plan, sign-in with Google and YouTube. Opened from "My account" on the Me page (src/pages/Profile.tsx).
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useSubscription } from "@/hooks/useSubscription";
import { ManageBillingButton } from "@/components/ManageBillingButton";
import { Button } from "@/components/ui/button";
import {
  startYouTubeConnect, youtubeConnectEnabled, captureYouTubeConnection, getYouTubeConnectionStatus,
  subscribeToLanguageChannels, YT_CONNECT_RETURN_PARAM, YT_CONNECT_RETURN_VALUE, type YouTubeConnectionStatus,
} from "@/lib/youtubeConnect";

function Billing() {
  const navigate = useNavigate();
  const { isPro, source, expiresAt, cancelAtPeriodEnd, hasBillingAccount, isLifetime, loading } = useSubscription();
  if (loading) return null;
  const until = expiresAt ? new Date(expiresAt).toLocaleDateString() : "";
  return (
    <section>
      <h3 className="font-bold">Your plan</h3>
      <p className="mb-3 text-sm text-muted-foreground">
        {!isPro ? "You're on the free plan."
          : isLifetime ? (source === "admin_grant" ? "Pro, a gift with no end date." : "Pro, for life. Nothing to renew.")
          : cancelAtPeriodEnd ? `Pro. It ends ${until || "at the end of this billing period"}.`
          : `Pro. It renews ${until || "automatically"}.`}
      </p>
      {/* Manage billing shows whenever a billing account exists, even if Pro lapsed: Stripe still has the customer. */}
      {hasBillingAccount ? <ManageBillingButton className="border-border text-foreground" />
        : !isPro && <Button variant="outline" className="w-full" onClick={() => navigate("/upgrade")}>See Pro plans</Button>}
    </section>
  );
}

export function AccountPanel({ language, interests }: { language: string; interests: string[] }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [yt, setYt] = useState<YouTubeConnectionStatus>({ connected: false, connectedAt: null, channelCount: 0 });
  const [busy, setBusy] = useState("");
  const google = !!user?.identities?.some((i) => i.provider === "google");

  const subscribe = async () => {
    setBusy("subscribe");
    const { results, errors, error } = await subscribeToLanguageChannels(language, interests);
    setBusy("");
    if (error) return void toast({ title: "Couldn't add the channels", description: error, variant: "destructive" });
    const n = results.filter((r) => r.subscribed).length;
    toast({ title: n ? `Added ${n} channel${n === 1 ? "" : "s"}` : "You already have them all", description: errors.length ? `${errors.length} didn't work. Try again later.` : undefined });
    setYt(await getYouTubeConnectionStatus());
  };
  useEffect(() => { if (user) void getYouTubeConnectionStatus().then(setYt); }, [user]);
  // Back from YouTube's own sign-in: keep the permission it gave us, then add the channels straight away.
  useEffect(() => {
    if (!user || params.get(YT_CONNECT_RETURN_PARAM) !== YT_CONNECT_RETURN_VALUE) return;
    setParams((p) => { p.delete(YT_CONNECT_RETURN_PARAM); return p; }, { replace: true });
    void (async () => {
      const got = await captureYouTubeConnection();
      if (!got.ok) return void toast({ title: "YouTube didn't connect", description: got.error, variant: "destructive" });
      toast({ title: "YouTube connected" });
      setYt(await getYouTubeConnectionStatus());
      if (language) await subscribe();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, params]);

  const linkGoogle = async () => {
    setBusy("google");
    const { error } = await (supabase.auth as any).linkIdentity({ provider: "google", options: { redirectTo: `${window.location.origin}/profile` } });
    if (error) { toast({ title: "Couldn't link Google", description: error.message, variant: "destructive" }); setBusy(""); }
  };
  const connectYt = async () => {
    setBusy("yt");
    const { error } = await startYouTubeConnect(google);
    if (error) { toast({ title: "Couldn't connect YouTube", description: error, variant: "destructive" }); setBusy(""); }
  };

  return (
    <div className="space-y-6">
      <section><h3 className="font-bold">Email</h3><p className="break-all text-sm text-muted-foreground">{user?.email}</p></section>
      <Billing />
      <section>
        <h3 className="font-bold">Google</h3>
        <p className="mb-3 text-sm text-muted-foreground">{google ? "Linked. You can sign in with Google." : "Link Google to sign in faster next time."}</p>
        {!google && <Button variant="outline" className="w-full" disabled={busy === "google"} onClick={linkGoogle}>{busy === "google" ? "Connecting…" : "Link Google"}</Button>}
      </section>
      {(yt.connected || youtubeConnectEnabled()) && (
        <section>
          <h3 className="font-bold">YouTube</h3>
          <p className="mb-3 text-sm text-muted-foreground">{yt.connected ? `Connected. ${yt.channelCount} channel${yt.channelCount === 1 ? "" : "s"} added.` : "We can add channels in the language you're learning, matched to what you like."}</p>
          <Button variant="outline" className="w-full" disabled={!!busy} onClick={yt.connected ? subscribe : connectYt}>{busy ? "One moment…" : yt.connected ? "Refresh channels" : "Connect YouTube"}</Button>
        </section>
      )}
    </div>
  );
}
