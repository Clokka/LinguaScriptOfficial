// /try: pick how long, make an account, and Pro is on for that long. Once per account (docs/sql/testers.sql).
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { PetHello } from "@/components/pets/PetHello";
import { useCookieGap } from "@/components/gift/useCookieGap";
import { petals } from "@/lib/petals";
import { track } from "@/lib/analytics";
import { Seo } from "@/components/Seo";
import "./discover.css";
import "./black.css";
import "./try.css";

const rpc = supabase.rpc.bind(supabase) as unknown as (fn: string, args?: Record<string, unknown>) => Promise<{ data: any; error: { message: string } | null }>;

const LENGTHS: [number, string][] = [[7, "1 week"], [14, "2 weeks"], [21, "3 weeks"], [30, "1 month"], [60, "2 months"], [90, "3 months"]];
const WHY: Record<string, string> = {
  paying: "You already pay for Pro, so you have everything. Thank you!",
  no_profile: "Your account isn’t quite ready. Please try again in a moment.",
};
const nice = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

export default function TryPro() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const gap = useCookieGap();
  const asked = Number(params.get("for"));
  const [days, setDays] = useState(LENGTHS.some(([d]) => d === asked) ? asked : 30);
  const [canEmail, setCanEmail] = useState(params.get("mail") === "1");
  const [busy, setBusy] = useState(params.get("go") === "1");
  const [error, setError] = useState("");
  const [done, setDone] = useState<{ ends: string | null; over: boolean } | null>(null);
  const [hello, setHello] = useState(0);
  const sent = useRef(false);
  const source = params.get("utm_source") ?? params.get("from") ?? "";
  const length = LENGTHS.find(([d]) => d === days)![1];

  const join = async () => {
    setError("");
    if (!user) {
      const q = new URLSearchParams({ for: String(days), go: "1" });
      if (canEmail) q.set("mail", "1");
      if (source) q.set("from", source);
      track("tester_picked", { days });
      navigate(`/auth?mode=signup&next=${encodeURIComponent(`/try?${q}`)}`);
      return;
    }
    setBusy(true);
    const { data, error: e } = await rpc("join_testers", { _days: days, _can_email: canEmail, _source: source || null });
    setBusy(false);
    setParams({}, { replace: true });
    if (e || !data?.ok) { setError(WHY[data?.error ?? ""] ?? "That didn’t work. Please try again."); return; }
    try { localStorage.removeItem("pendingAuthNext"); } catch { /* private window */ }
    setDone({ ends: data.ends_at, over: !!data.again && !!data.ends_at && Date.parse(data.ends_at) < Date.now() });
    if (!data.again) { track("tester_joined", { days }); setHello((n) => n + 1); void petals(); }
  };

  // Back from making an account: finish what they pressed. Someone who already tests sees their date.
  useEffect(() => {
    if (loading || sent.current) return;
    if (!user) { setBusy(false); return; }
    sent.current = true;
    if (params.get("go") === "1") { void join(); return; }
    void rpc("my_tester").then(({ data }) => { if (data) setDone({ ends: data.ends_at, over: data.over }); });
  }, [loading, user]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fh dk bk tp">
      <Seo title="Test LinguaScript Pro for free" description="Pick how long you want to test LinguaScript Pro, from 1 week to 3 months. It costs nothing." path="/try" />
      <main style={{ paddingBottom: gap ? 24 + gap : undefined }}>
        <div className="tp-pet">
          <span className="tp-say">{done ? "merci !" : "on essaie ?"}<small>{done ? "thank you!" : "shall we try?"}</small></span>
          <PetHello petId="chameleon" tone="green" hello={hello} />
        </div>
        {done ? (
          <>
            <h1>{done.over ? "Your test is over" : "You’re a tester"}</h1>
            <p className="tp-s">{done.over ? "Thank you for testing. You’re on the free plan now, and your words are still there." : done.ends ? <>Pro is on until <b>{nice(done.ends)}</b>.</> : "You already have Pro with no end date."}</p>
            <button type="button" className="big" onClick={() => window.location.assign("/")}>Start learning</button>
            <p className="tp-n">Something confusing or broken? <a href="https://www.instagram.com/linguascript_/" target="_blank" rel="noreferrer">Message us on Instagram</a>.</p>
          </>
        ) : (
          <>
            <h1>Test LinguaScript Pro for free</h1>
            <p className="tp-s">How long would you like to test it?</p>
            <div className="tp-pick" role="group" aria-label="How long">
              {LENGTHS.map(([d, name]) => <button key={d} type="button" className="pill" aria-pressed={d === days} disabled={busy} onClick={() => setDays(d)}>{name}</button>)}
            </div>
            <label className="tp-ok"><input type="checkbox" checked={canEmail} disabled={busy} onChange={(e) => setCanEmail(e.target.checked)} /><span>You can email me to ask what I think</span></label>
            <button type="button" className="big" disabled={busy || loading} onClick={join}>{busy ? "One moment…" : `Test it for ${length}`}</button>
            {error && <p className="bad" role="alert">{error}</p>}
            <p className="tp-n">It costs nothing, and we don’t ask for a card. When your time is up, you go back to the free plan and keep your words.</p>
          </>
        )}
      </main>
    </div>
  );
}
