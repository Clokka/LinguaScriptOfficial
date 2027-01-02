// /admin — the team's admin. Sign in first; each person sees only the areas the
// master ticked for them on /admin/admin (src/lib/adminAreas.ts). Tabs on top on laptops, a bottom bar on phones.
// Kept brief on purpose: deep numbers live in PostHog.
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useTeamAccess } from "@/hooks/useTeamAccess";
import { areasFor, type AdminArea } from "@/lib/adminAreas";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/premium";
import { Card, Out, SubTabs } from "@/components/admin/kit";
import { cn } from "@/lib/utils";
import "./admin.css";

const HomeArea = lazy(() => import("@/components/admin/HomeArea"));
const Master = lazy(() => import("@/components/admin/Master"));
const People = lazy(() => import("@/components/admin/People"));
const Ugc = lazy(() => import("@/components/admin/Ugc"));
const TeamArea = lazy(() => import("@/components/admin/TeamArea"));
const Films = lazy(() => import("@/components/admin/Films"));
const TeamTools = lazy(() => import("@/components/partners/TeamTools"));
const SchoolEnquiries = lazy(() => import("@/components/hq/SchoolEnquiries"));
const ChameleonLinks = lazy(() => import("@/components/admin/ChameleonLinks").then((m) => ({ default: m.ChameleonLinks })));
const ProLinks = lazy(() => import("@/components/admin/ProLinks").then((m) => ({ default: m.ProLinks })));
const PetLinks = lazy(() => import("@/components/admin/PetLinks").then((m) => ({ default: m.PetLinks })));
const PaymentLink = lazy(() => import("@/components/admin/PaymentLink").then((m) => ({ default: m.PaymentLink })));
const GivePro = lazy(() => import("@/components/admin/GivePro").then((m) => ({ default: m.GivePro })));
const Testers = lazy(() => import("@/components/admin/Testers").then((m) => ({ default: m.Testers })));
const CustomFeeds = lazy(() => import("@/components/admin/CustomFeeds").then((m) => ({ default: m.CustomFeeds })));
const Dictionary = lazy(() => import("@/components/admin/Dictionary").then((m) => ({ default: m.Dictionary })));
const VideoCache = lazy(() => import("@/components/admin/VideoCache").then((m) => ({ default: m.VideoCache })));

/** On phones the first four sit in the bottom bar; the rest are under More. */
const PHONE_FIRST: AdminArea[] = ["home", "people", "campaigns", "payments", "ugc", "tracking", "partners", "videos", "website", "team"];

