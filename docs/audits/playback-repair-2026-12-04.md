# Playback repair audit and implementation prompt

Date: 4 December 2026. Scope: targeted, read-only audit to conserve the user's remaining credits. No application changes, database changes, deployments or publication were made.

## Findings

### 1. Classroom — first priority

**Confirmed:** `/classes` displays the assigned task in the screenshot. The player then displays “Film not found”. In `src/pages/Watch.tsx:690`, the film request ignores its error and runs independently of auth readiness; every missing result becomes the same message at line 1434. That message is not evidence that subtitles are still processing: film loading fails before subtitle loading begins.

**Likely causes to verify:** a private teacher film is hidden from the student by missing class-access permissions, or the film request ran before the student's session was ready. The repository has a specific fix in `docs/sql/homework-videos.sql` / migration 0021. Its presence in Git does not establish that it reached the database serving the live site. The exact failing film and live policies were not queried in this audit.

**Readiness gaps:** `TeacherNewClip.tsx` checks captions for private YouTube films, but public films and pasted LinguaScript film IDs can bypass that check. The only teacher status is “Adding video…”. `MyClasses.tsx` silently converts failed class/task requests to empty lists. Stored subtitle reads also discard errors. A successful assignment therefore does not consistently establish student-readable, saved original subtitles.

**Navigation:** a homework card already links to `/classes` from Home, but only renders when tasks exist. Add an always-accessible “My classes” action for enrolled students and an explicit “Watch lesson” action on each task. Do not rebuild navigation.

### 2. Onboarding

**Confirmed:** `Onboarding.tsx:459–558` autoplays an embedded video and sends learners into a guided watch demo. There is even a fallback to any public film, potentially in the wrong language. `/explain` already contains a product explanation; reuse its subject matter in a short, skippable final onboarding step, not the entire page layout. Preserve the video demo for future extension use, but leave it inactive in normal web/app onboarding. Preserve language, level, one hobby, goal, guest persistence and completion tracking.

### 3. Stremio

**Confirmed live:** both the installed add-on endpoint and the app-configured backend returned manifest version 1.1.0. A sample movie (`tt0133093`) returned one French source; that source downloaded successfully and contained SRT timestamps. A working manifest alone is not proof of dual-subtitle playback.

**Confirmed in code:** settings deliberately redirect to `/stremio`; that redirect is not a repair or progress check. The page defaults to French/English and does not restore the installed pair. Subtitle discovery failures become empty lists, concealing the reason. The add-on returns a display label such as “LinguaScript French + English” in the `lang` field instead of an ISO language code: verify this against the Stremio protocol and correct its metadata. Generated SRT translation happens when the file is requested; translation failure can produce an original-only file that is then cached.

**Not verified:** the exact film/episode in the screenshot, generated dual SRT download, translation latency and native Stremio playback. To conserve money, this audit did not translate an entire film. No conclusion that the old endpoint is dead: it responded successfully here.

### 4. Chinese translation

**Confirmed:** the Chinese screenshot is the extension's word popup, so a website-only repair would miss the reported surface. The website's instant dictionary supports only `fr-en` (`src/lib/instantDict.ts:16`); the extension also loads only the French/English pack (`extension/background.js:423–438`). Chinese misses require online translation. The website claims to race browser/server translation, but actually awaits a dictionary lookup, then a browser attempt, before starting the server fallback. This can add multiple waits. Chinese word segmentation already exists in `src/lib/wordSegments.ts`; test and reuse it rather than replacing Chinese words with individual characters.

**Not established:** the failed request behind the photographed popup. Inspect the extension translation error before assigning a specific provider cause. A missing pack explains dependence on the network, not every failure.

## Cheapest implementation sequence

1. Repair and verify one teacher → student lesson with saved subtitles. Fix the access/auth category, not just its error text.
2. Replace onboarding's final video step with a concise product explanation and finish at `/home`.
3. Repair Stremio metadata/settings and verify one real generated subtitle file and playback.
4. Fix Chinese translation failure and add a small, licensed Chinese→English local dictionary to both website and extension; expand only after testing common taps.

