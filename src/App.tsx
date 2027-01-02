import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { ExtensionAccountSync } from "@/components/ExtensionAccountSync";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { lazy, Suspense } from "react";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { XpProvider } from "@/contexts/XpContext";
import { TourProvider } from "@/contexts/TourContext";
import { I18nProvider } from "@/i18n";
import { TourOverlay } from "@/components/TourOverlay";
import { DailyBriefing } from "@/components/DailyBriefing";
import { StreakCelebrationModal } from "@/components/StreakCelebrationModal";
import { PetMilestoneUnlock } from "@/components/pets/PetMilestoneUnlock";
import { XpToast } from "@/components/XpToast";
import { InterestsPromptModal } from "@/components/InterestsPromptModal";
import { PetProvider } from "@/contexts/PetContext";
import { PageLoading } from "@/components/PageLoading";
// Marketing pages stay statically imported (unlike everything below) —
// they're a small shared chunk and not worth the added indirection of
// lazy-loading named exports out of a barrel file.
import {
  ChameleonMethodPage,
  DualSubtitlesPage,
  NetflixSubtitlesPage,
  YouTubeSubtitlesPage,
  SpacedRepetitionPage,
  VsLanguageReactorPage,
  ChromeExtensionPage,
  PolyglotPage,
  FamilyPage,
  LearningSciencePage,
} from "./pages/marketing/pages";

