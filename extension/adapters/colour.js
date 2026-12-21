// LinguaScript — "Highlight words" on every website (pop-up card, chrome.storage).
//
// Switched on by the pop-up's "Always colour words" switch (ls_always). What is
// highlighted is chosen in ls_highlight:
//   mode  'mine'     your saved words, in their deck colours (red/orange/green/gold)
//         'top'      the most common words you haven't saved yet (orange tint)
//         'mine+top' both of the above
//         'unknown'  your saved words in colour, plus EVERY other word underlined
//   topN  50 | 100 | 200 | 500 | 1000 (how many common words count as "top")
//
// Uses the CSS Custom Highlight API: the page's own text is coloured or
// underlined, and the page is never rewritten. A click on a highlighted word
// opens its card. Status goes to ls_highlight_status so the pop-up can say why
// nothing is showing (e.g. not signed in, or language not supported yet).
(() => {
  const C = window.LSCore;
  if (!C || window.__lsColour || !window.CSS?.highlights || typeof Highlight === 'undefined') return;
  window.__lsColour = true;

  const DECK_STATES = ['red', 'orange', 'green', 'gold'];
  const SKIP = 'script,style,noscript,textarea,input,select,option,code,pre,svg,canvas,iframe,template,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[id^="ls-"],[class^="ls-"]';
  const SEGMENTED = ['zh', 'ja', 'th'];
  const MAX_HITS = 15000;
  const DARK_TEXT = { red: '#FF3B30', orange: '#FF8A00', green: '#34C759', gold: '#FFD54A' }; // on dark pages
  const LIGHT_TEXT = { red: '#D92B21', orange: '#C05F00', green: '#34C759', gold: '#B07A00' }; // on light pages
  const DEFAULTS = { mode: 'mine', topN: 50 };
  const MODES = ['mine', 'top', 'mine+top', 'unknown'];

  let settings = { ...DEFAULTS };
  let on = false, observer = null, timer = null, poll = null, loading = null;
  let commonSet = new Set(), commonKey = '';
  let bg = new WeakMap();

  const css = [
    ...DECK_STATES.map((s) => `::highlight(ls-hl-${s}){color:${LIGHT_TEXT[s]};}::highlight(ls-hl-${s}-dark){color:${DARK_TEXT[s]};}`),
    '::highlight(ls-hl-top){background-color:rgba(249,115,22,0.22);}',
    '::highlight(ls-hl-top-dark){background-color:rgba(249,115,22,0.35);}',
    '::highlight(ls-hl-unknown){text-decoration:underline wavy #659df2;text-decoration-thickness:1px;}',
  ].join('');

  const wantsDeck = () => settings.mode === 'mine' || settings.mode === 'mine+top' || settings.mode === 'unknown';
  const wantsTop = () => settings.mode === 'top' || settings.mode === 'mine+top';
  const wantsUnknown = () => settings.mode === 'unknown';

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
    DECK_STATES.forEach((s) => { CSS.highlights.delete(`ls-hl-${s}`); CSS.highlights.delete(`ls-hl-${s}-dark`); });
    ['ls-hl-top', 'ls-hl-top-dark', 'ls-hl-unknown'].forEach((n) => CSS.highlights.delete(n));
  }

  // Which highlight a word gets, or null. Deck words win over common words.
  function kindOf(word, norm, deckState) {
    if (deckState && wantsDeck()) return 'deck';
    if (!deckState && wantsTop() && commonSet.has(norm)) return 'top';
    if (!deckState && wantsUnknown() && norm.length > 1) return 'unknown';
    return null;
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
        const word = node.nodeValue.slice(start, end);
        const norm = C.normalizeToken(word);
        const state = C.Deck.stateOf(word);
        const kind = kindOf(word, norm, state);
        if (!kind) continue;
        let name;
        if (kind === 'deck') name = `ls-hl-${state}${onDark(el) ? '-dark' : ''}`;
        else if (kind === 'top') name = `ls-hl-top${onDark(el) ? '-dark' : ''}`;
        else name = 'ls-hl-unknown';
        const range = document.createRange();
        range.setStart(node, start); range.setEnd(node, end);
        (sets[name] ||= new Highlight()).add(range);
        hits++;
      }
    }
    clear();
    Object.entries(sets).forEach(([name, h]) => CSS.highlights.set(name, h));
  }

  const schedule = () => { if (on && !timer) timer = setTimeout(paint, 600); };

  // Load the top-N common words for the current language and size (once per change).
  async function loadCommon() {
    const key = `${C.learningLang}|${settings.topN}`;
    if (key === commonKey && !loading) return;
    loading = (async () => {
      const res = await new Promise((r) => {
        try { chrome.runtime.sendMessage({ type: 'GET_COMMON_WORDS', language: C.learningLang, count: settings.topN }, (x) => r(chrome.runtime.lastError ? null : x)); }
        catch { r(null); }
      });
      commonSet = new Set(res?.ok && res.supported ? res.words : []);
      commonKey = key;
      const signedIn = await C.Deck.refresh(true);
      chrome.storage.local.set({
        ls_highlight_status: {
          language: C.learningLang,
          mode: settings.mode,
          topN: settings.topN,
          supported: !!(res?.ok && res.supported) || wantsDeck(),
          commonSource: res?.source || 'none',
          commonCount: commonSet.size,
          signedIn: !!signedIn,
          deckCount: C.Deck._map.size,
          updated: Date.now(),
        },
      });
    })().finally(() => { loading = null; });
    return loading;
  }

  // Deck changes (refresh, save, language switch) repaint the page too.
  for (const name of ['repaintAll', 'markSaved', 'unmarkSaved']) {
    const original = C.Deck[name].bind(C.Deck);
    C.Deck[name] = (...args) => { const r = original(...args); schedule(); return r; };
  }

  // A click on a highlighted word opens its card. Links and buttons keep working.
  document.addEventListener('click', (e) => {
    if (!on || e.defaultPrevented || !window.getSelection().isCollapsed) return;
    if (e.target.closest?.(`a,button,label,summary,[role="button"],[role="link"],${SKIP}`)) return;
    const pos = document.caretRangeFromPoint?.(e.clientX, e.clientY);
    const node = pos?.startContainer;
    if (!node || node.nodeType !== 3) return;
    for (const [start, end] of words(node.nodeValue)) {
      const word = node.nodeValue.slice(start, end);
      const norm = C.normalizeToken(word);
      if (!kindOf(word, norm, C.Deck.stateOf(word))) continue;
      const range = document.createRange();
      range.setStart(node, start); range.setEnd(node, end);
      const hit = [...range.getClientRects()].some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
      if (!hit) continue;
      const anchor = document.createElement('span');
      const r = range.getBoundingClientRect();
      anchor.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none;`;
      document.body.appendChild(anchor);
      C.openCard({ word, clean: norm, fullLine: node.nodeValue.trim().slice(0, 300), anchorEl: anchor });
      anchor.remove();
      return;
    }
  });

  function readSettings(stored) {
    const h = stored || {};
    settings = {
      mode: MODES.includes(h.mode) ? h.mode : DEFAULTS.mode,
      topN: [50, 100, 200, 500, 1000].includes(Number(h.topN)) ? Number(h.topN) : DEFAULTS.topN,
    };
  }

  async function start() {
    if (on) return; on = true;
    if (!document.getElementById('ls-styles')) C.injectStyles();
    const style = document.createElement('style');
    style.id = 'ls-colour-styles'; style.textContent = css;
    document.head.appendChild(style);
    await C.loadLangs();
    const { ls_highlight } = await new Promise((r) => chrome.storage.local.get('ls_highlight', r));
    readSettings(ls_highlight);
    await loadCommon();
    if (!on) return;
    observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    poll = setInterval(() => { if (!document.hidden) C.Deck.refresh(true); }, 30000);
    schedule();
  }

  function stop() {
    on = false;
    observer?.disconnect(); clearInterval(poll); clearTimeout(timer); timer = null;
    clear(); bg = new WeakMap(); commonSet = new Set(); commonKey = '';
    document.getElementById('ls-colour-styles')?.remove();
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.ls_always) changes.ls_always.newValue ? start() : stop();
    if (changes.ls_highlight && on) {
      readSettings(changes.ls_highlight.newValue);
      loadCommon().then(schedule);
    }
  });
  chrome.storage.local.get('ls_always', ({ ls_always }) => { if (ls_always) start(); });
})();
