# Restore reliable lessons and subtitles

## Audit result
- **Classes:** “Film not found” occurs before subtitles load. The player hides request errors and can fetch before sign-in finishes. A class-only access migration exists, but its live application needs verification.
- **Onboarding:** the last step still autoplays a video and launches a guided demo. Existing explanation content can replace it.
- **Stremio:** the manifest and a sample French source work. Generated dual subtitles and native playback remain unverified; settings just opens the installation page.
- **Chinese:** the photographed failure is in the extension. Only French has an instant local dictionary on both surfaces.

## Proposed work, in budget order
1. **Fix classroom playback first.** Verify student access, saved original captions and the exact failing lesson. Add clear preparation/error states, retry, My classes and Watch lesson actions. Test with teacher, enrolled student and unrelated account; keep private films private.
2. **Simplify onboarding.** Replace the final video with a short explanation. Preserve the demo inactive for future extension use, existing answers and guest saves. Finish at Today.
3. **Repair Stremio.** Verify subtitle metadata, restore settings language choices, distinguish missing captions from failures, and check a generated two-language SRT before claiming playback works.
4. **Make Chinese taps reliable.** Diagnose the extension failure, add a small licensed Chinese→English dictionary shared with the website, and bound online fallback waits.

## Technical details
Reuse existing player/SRT animations, explanation content, dictionary pack flow and tests. Verify the live backend before database work. No broad redesign, new paid service, bulk film translation, domain/provider changes or Lovable publication. If credits run short, complete classroom repair only.

The full evidence and reusable implementation prompt are in `docs/audits/playback-repair-2026-12-04.md`. This turn audited and documented only; it did not repair application behaviour.