export default function Admin() {
  const navigate = useNavigate();
  const { status, user, member, master, areas: ticked, retry } = useTeamAccess();
  const onMasterPage = /^\/admin\/admin\/?$/.test(useLocation().pathname);
  const [preview, setPreview] = useState<{ who: string; areas: string[] } | null>(null);
  const [params] = useSearchParams();
  const [more, setMore] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    document.documentElement.classList.add("ls-admin");
    return () => document.documentElement.classList.remove("ls-admin");
  }, []);
  useEffect(() => {
    if (!more) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !moreRef.current?.contains(e.target as Node)) setMore(false);
    };
    document.addEventListener("keydown", close); document.addEventListener("pointerdown", close);
    return () => { document.removeEventListener("keydown", close); document.removeEventListener("pointerdown", close); };
  }, [more]);

  if (status === "loading") return <Frame><Skeleton className="h-64" /></Frame>;
  if (status === "error") return <Frame><Message title="The admin didn't load" text="We couldn't check your team login. Check your internet and try again."><Button onClick={retry}>Try again</Button></Message></Frame>;
  if (status === "signed-out") return <Frame><Message title="LinguaScript admin" text="Sign in with your team account."><Button onClick={() => navigate(`/auth?next=${onMasterPage ? "/admin/admin" : "/admin"}`)}>Sign in</Button></Message></Frame>;

  if (!member) return (
    <Frame><Message title="This page is for the team" text={`You're signed in as ${user?.email ?? "someone else"}. Ask Rowan for a team login.`}>
      <Button onClick={() => navigate("/")}>Go to LinguaScript</Button>
      <Button variant="outline" onClick={() => void supabase.auth.signOut()}>Use another account</Button>
    </Message></Frame>
  );

  // The master can look at the admin as one of the team. It only hides things on
  // this screen: the master's own login still does the loading.
  const isMaster = master && !preview;
  const areas = areasFor(isMaster, preview ? preview.areas : ticked);
  const masterPage = onMasterPage && isMaster;
  const area = areas.find((a) => a.id === params.get("tab")) ?? areas[0];
  const go = (id: AdminArea) => {
    setMore(false);
    if (id === "website") { if (!preview) navigate("/hq"); return; }
    navigate(id === "home" ? "/admin" : `/admin?tab=${id}`);
    window.scrollTo(0, 0);
  };
  const bar = PHONE_FIRST.map((id) => areas.find((a) => a.id === id)).filter((a) => !!a).slice(0, 4);
  const rest = areas.filter((a) => !bar.includes(a));

  return (
    <Frame
      nav={<nav aria-label="Admin areas" className="hidden min-w-0 gap-0.5 overflow-x-auto md:flex">{areas.map((a) => (
        <button key={a.id} type="button" onClick={() => go(a.id)} aria-current={!masterPage && a.id === area.id ? "page" : undefined}
          className={cn("whitespace-nowrap rounded-lg px-2.5 py-2 text-sm font-bold", !masterPage && a.id === area.id ? "bg-[#d9f5e1] text-[#0d5a28]" : "text-muted-foreground hover:bg-muted")}>{a.label}</button>
      ))}</nav>}
      right={isMaster && <Button size="sm" variant={masterPage ? "default" : "outline"} onClick={() => navigate("/admin/admin")}>Who sees what</Button>}
    >
      {preview && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-foreground px-4 py-2 text-sm text-background">
          <span>You're seeing the tabs that <b className="break-all">{preview.who}</b> sees.</span>
          <Button size="sm" variant="secondary" onClick={() => { setPreview(null); navigate("/admin/admin"); }}>Stop</Button>
        </div>
      )}
      {masterPage ? <Title name="Who sees what" hint="Tick what each person can open. It changes straight away." /> : <Title name={area.label} hint={area.hint} />}
      <Suspense fallback={<Skeleton className="h-64" />}>
        {masterPage ? <Master onPreview={(who, a) => { setPreview({ who, areas: a }); navigate("/admin"); }} /> : <>
        {area.id === "home" && <HomeArea open={areas.map((a) => a.id)} go={go} />}
        {area.id === "people" && <People />}
        {area.id === "campaigns" && <Campaigns />}
        {area.id === "ugc" && <Ugc />}
        {area.id === "tracking" && <Tracking />}
        {area.id === "payments" && <Payments />}
        {area.id === "partners" && <PartnersArea isAdmin={isMaster} />}
        {area.id === "videos" && <Videos isMaster={isMaster} />}
        {area.id === "team" && <TeamArea />}
        </>}
      </Suspense>

      <div ref={moreRef} className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        {more && <div id="admin-more" className="grid grid-cols-2 gap-2 border-b border-border p-3">{rest.map((a) => (
          <Button key={a.id} variant="outline" className="min-h-11" onClick={() => go(a.id)}>{a.label}</Button>
        ))}</div>}
        <nav aria-label="Admin areas" className="flex p-1.5">
          {bar.map((a) => <BarButton key={a.id} on={!masterPage && a.id === area.id} onClick={() => go(a.id)}>{a.label}</BarButton>)}
          {rest.length > 0 && <BarButton on={more || (!masterPage && rest.includes(area))} expanded={more} onClick={() => setMore((m) => !m)}>More</BarButton>}
        </nav>
      </div>
    </Frame>
  );
}

const Title = ({ name, hint }: { name: string; hint: string }) => <div><h1 className="text-xl font-extrabold">{name}</h1><p className="text-sm text-muted-foreground">{hint}</p></div>;

const BarButton = ({ on, expanded, onClick, children }: { on: boolean; expanded?: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} aria-current={on && expanded === undefined ? "page" : undefined}
    aria-expanded={expanded} aria-controls={expanded === undefined ? undefined : "admin-more"}
    className={cn("min-h-12 min-w-0 flex-1 rounded-xl text-[13px] font-bold", on ? "bg-[#d9f5e1] text-[#0d5a28]" : "text-muted-foreground")}>{children}</button>
);

