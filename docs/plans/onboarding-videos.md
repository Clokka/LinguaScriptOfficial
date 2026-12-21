# Onboarding intro videos: audit and plan

## What happens today

- The intro video per language is hard-coded in `src/lib/tourSteps.ts` (`TOUR_TRAINING_BY_LANG`).
- `getTourTrainingId(lang)` returns the ID, or nothing. Onboarding (`src/pages/Onboarding.tsx`) shows the video step only when there is an ID (`totalSteps` = 4, else 3).
- The demo then looks the video up in the `films` table by language, `is_public`, and URL containing the ID. If no row matches, it falls back to another public film in the same language, and if there is none it goes to Discover.
- Admin (`src/pages/Admin.tsx`) manages films and catalog rows. It has no control for intro videos.

## Problems

1. **Changing a video needs a code deploy.** Rowan has to ask for a code change every time a link changes.
2. **Two sources must agree.** The link lives in code, but the film must also be a public row in `films`. If the row is missing, the demo silently falls back or skips.
3. **No check in admin.** Nothing shows which languages have a video, or whether its film row exists.

## Plan

**Step 1: a table.** `public.onboarding_videos` with `language` (primary key), `youtube_id`, `title`, `is_active`, `updated_at`. Read-only for everyone signed in, write for the admin role (same role check as the other admin tables).

**Step 2: admin screen.** A table in Admin (or HQ) with one row per language: flag, language name, YouTube link box, on/off switch, and a status column ("film row found" / "no film row"). Saving writes the table and can also add the film as public.

**Step 3: onboarding reads the table.** `Onboarding.tsx` reads `onboarding_videos` once, falls back to `TOUR_TRAINING_BY_LANG` if the table is empty or unreachable, and keeps the same 3-or-4 step rule.

**Step 4: migration.** Seed the table with the 10 current links. Ship a re-runnable `docs/sql/onboarding-videos.sql` (IF NOT EXISTS, drop policy if exists, `NOTIFY pgrst, 'reload schema'`) for the Supabase SQL editor, as the project rules require.

## Decisions needed from Rowan

- Should the admin save also insert the film row as public, or only store the link?
- Should a language with an inactive video skip the step (as now), or show a default?

## Not in this plan

- Which films each language uses for the demo after the intro (separate from the intro video).
