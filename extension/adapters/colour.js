// LinguaScript — "Always colour words" (pop-up switch, chrome.storage ls_always)
//
// Colours the learner's deck words (red / orange / green / gold) on every page
// using the CSS Custom Highlight API: the text itself changes colour, in the
// page's own font, and the page is never rewritten. Click a coloured word for
// its card; highlight any other word to add it (ls-core's "Add" button).
(() => {
  const C = window.LSCore;
  if (!C || window.__lsColour || !window.CSS?.highlights || typeof Highlight === 'undefined') return;
  window.__lsColour = true;

  const STATES = ['red', 'orange', 'green', 'gold'];
  const SKIP = 'script,style,noscript,textarea,input,select,option,code,pre,svg,canvas,iframe,template,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[id^="ls-"],[class^="ls-"]';
  const SEGMENTED = ['zh', 'ja', 'th'];
  const MAX_HITS = 15000;
  const DARK_TEXT = { red: '#FF3B30', orange: '#FF8A00', green: '#34C759', gold: '#FFD54A' }; // on dark pages
  const LIGHT_TEXT = { red: '#D92B21', orange: '#C05F00', green: '#34C759', gold: '#B07A00' }; // on light pages
  let on = false, observer = null, timer = null, poll = null;
  let bg = new WeakMap();

  const css = STATES.map((s) =>
    `::highlight(ls-hl-${s}){color:${LIGHT_TEXT[s]};}::highlight(ls-hl-${s}-dark){color:${DARK_TEXT[s]};}`).join('');

  function onDark(el) {
    if (bg.has(el)) return bg.get(el);
    let dark = false;
    for (let e = el; e; e = e.parentElement) {
      const m = getComputedStyle(e).backgroundColor.match(/rgba?\(([^)]+)\)/);
      if (!m) continue;
      const [r, g, b, a = 1] = m[1].split(',').map(Number);
      if (a < 0.5) continue;
      dark = (0.299 * r + 0.587 * g + 0.114 * b) / 255 <= 0.55;
      break;
    }
    bg.set(el, dark);
    return dark;
  }

  // Every word in a text node, as [start, end].
  function words(text) {
    const lang = String(C.learningLang || '').split('-')[0];
    if (SEGMENTED.includes(lang) && Intl.Segmenter) {
      return [...new Intl.Segmenter(lang, { granularity: 'word' }).segment(text)]
        .filter((s) => s.isWordLike).map((s) => [s.index, s.index + s.segment.length]);
    }
    return [...text.matchAll(/[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu)].map((m) => [m.index, m.index + m[0].length]);
  }

  function clear() {
    STATES.forEach((s) => { CSS.highlights.delete(`ls-hl-${s}`); CSS.highlights.delete(`ls-hl-${s}-dark`); });
  }

  function paint() {
    timer = null;
    if (!on || !document.body) return;
    const sets = {};
    let hits = 0;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node && hits < MAX_HITS; node = walker.nextNode()) {
      const el = node.parentElement;
      if (!el || !/\p{L}/u.test(node.nodeValue) || el.closest(SKIP)) continue;
      for (const [start, end] of words(node.nodeValue)) {
        const state = C.Deck.stateOf(node.nodeValue.slice(start, end));
        if (!state) continue;
        const range = document.createRange();
        range.setStart(node, start); range.setEnd(node, end);
        const name = `ls-hl-${state}${onDark(el) ? '-dark' : ''}`;
        (sets[name] ||= new Highlight()).add(range);
        hits++;
      }
    }
    clear();
    Object.entries(sets).forEach(([name, h]) => CSS.highlights.set(name, h));
  }

  const schedule = () => { if (on && !timer) timer = setTimeout(paint, 600); };

  // Deck changes (refresh, save, language switch) repaint the page too.
  for (const name of ['repaintAll', 'markSaved', 'unmarkSaved']) {
    const original = C.Deck[name].bind(C.Deck);
    C.Deck[name] = (...args) => { const r = original(...args); schedule(); return r; };
  }

  // A click on a coloured word opens its card. Links and buttons keep working.
  document.addEventListener('click', (e) => {
    if (!on || e.defaultPrevented || !window.getSelection().isCollapsed) return;
    if (e.target.closest?.(`a,button,label,summary,[role="button"],[role="link"],${SKIP}`)) return;
    const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const node = pos?.startContainer;
    if (!node || node.nodeType !== 3) return;
    for (const [start, end] of words(node.nodeValue)) {
      const word = node.nodeValue.slice(start, end);
      if (!C.Deck.stateOf(word)) continue;
      const range = document.createRange();
      range.setStart(node, start); range.setEnd(node, end);
      const hit = [...range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
      if (!hit) continue;
      const anchor = document.createElement('span');
      const r = range.getBoundingClientRect();
      anchor.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none;`;
      document.body.appendChild(anchor);
      C.openCard({ word, clean: C.normalizeToken(word), fullLine: node.nodeValue.trim().slice(0, 300), anchorEl: anchor });
      anchor.remove();
      return;
    }
  });

  async function start() {
    if (on) return; on = true;
    if (!document.getElementById('ls-styles')) C.injectStyles();
    const style = document.createElement('style');
    style.id = 'ls-colour-styles'; style.textContent = css;
    document.head.appendChild(style);
    await C.loadLangs();
    await C.Deck.refresh();
    if (!on) return;
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    poll = setInterval(() => { if (!document.hidden) C.Deck.refresh(true); }, 30000);
    schedule();
  }

  function stop() {
    on = false;
    observer?.disconnect(); clearInterval(poll); clearTimeout(timer); timer = null;
    clear(); bg = new WeakMap();
    document.getElementById('ls-colour-styles')?.remove();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.ls_always) changes.ls_always.newValue ? start() : stop();
  });
  chrome.storage.local.get('ls_always', ({ ls_always }) => { if (ls_always) start(); });
})();
