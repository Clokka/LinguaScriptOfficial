// The page-loading style chosen in HQ ("Go live" → Page loading screen),
// remembered on the device by src/lib/site/config.ts. Tiny on purpose.
const KNOWN_LOADERS = ["skeleton", "brand", "decks", "pulse"] as const;
function pageLoaderStyle(): string {
  try {
    const v = localStorage.getItem("ls.site.pageLoader") || "skeleton";
    return (KNOWN_LOADERS as readonly string[]).includes(v) ? v : "skeleton";
  } catch { return "skeleton"; }
}
const DECK = ["#FF453A", "#FF9F0A", "#34C759", "#FFD60A"];
// The five word states, same hexes as the flashcards (red, orange, green, gold, blue).
const STATE_COLOURS = ["#FF3B30", "#FF8A00", "#34C759", "#FFC53D", "#4DA3FF"];

function BrandLoading() {
  return (
    <main className="min-h-screen bg-background grid place-items-center px-6" aria-busy="true" aria-label="Loading LinguaScript">
      <style>{`@keyframes lsPL{0%,100%{color:inherit}25%{color:${DECK[0]}}50%{color:${DECK[1]}}75%{color:${DECK[2]}}}
        @keyframes lsPB{50%{transform:translateY(-6px)}}
        @media (prefers-reduced-motion:reduce){.ls-pl *{animation:none!important}}`}</style>
      <div className="ls-pl flex flex-col items-center gap-4 text-foreground">
        <img src="/logo.svg" alt="" width="72" height="72" style={{ animation: "lsPB 1.6s ease-in-out infinite" }} />
        <span className="text-3xl font-black tracking-tight" aria-hidden="true">
          {"LinguaScript".split("").map((c, i) => (
            <span key={i} style={{ animation: `lsPL 2.4s ${i * 0.08}s infinite` }}>{c}</span>
          ))}
        </span>
      </div>
    </main>
  );
}

/** Five word-state colours rising in turn under the logo. */
function DecksLoading() {
  return (
    <main className="min-h-screen bg-background grid place-items-center px-6" aria-busy="true" aria-label="Loading LinguaScript">
      <style>{`@keyframes lsRise{0%,100%{transform:translateY(0);opacity:.35}40%{transform:translateY(-14px);opacity:1}}
        @media (prefers-reduced-motion:reduce){.ls-decks *{animation:none!important;opacity:1!important}}`}</style>
      <div className="ls-decks flex flex-col items-center gap-7">
        <img src="/logo.svg" alt="" width="64" height="64" />
        <div className="flex items-end gap-3" aria-hidden="true">
          {STATE_COLOURS.map((c, i) => (
            <span key={c} style={{ width: 14, height: 14, borderRadius: 999, background: c, animation: `lsRise 1.5s ${i * 0.16}s ease-in-out infinite` }} />
          ))}
        </div>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </main>
  );
}

/** The logo inside a ring that turns through the word-state colours, with a slim bar underneath. */
function PulseLoading() {
  return (
    <main className="min-h-screen bg-background grid place-items-center px-6" aria-busy="true" aria-label="Loading LinguaScript">
      <style>{`.ls-pulse-ring{position:absolute;inset:0;border-radius:50%;background:conic-gradient(${STATE_COLOURS.join(",")},${STATE_COLOURS[0]});
          -webkit-mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));mask:radial-gradient(farthest-side,transparent calc(100% - 5px),#000 calc(100% - 4px));animation:lsSpin 2.4s linear infinite}
        @keyframes lsSpin{to{transform:rotate(360deg)}}
        @keyframes lsSlide{0%{transform:translateX(-100%)}100%{transform:translateX(250%)}}
        @media (prefers-reduced-motion:reduce){.ls-pulse *{animation:none!important}}`}</style>
      <div className="ls-pulse flex flex-col items-center gap-6">
        <div className="relative grid place-items-center" style={{ width: 112, height: 112 }}>
          <span className="ls-pulse-ring" aria-hidden="true" />
          <img src="/logo.svg" alt="" width="64" height="64" />
        </div>
        <div className="h-1 w-40 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <span className="block h-full w-2/5 bg-foreground/60" style={{ animation: "lsSlide 1.4s ease-in-out infinite" }} />
        </div>
      </div>
    </main>
  );
}

export function PageLoading() {
  const style = pageLoaderStyle();
  if (style === "brand") return <BrandLoading />;
  if (style === "decks") return <DecksLoading />;
  if (style === "pulse") return <PulseLoading />;
  return (
    <main className="min-h-screen bg-background px-6 py-10" aria-busy="true" aria-label="Loading LinguaScript">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex items-center gap-3">
          <img src="/logo.svg" alt="" width="48" height="48" />
          <span className="text-xl font-semibold text-foreground">LinguaScript</span>
        </div>
        <div className="h-8 w-40 rounded bg-muted" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-video rounded-lg ls-skeleton" />
              <div className="h-4 w-4/5 rounded bg-muted" />
              <div className="h-3 w-1/2 rounded bg-secondary" />
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}