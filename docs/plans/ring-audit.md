# Circle common words: audit and plan

## What the feature is
"Circle common words" (pop-up switch, `ls_rings`) puts an orange circle on the
most common words in a video's subtitle line, from the learner's current
Common Words deck (Top 50, then Top 100, 150…). At most 4 circles per line.

## Why it looked broken (found in this audit)
1. **The switch was stored as Off.** The pop-up said "Off. Turn it on…". Nothing
   circles while it is off. The markup started as ON, so the pop-up could show
   ON before the stored value loaded, and the click handler read the page
   instead of the stored value.
2. **Account lookup failure killed the whole list.** For a signed-in learner,
   `getRingPool` loaded languages and saved words first. Any error there made
   the list fail with no message. Fixed in 2.3.0: the common-word list still loads.
3. **Silent failures.** Errors only went to the console. The pop-up now shows
   the reason ("On, but no circles yet: …").
4. **Few circles by design.** Max 4 per line, only words in the current band
   that are not yet saved. A video can show no circles for a while, which looks
   like a bug.

## Checked and working (browser tests, stubs for Chrome and the database)
- Subtitle words get the `ls-ring` class and the orange circle style.
- Common-word list returned for signed-out and signed-in learners, including
  when the account lookup fails.
- Pop-up switch: stored Off shows Off; one click turns it On; a second click
  turns it Off; the stored value is what changes.

## Not yet checked (needs the live site)
- The live common-word table for French answers with rows (the sandbox cannot reach it).
- Circles on a real YouTube video with subtitles on.

## Plan
1. Ship 2.3.1 (done in this change): switch from stored value, explicit default
   ON on install/update, error and account messages in the pop-up.
2. Rowan: on a French YouTube video with subtitles, check the pop-up line and
   `LSCore.Rings._pool.size` in the console.
3. If the pool is 0 with no error: check `core_vocabulary` has French rows
   (`select count(*) from core_vocabulary where language='fr';`).
4. Add a test to `npm run test` that runs the ring and pop-up checks in
   `docs/plans/ring-audit.md` (scripts in the scratchpad now).

## Prompt for the next session
"Circles on common words are off for a learner. Read docs/plans/ring-audit.md.
Check the stored `ls_rings` value first, then `GET_RING_POOL` with and without
an account, then the subtitle path (`makeWordSpan` with claim=true). Do not
change the lookup order or the 4-per-line limit without asking. Test in
Chromium with stubs, then build a new zip in extension-build/."

## YouTube audit (2.3.2)
YouTube has two subtitle modes (`extension/adapters/youtube.js`):
1. **Caption file** (`mount` → `fetchSubtitles` → `startSync` → `renderPrimary`).
2. **On-screen captions** when the caption file is refused (`startScreenCaptions`
   → `LSCore.LiveCaptions` → `renderPrimary` in `ls-core.js`).

Both call the ring code (`Rings.beginLine` + `makeWordSpan(…, true)`).

Tested in Chromium with a fake watch page, fake `<video>` and fake caption
track (`ringtest/yt.js` in the session scratchpad):
- Caption-file mode: "maison", "chat", "le" get circles. Passes.
- On-screen mode (caption file blocked): circles show once the caption text
  changes. Passes. If the text never changes, nothing is drawn (correct).

Fixed in 2.3.2:
- The ring list now retries (up to 5 times, 3–15 s apart) when it fails, instead
  of waiting for a language change.
- Highlight options are no longer greyed out. Picking one turns colouring on.

Not found in code: a YouTube-only break. What is still unknown needs the live
YouTube page: its real caption DOM, and whether its CSS clips the circles.
Check on a French video with subtitles on:
- The "Circle common words on videos" line in the pop-up.
- The subtitle panel status line (under the video).
- Console: `LSCore.Rings._pool.size` and `LSCore.Rings._on`.
