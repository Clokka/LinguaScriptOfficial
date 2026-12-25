import { useEffect, useState } from "react";

/** Height of the cookie box while it is open, so it never covers a button. */
export function useCookieGap(): number {
  const [gap, setGap] = useState(0);
  useEffect(() => {
    let box: Element | null = null;
    const ro = new ResizeObserver(() => measure());
    const measure = () => setGap(box ? Math.ceil(box.getBoundingClientRect().height) + 8 : 0);
    const look = () => {
      const now = document.querySelector('[aria-label="Cookie choices"]');
      if (now === box) return;
      if (box) ro.unobserve(box);
      box = now;
      if (box) ro.observe(box);
      measure();
    };
    look();
    // The banner mounts a moment after the page; choosing removes it.
    const mo = new MutationObserver(look);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  return gap;
}