Do one phase per request if credits are tight. Do not spend the budget on a redesign, bulk AI translation, new providers or unrelated SEO work.

## Copy-paste implementation prompt

> Repair LinguaScript's classroom playback first; keep work tightly scoped and conserve credits. Read `docs/audits/playback-repair-2026-12-04.md` and the existing project rules. Do not publish through Lovable, change domains, Google sign-in settings or switch the backend. Confirm which backend the live app actually uses before any database operation; never assume the managed tool target matches it.
>
> **Phase 1 — classroom:** Reproduce with an authorised teacher and a separate enrolled student. Trace the actual assigned film, membership, saved subtitle rows and permission error. Wait for auth hydration before Watch requests; reset/retry correctly on film/session changes, and distinguish a missing film, access denial and temporary failure. Inspect whether `docs/sql/homework-videos.sql` reached the live backend; apply only a verified missing fix, preserving class-only access and teacher privacy. Never make private films public. Check subtitle read permissions without broadening them globally. Validate saved learning-language subtitles for every assignment path, including public films and pasted LinguaScript links. Show real stages using existing film/SRT loading animations: checking video, loading subtitles, saving subtitles, setting lesson, ready/error. Do not say “uploading video” for a YouTube link or invent percentage progress. Publish the assignment only after readable original captions are saved; provide retry and an SRT upload fallback using the existing parser if captions are unavailable. Student translation failure must not remove usable original captions. Surface task-loading errors in `/classes`; add My classes for enrolled students and Watch lesson per task. Verify the student opens the lesson and sees/taps LinguaScript subtitles, while an unrelated account cannot read the private film. Keep tests for these access/readiness rules.
>
> **Phase 2 — onboarding:** Reuse existing explanation content for a brief final step: frequent words → watch content → tap/save → review. Remove autoplay and the mandatory watch demo from normal onboarding. Preserve its code behind an inactive explicit extension-demo entry, with no automatic launch. Retain existing profile/guest saves, one hobby and tracking; fix saved-step compatibility. Verify guest and signed-in completion reaches `/home` without video loading.
>
> **Phase 3 — Stremio:** Do not treat manifest success as playback success. Verify metadata against the Stremio subtitle protocol, including ISO `lang`; keep a recognisable LinguaScript label through supported metadata. Preserve the selected language pair when settings opens `/stremio`, and explain when reinstalling an updated pair is necessary. Use the existing configured function origin rather than introducing another hardcoded backend. Keep `verify_jwt=false`, public subtitle access, source-host allowlisting and existing caches. Expose a lightweight availability check without translating a whole movie automatically. Diagnose missing source versus download failure versus translation failure. Never cache an original-only failure as a completed dual translation. Test listing → generated SRT with both languages → native player selection on one authorised film/episode; report native playback unverified if no client is available. Standard SRT subtitles do not provide personal deck colours or automatic account progress: do not promise those.
>
> **Phase 4 — Chinese:** Reproduce the extension popup failure with Chinese→English first. Inspect its actual translation request and language codes. Add a small licensed dictionary (for example, verified CC-CEDICT entries with required attribution), not guessed AI meanings or a massive initial bundle. Load it only for the selected pair and sync website/extension through the existing pack flow. Preserve Simplified/Traditional lookup and multi-character segmentation. Use local meanings immediately; bound online dictionary waits and genuinely start browser/server fallbacks concurrently when needed. Keep Save usable and show a retry when translation fails; retain saved words. Test real common words such as 我, 你, 是, 喜欢 and 学习, repeated offline lookup, a multi-character word and an unknown word. Do not assert pinyin is a meaning. Do not add an arbitrary dictionary-upload settings panel unless the packaged-dictionary approach cannot meet the need.
>
> Run only relevant tests and check current preview errors; do not run a broad manual build. Report separately what was changed, what was verified end-to-end and any external blocker. Stop after Phase 1 if remaining credits are insufficient.