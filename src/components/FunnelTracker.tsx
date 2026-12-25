import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { track } from "@/lib/analytics";

/** Pages inside the app — anything else (landing, blog, SEO pages) is marketing. */
const APP_PAGES = /^\/(discover|watch|flashcards|vocabulary|profile|progress|friends|write|speak|admin|teacher|onboarding|auth|checkout|upgrade|pricing)/;

/**
 * cta_clicked, everywhere at once: whenever a visitor goes from a marketing
 * page to sign-up or onboarding, that's a CTA click — whichever button it was.
 * `from` says which page converted them, so landing pages can be compared.
 */
export function FunnelTracker() {
  const { pathname } = useLocation();
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const from = prev.current;
    prev.current = pathname;
    if (from === null || from === pathname) return;
    const toSignup = /^\/(onboarding|auth|pricing)/.test(pathname);
    if (toSignup && !APP_PAGES.test(from)) track("cta_clicked", { from, to: pathname });
  }, [pathname]);

  // chrome_store_clicked: any link to our Chrome Web Store page, on any page.
  // PostHog can't run inside the store, so this is the last step we see until
  // extension_connected fires back on the site.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.type === "auxclick" && e.button !== 1) return; // middle click opens a tab; right click doesn't
      const link = (e.target as Element | null)?.closest?.('a[href*="chromewebstore.google.com"]');
      if (link) track("chrome_store_clicked", { from: window.location.pathname });
    };
    document.addEventListener("click", onClick, true);
    document.addEventListener("auxclick", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("auxclick", onClick, true);
    };
  }, []);
  return null;
}