// Every route used to be a static import, so visiting ANY page — including
// /auth, which should be the fastest thing in the app — forced the browser
// to download and parse one ~2.8MB bundle containing Watch, Admin, Teacher,
// the Remotion studio pages, etc. before it could render anything. Splitting
// each route into its own lazy chunk means a page only pays for its own code.
import { FunnelTracker } from "./components/FunnelTracker";
import { AppInbox } from "./components/AppInbox";
import { SelectionSave } from "./components/SelectionSave";
import { OverlayPermissionPrompt } from "./components/OverlayPermissionPrompt";
import { CookieConsent } from "./components/CookieConsent";
import { SiteIntro } from "@/components/SiteIntro";
import { HomeRoutesContext } from "@/lib/site/homeRoutes";
import { DisabledPageGuard } from "@/components/DisabledPageGuard";
import Cookies from "./pages/Cookies";
import Explain from "./pages/Explain";
import Manual from "./pages/Manual";
const Landing = lazy(() => import("./pages/Landing"));
const Write = lazy(() => import("./pages/Write"));
const Home = lazy(() => import("./pages/Home"));
const MinimalLanding = lazy(() => import("./pages/landing/MinimalLanding"));
const Speak = lazy(() => import("./pages/Speak"));
const Studio = lazy(() => import("./pages/Studio"));
const ConnectAI = lazy(() => import("./pages/ConnectAI"));
const ConnectStremio = lazy(() => import("./pages/ConnectStremio"));
const Partners = lazy(() => import("./pages/Partners"));
const HQ = lazy(() => import("./pages/HQ"));
const RefLink = lazy(() => import("./pages/RefLink"));
const PhoneOverlay = lazy(() => import("./pages/PhoneOverlay"));
const FrequentWords = lazy(() => import("./pages/FrequentWords"));
const FrenchWords = lazy(() => import("./pages/FrenchWords"));
// English A1 guide (/english/*): docs/plans/english-a1-hub.md
const A1Hub = lazy(() => import("./pages/english/A1Hub"));
const A1Grammar = lazy(() => import("./pages/english/A1Grammar"));
const A1Unit = lazy(() => import("./pages/english/A1Unit"));
const A1Words = lazy(() => import("./pages/english/A1Words"));
const A1Test = lazy(() => import("./pages/english/A1Test"));
const A1Checklist = lazy(() => import("./pages/english/A1Checklist"));
const A1Sources = lazy(() => import("./pages/english/A1Sources"));
const EnglishExams = lazy(() => import("./pages/english/EnglishExams"));
const LandingPage2 = lazy(() => import("./pages/LandingPage2"));
const LandingPage3 = lazy(() => import("./pages/LandingPage3"));
const LandingPage4 = lazy(() => import("./pages/LandingPage4"));
const Landing5 = lazy(() => import("./pages/Landing5"));
const LabLanding = lazy(() => import("./pages/landing/LabLanding"));
const LandingClear = lazy(() => import("./pages/LandingClear"));
const CoverflowLanding = lazy(() => import("./pages/landing/CoverflowLanding"));
const GapDemo = lazy(() => import("./pages/GapDemo"));
const Demo = lazy(() => import("./pages/Demo"));
const MoreVideos = lazy(() => import("./pages/MoreVideos"));
const MyVideos = lazy(() => import("./pages/MyVideos"));
const GoalPage = lazy(() => import("./pages/Goal"));
const Discover = lazy(() => import("./pages/Discover"));
const Auth = lazy(() => import("./pages/Auth"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Profile = lazy(() => import("./pages/Profile"));
const Watch = lazy(() => import("./pages/Watch"));
const Flashcards = lazy(() => import("./pages/Flashcards"));
const StarterDeck = lazy(() => import("./pages/StarterDeck"));
const WordLists = lazy(() => import("./pages/WordLists"));
const CommonWordsDeck = lazy(() => import("./pages/CommonWordsDeck"));
const Vocabulary = lazy(() => import("./pages/Vocabulary"));
const Admin = lazy(() => import("./pages/Admin"));
const Story = lazy(() => import("./pages/Story"));
const Friends = lazy(() => import("./pages/Friends"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Unsubscribe = lazy(() => import("./pages/Unsubscribe"));
const Index = lazy(() => import("./pages/Index"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Pricing = lazy(() => import("./pages/Pricing"));
const Upgrade = lazy(() => import("./pages/Upgrade"));
const CheckoutReturn = lazy(() => import("./pages/CheckoutReturn"));
const Privacy = lazy(() => import("./pages/Privacy"));
const PrivacyExtension = lazy(() => import("./pages/PrivacyExtension"));
const Terms = lazy(() => import("./pages/Terms"));
// LinguaScript Classroom (/teacher/*): one lazy chunk per page.
const TeacherLayout = lazy(() => import("./pages/teacher/TeacherLayout"));
const TeacherToday = lazy(() => import("./pages/teacher/TeacherToday"));
const TeacherClips = lazy(() => import("./pages/teacher/TeacherClips"));
const TeacherNewClip = lazy(() => import("./pages/teacher/TeacherNewClip"));
const TeacherStudents = lazy(() => import("./pages/teacher/TeacherStudents"));
const TeacherWords = lazy(() => import("./pages/teacher/TeacherWords"));
const TeacherCalendar = lazy(() => import("./pages/teacher/TeacherCalendar"));
const MyClasses = lazy(() => import("./pages/MyClasses"));
const Schools = lazy(() => import("./pages/Schools"));
const SchoolTour = lazy(() => import("./pages/SchoolTour"));
const Progress = lazy(() => import("./pages/Progress"));
const GiftClaim = lazy(() => import("./pages/GiftClaim"));
const MieoFrames = lazy(() => import("./pages/MieoFrames"));
const OnboardingMobile = lazy(() => import("./pages/OnboardingMobile"));
const OAuthConsent = lazy(() => import("./pages/OAuthConsent"));
const LinguaScripts = lazy(() => import("./pages/LinguaScripts"));
const Credits = lazy(() => import("./pages/Credits"));
const ChameleonMethod = lazy(() => import("./pages/ChameleonMethod"));
const ProGiftClaim = lazy(() => import("./pages/ProGiftClaim"));
const ProChameleonClaim = lazy(() => import("./pages/ProChameleonClaim"));
const TryPro = lazy(() => import("./pages/TryPro"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogPostPage = lazy(() => import("./pages/BlogPost"));

const queryClient = new QueryClient();

const RouteFallback = PageLoading;

// Once the first page is up, fetch the everyday pages in the background so
// moving between them doesn't sit on the loading spinner while they download.
if (typeof window !== "undefined") {
  const warm = () => {
    void import("./pages/Index");
    void import("./pages/Browse");
    void import("./pages/Watch");
    void import("./pages/Flashcards");
    void import("./pages/Vocabulary");
    void import("./pages/Profile");
    void import("./pages/Progress");
  };
  window.addEventListener("load", () => {
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
    if (idle) idle(warm); else window.setTimeout(warm, 2000);
  }, { once: true });
}

// Every page of the site. Also handed to the homepage (HomeRoutesContext) so
// HQ can make any of these addresses the homepage.
const APP_ROUTES = (
              <>
                <Route path="/" element={<Index />} />
                <Route path="/index" element={<Navigate to="/" replace />} />
                <Route path="/landing" element={<Landing />} />
                <Route path="/landingpage2" element={<LandingPage2 />} />
                <Route path="/landingpage3" element={<LandingPage3 />} />
                <Route path="/landingpage4" element={<LandingPage4 />} />
                <Route path="/landing5" element={<Landing5 />} />
                <Route path="/landing-gold" element={<LabLanding theme="gold" />} />
                <Route path="/landing-glass" element={<LabLanding theme="glass" />} />
                <Route path="/landing-split" element={<LabLanding theme="split" />} />
                <Route path="/landing-clear" element={<LandingClear />} />
                <Route path="/landing6" element={<CoverflowLanding />} />
                <Route path="/gap-demo" element={<GapDemo />} />
                <Route path="/demo" element={<Demo />} />
                <Route path="/browse" element={<Navigate to="/discover" replace />} />
                <Route path="/browse1" element={<Navigate to="/discover" replace />} />
                <Route path="/browse2" element={<Navigate to="/discover" replace />} />
                <Route path="/discover" element={<Discover />} />
                <Route path="/goal" element={<GoalPage />} />
                <Route path="/my-videos" element={<MyVideos />} />
                <Route path="/my-videos/more" element={<MoreVideos />} />
                <Route path="/auth" element={<Auth />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/watch/:id" element={<Watch />} />
                <Route path="/flashcards" element={<Flashcards />} />
                <Route path="/flashcards/starter/:slug" element={<StarterDeck />} />
                <Route path="/flashcards/common" element={<CommonWordsDeck />} />
                <Route path="/lists" element={<WordLists />} />
                <Route path="/vocabulary" element={<Vocabulary />} />
                <Route path="/write" element={<Write />} />
                {/* LinguaScript maker paused 31 Dec 2026 (brand/README.md). To bring it back: route ./pages/Build here and put step 3 back in WordsHome. */}
                <Route path="/build" element={<Navigate to="/flashcards" replace />} />
                <Route path="/home" element={<Home />} />
                <Route path="/landing7" element={<MinimalLanding />} />
                <Route path="/speak" element={<Speak />} />
                <Route path="/studio" element={<Studio />} />
                <Route path="/ai" element={<ConnectAI />} />
                <Route path="/stremio" element={<ConnectStremio />} />
                <Route path="/mcp" element={<Navigate to="/ai" replace />} />
                <Route path="/chatgpt" element={<Navigate to="/ai" replace />} />
                <Route path="/claude" element={<Navigate to="/ai" replace />} />
                <Route path="/overlay" element={<PhoneOverlay />} />
                <Route path="/frequent-words" element={<FrequentWords />} />
                <Route path="/french-words" element={<FrenchWords />} />
                <Route path="/english" element={<Navigate to="/english/a1" replace />} />
                <Route path="/english/a1" element={<A1Hub />} />
                <Route path="/english/a1/grammar" element={<A1Grammar />} />
                <Route path="/english/a1/grammar/:slug" element={<A1Unit />} />
                <Route path="/english/a1/words" element={<A1Words />} />
                <Route path="/english/a1/test" element={<A1Test />} />
                <Route path="/english/a1/checklist" element={<A1Checklist />} />
                <Route path="/english/a1/sources" element={<A1Sources />} />
                <Route path="/english/exams" element={<EnglishExams />} />
                <Route path="/zipf" element={<Navigate to="/frequent-words" replace />} />
                <Route path="/admin" element={<Admin />} />
                <Route path="/admin/admin" element={<Admin />} />
                <Route path="/partners" element={<Partners />} />
                <Route path="/hq" element={<HQ />} />
                <Route path="/r/:code" element={<RefLink />} />
                <Route path="/story" element={<Story />} />
                <Route path="/friends" element={<Friends />} />
                <Route path="/onboarding" element={<Onboarding />} />
                <Route path="/unsubscribe" element={<Unsubscribe />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/upgrade" element={<Upgrade />} />
                <Route path="/checkout/return" element={<CheckoutReturn />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/privacy-extension" element={<PrivacyExtension />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/cookies" element={<Cookies />} />
                <Route path="/explain" element={<Explain />} />
                <Route path="/manual" element={<Manual />} />
                <Route path="/landingpage5" element={<Landing5 />} />
                <Route path="/teacher" element={<TeacherLayout />}>
                  <Route index element={<TeacherToday />} />
                  <Route path="clips" element={<TeacherClips />} />
                  <Route path="clips/new" element={<TeacherNewClip />} />
                  <Route path="students" element={<TeacherStudents />} />
                  <Route path="words" element={<TeacherWords />} />
                  <Route path="calendar" element={<TeacherCalendar />} />
                  <Route path="*" element={<Navigate to="/teacher" replace />} />
                </Route>
                <Route path="/classes" element={<MyClasses />} />
                <Route path="/progress" element={<Progress />} />
                <Route path="/gift" element={<GiftClaim />} />
                <Route path="/pro-gift" element={<ProGiftClaim />} />
                <Route path="/pro-chameleon" element={<ProChameleonClaim />} />
                <Route path="/try" element={<TryPro />} />
                <Route path="/test" element={<Navigate to="/try" replace />} />
                <Route path="/tester" element={<Navigate to="/try" replace />} />
                <Route path="/thechameleonmethod" element={<ChameleonMethod />} />
                <Route path="/credits" element={<Credits />} />
                <Route path="/mieoframes" element={<MieoFrames />} />
                <Route path="/onboarding/mobile" element={<OnboardingMobile />} />
                <Route path="/welcome" element={<OnboardingMobile />} />
                <Route path="/linguascript" element={<Navigate to="/flashcards" replace />} />
                <Route path="/linguascripts" element={<Navigate to="/flashcards" replace />} />
                <Route path="/allow" element={<OAuthConsent />} />
                <Route path="/.lovable/oauth/consent" element={<OAuthConsent />} />
                <Route path="/blog" element={<Blog />} />
                <Route path="/blog/:slug" element={<BlogPostPage />} />
                <Route path="/the-chameleon-method" element={<ChameleonMethodPage />} />
                <Route path="/dual-subtitles" element={<DualSubtitlesPage />} />
                <Route path="/dual-subtitles/netflix" element={<NetflixSubtitlesPage />} />
                <Route path="/dual-subtitles/youtube" element={<YouTubeSubtitlesPage />} />
                <Route path="/anki-alternative" element={<SpacedRepetitionPage />} />
                <Route path="/spaced-repetition" element={<Navigate to="/anki-alternative" replace />} />
                <Route path="/vs/language-reactor" element={<VsLanguageReactorPage />} />
                <Route path="/chrome-extension" element={<ChromeExtensionPage />} />
                <Route path="/language-learning-psychology" element={<LearningSciencePage />} />
                <Route path="/for-schools" element={<Schools />} />
                <Route path="/schools" element={<Navigate to="/for-schools" replace />} />
                <Route path="/schools/tour/:experience" element={<SchoolTour />} />
                <Route path="/polyglot" element={<PolyglotPage />} />
                <Route path="/family" element={<FamilyPage />} />
                <Route path="/lingoscript" element={<Navigate to="/the-chameleon-method" replace />} />
                <Route path="/language-script" element={<Navigate to="/the-chameleon-method" replace />} />
                <Route path="*" element={<NotFound />} />
              </>
);

const App = () => (
  <HelmetProvider>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <LanguageProvider>
        <Toaster />
        <Sonner />
        <ExtensionAccountSync />
        <BrowserRouter>
          <XpProvider>
            <PetProvider>
            <I18nProvider><TourProvider>
              <FunnelTracker />
              <AppInbox />
              <SelectionSave />
              <OverlayPermissionPrompt />
              <SiteIntro />
              <CookieConsent />
              <Suspense fallback={<RouteFallback />}>
              <HomeRoutesContext.Provider value={APP_ROUTES}>
              <DisabledPageGuard><Routes>{APP_ROUTES}</Routes></DisabledPageGuard>
              </HomeRoutesContext.Provider>
              </Suspense>
              <TourOverlay />
              <DailyBriefing />
              <StreakCelebrationModal />
              <PetMilestoneUnlock />
              <XpToast />
              <InterestsPromptModal />
            </TourProvider></I18nProvider>
            </PetProvider>
          </XpProvider>
        </BrowserRouter>
      </LanguageProvider>
    </TooltipProvider>
  </QueryClientProvider>
  </HelmetProvider>
);

export default App;