const Frame = ({ nav, right, children }: { nav?: ReactNode; right?: ReactNode; children: ReactNode }) => (
  <div className="min-h-screen bg-background text-foreground">
    <header className="sticky top-0 z-20 border-b border-border bg-card">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
        <img src="/logo.svg" alt="" className="h-6" /><b className="mr-1">Admin</b>{nav}<div className="ml-auto shrink-0">{right}</div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl space-y-3 px-4 pb-28 pt-4 md:pb-10">{children}</main>
  </div>
);

const Message = ({ title, text, children }: { title: string; text: string; children: ReactNode }) => (
  <Card className="mx-auto mt-10 max-w-md p-6 text-center">
    <h1 className="text-xl font-extrabold">{title}</h1><p className="mb-4 mt-1 text-sm text-muted-foreground">{text}</p>
    <div className="flex flex-wrap justify-center gap-2">{children}</div>
  </Card>
);

function Campaigns() {
  const [view, setView] = useState<"testers" | "chameleon" | "pro" | "pets">("testers");
  return <div className="space-y-3">
    <SubTabs<"testers" | "chameleon" | "pro" | "pets"> value={view} onChange={setView} items={[["testers", "Testers"], ["chameleon", "Pro + pet"], ["pro", "Pro gift"], ["pets", "Pet gift"]]} />
    {view === "testers" ? <Testers /> : view === "chameleon" ? <ChameleonLinks /> : view === "pro" ? <ProLinks /> : <PetLinks />}
  </div>;
}

function Payments() {
  const [view, setView] = useState<"link" | "give">("link");
  return <div className="space-y-3">
    <SubTabs<"link" | "give"> value={view} onChange={setView} items={[["link", "Payment link"], ["give", "Who has Pro"]]} />
    {view === "link" ? <PaymentLink /> : <GivePro />}
  </div>;
}

function PartnersArea({ isAdmin }: { isAdmin: boolean }) {
  const navigate = useNavigate();
  const [view, setView] = useState<"partners" | "schools">("partners");
  const [days, setDays] = useState(30);
  return <div className="space-y-3">
    <SubTabs<"partners" | "schools"> value={view} onChange={setView} items={[["partners", "Partners"], ["schools", "Schools"]]} />
    {view === "partners"
      ? <TeamTools mode="team" isAdmin={isAdmin} days={days} setDays={setDays} onOpen={(id) => navigate(`/partners?view=${encodeURIComponent(id)}`)} />
      : <SchoolEnquiries />}
  </div>;
}

function Videos({ isMaster }: { isMaster: boolean }) {
  const [view, setView] = useState<"films" | "rows" | "feeds" | "words" | "searches">("films");
  return <div className="space-y-3">
    <SubTabs<"films" | "rows" | "feeds" | "words" | "searches"> value={view} onChange={setView} 
      items={isMaster ? [["films", "Films"], ["rows", "Film rows"], ["feeds", "One learner's feed"], ["words", "Word dictionary"], ["searches", "Saved searches"]] : [["films", "Films"], ["rows", "Film rows"]]} />
    {(view === "films" || view === "rows") && <Films view={view} />}
    {isMaster && view === "feeds" && <CustomFeeds />}
    {isMaster && view === "words" && <Dictionary />}
    {isMaster && view === "searches" && <VideoCache />}
  </div>;
}

const TOOLS: [string, string, string, string][] = [
  ["PostHog", "Visitors, sign-ups, languages and page tests", "https://eu.posthog.com", "Open PostHog"],
  ["Microsoft Clarity", "Screen recordings and click maps", "https://clarity.microsoft.com/projects", "Open Clarity"],
  ["Google Analytics", "Visits and installs on the Chrome store page", "https://analytics.google.com", "Open Analytics"],
  ["Meta Pixel", "Not set up. Only needed for Facebook or Instagram ads", "https://business.facebook.com/events_manager2", "Open Meta"],
];
const Tracking = () => (
  <div className="grid gap-3 sm:grid-cols-2">{TOOLS.map(([name, what, href, label]) => (
    <Card key={name} title={name}><p className="mb-3 text-sm text-muted-foreground">{what}</p><Out href={href}>{label}</Out></Card>
  ))}</div>
);
