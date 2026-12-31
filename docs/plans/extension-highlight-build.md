> Replaced on 31 Dec 2026 (extension 2.4.0): the modes, Top N sizes and blue underline below were removed. See "Words in colour" in AGENTS.md.

# Chrome extension: highlight settings audit and plan

## Audit: why the highlight features never worked properly

1. **Only two switches exist, and neither covers what learners asked for.**
   - "Always colour words" (`extension/popup.html`, `adapters/colour.js`) colours only words already saved in the learner's decks.
   - "Circle common words" (`ls-core.js`, `Rings`) only circles words on video subtitle lines.
   - There is no Top 50 / Top 100 highlight on normal web pages, and no setting for "every unknown word".

2. **Common-word circles never appear on web pages.** `makeWordSpan(..., claimRing)` only passes `claimRing` for subtitle lines, so a plain article gets no rings at all.

3. **Languages are dropped silently.** `RING_LANGS` (`background.js`) excludes Japanese, Chinese and Thai, so the feature does nothing for those learners and shows no message.

4. **Colouring needs a live login.** Deck colours come from `GET_DECK`, which needs a valid session. When logged out or when the session expires, nothing is coloured and nothing says why.

5. **Failures are hidden.** Many calls end in `.catch(() => {})` (`syncColour`, `toggleAlways`, the permission flow). A broken step looks like "the feature is off".

6. **Heavy page walk.** `colour.js` walks the whole document on every DOM change (debounced 600 ms) and has no mode to limit the work.

7. **No tests for highlights.** `npm run test:subs` covers subtitle parsing only. Nothing tests colouring, rings or the permission chain, so regressions went unnoticed.

8. **Offline data exists but is unused for highlights.** `extension/dict/coverage/<lang>.json` holds a frequency-ordered word list (`w`, one word per line) that could drive Top N without a login.

## Plan

**A. One settings model** in `chrome.storage.local` as `ls_highlight`:
- `mode`: `off` | `mine` (saved words) | `top` (common words not yet saved) | `mine+top` | `unknown` (every word not in a deck)
- `topN`: 50 | 100 | 200 | 500 | 1000
- `style`: `colour` | `underline`
- `scope`: `everywhere` | `subtitles` (subtitles only)

**B. Word source:** Top N comes from `core_vocabulary` (same as the app's Common Words decks) when logged in, and from the bundled `dict/coverage` list otherwise, so it works offline and when logged out.

**C. One engine:** `colour.js` reads `ls_highlight`, builds the target set once per change, and paints with the CSS Custom Highlight API. Deck colours keep the brand palette. Top N words use one shared colour. Unknown words use underline only, to avoid a wall of colour.

**D. Popup:** a single "Highlight" card with chips (Off · My words · Top 50 · Top 100 · Every unknown word) and a "Deeper settings" panel for count, style and scope. Alt+K toggles between Off and the last mode.

**E. Visible failures:** each failure writes a short reason to `ls_highlight_status` and the popup shows it (e.g. "Log in to colour your saved words").

**F. Tests:** a headless Playwright test loads `ls-core.js` and `colour.js` into a fixture page with stubbed messages, and checks the highlight counts for each mode and each language.

**G. Stremio Web:** test on `web.stremio.com` with the real extension (see below).

## Stremio: tapping subtitles that can't be copied

Stremio Web is in `extension/sites.js`. In principle the universal adapter already works there: it catches the subtitle file the player downloads, then shows the dual subtitles in its **own** overlay, so the words are clickable even when the player's text can't be copied. This is **not yet verified**: the build sandbox cannot reach Stremio, so it needs a real test on web.stremio.com. The desktop and Android Stremio apps cannot be clicked from the browser; they only get the add-on route (`docs/MEDIA_COMPATIBILITY.md`).

Test to run: open a film on web.stremio.com with an OpenSubtitles Japanese track, switch LinguaScript on for that site, and confirm that (1) the subtitle file is caught, (2) Japanese words are split correctly, and (3) a click on a word opens the translation card.
