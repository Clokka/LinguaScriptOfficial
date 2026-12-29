# LinguaScript marketing blueprint (launch plan, draft 1)

> Draft for Rowan and Félix. Built from `docs/POSITIONING.md` (source of truth). Change this file when a decision changes; say why in the commit message. Numbers come from the repo or are marked **to measure**.

---

## 1. What we are selling, in one line

**LinguaScript teaches you the words that matter most first, then lets you hear them in videos you love, and use them by speaking and writing, one short guided lesson a day.**

- Headline options: "The 100 words behind half of everything people say. Then the next 900, inside the shows you love." · "Learn the words that matter. Hear them in real videos. Use them."
- Do **not** say "first" or "only" unless we can prove it (`docs/POSITIONING.md` §2).

## 2. Who we sell to first

**One funnel for 90 days: the guided beginner.** Adults (16+), A0–A2, who have tried apps and can't follow real speech. Their question: *"What should I learn today?"*

Second, later: the online English teacher (class codes, homework, proof of progress). Parents and schools come after that.

**Open decision for Rowan:** keep "adult guided beginner" (recommended), or narrow it to one group (e.g. "adults learning Spanish for travel") for easier ads and SEO.

## 3. The funnel (what a stranger does, step by step)

| Stage | Where they land | What gets them to the next stage | Free? |
|---|---|---|---|
| Find us | Google: `/words/<language>`, `/top-1000`, `/learn` articles | Useful list, "I know it" buttons | Yes |
| Try | `/gift` or `/demo` (Instagram path) | Save 3 words, build one line | Yes |
| Start | `/onboarding` → free account | Personalised first lesson | Yes (paywall plan decides what's paid) |
| Habit | `/home` (one next step), daily lesson | Gold reviews, progress | Per paywall plan |
| Share | Progress card, buddy invite, partner link | Friends and reviews | Yes |

Attraction offers (Hormozi's idea, top of the funnel): the free demo, the free word lists and the free gift. They bring people in cheaply. The money comes from the course after that.

## 4. Message (from POSITIONING §7)

1. Headline: the promise above.
2. Sub-line: "A course built for you: 10 minutes a day, the most common words first, in videos about what you love."
3. Three proof points, all sourced:
   - "100 words = about half of real speech" (film/TV counts, `src/data/wordlists`; the table on `/words` shows the numbers per language).
   - "Videos you'll understand 95% of" (coverage target from `src/lib/coverage.ts`).
   - "Speak and write with your new words every day."
4. How it works: Learn → Watch → Use (red → green).
5. Works everywhere: extension, Android, scan a page, ChatGPT/Claude, Anki/Quizlet (helpers, second place).
6. Trust: `/learn` research with sources, real learner stories (with permission), founder story, free word lists.
7. One button: "Build my course".

## 5. Trust without fake reviews (how we get testimonials)

- Ask learners after a **real** milestone (e.g. "Common Words deck complete"): one question, one link, no reward tied to a good review.
- Let them post their own progress card (extension share card).
- Put on the site only real quotes, with first name or initial and their permission. Keep a note of who agreed.
- No invented reviews, no paid "reviews" without clear disclosure. UK consumer law bans fake reviews.

## 6. 90-day plan (weekly actions, most important first)

**Weeks 1–2: measure before spending**
1. Connect HubSpot (contacts and deals) — see §8. Without this we can't see who came from where.
2. Check PostHog funnel: visit → demo → account → first lesson. Write the four numbers down.
3. Fix the admin "Tracking" area so the buttons go to the right PostHog dashboards (§8).

**Weeks 3–4: first real users**
4. Run the Instagram path (`/gift`, `/demo`) with 10 posts; track which post sends signups (`/ig/...` links, `from=` tags).
5. Ask 5 new learners the Mom Test questions (what did you try before, what stopped you, what would make you come back). Write the answers in HubSpot notes.
6. Publish the first 3 free word lists' pages to search (already built: check `public/sitemap.xml`).

**Weeks 5–8: repeat what works**
7. Double the posts that sent signups; stop the ones that didn't after 3 tries.
8. Start the progress-card sharing prompt after real milestones.
9. Ask the first 10 engaged learners for a one-line quote (with permission).

**Weeks 9–12: decide**
10. Read the funnel numbers. Keep one channel that works, add a second only if the first is steady.
11. Update this plan with what the numbers said.

## 7. Numbers we track (and where)

| Number | Where it lives | Target |
|---|---|---|
| Visitors → demo started | PostHog | **to measure** (first 4 weeks = baseline) |
| Demo → free account | PostHog `onboarding_completed` | **to measure** |
| Account → first lesson done | PostHog | **to measure** |
| Signups by source | HubSpot + PostHog `utm_*` | Every signup has a source |
| Paid conversion | Stripe via HubSpot | Set after the paywall decision |
| Testimonials on the site | Admin → Campaigns (note of consent) | 5 real quotes by week 8 |

No target is set yet on purpose: first measure for 4 weeks, then set real targets.

## 8. Admin and analytics audit (what is missing)

**Admin today** (`src/lib/adminAreas.ts`): Home, People, Campaigns, UGC, Tracking, Partners, Videos, Landing pages, Payments, Team.

**Gaps for Félix's work:**
1. **HubSpot:** not connected in the code (only mentioned in `docs/plans/`). Build: a server-side sync (edge function) that sends new accounts and source tags to HubSpot. Never send learner data we don't need (`docs/` privacy rules).
2. **Post-hoc analytics:** a "Marketing" area showing signups by source, funnel steps and paid conversion, read from the database through a function, not from PostHog scripts in the admin.
3. **Tech stack panel for Félix:** a read-only page listing the stack (below). Simple to add.
4. **Access for Félix:** a new admin area permission in `team_access`, limited to Marketing. Needs the SQL in `docs/sql/admin-team.sql` run by hand, and Rowan's approval (see §10).
5. **Google Drive / Confluence / Miro:** links only, in the admin (no login details stored in the code).

**Tech stack (from `package.json` and the repo):**
- Website and app: React 18, Vite, TypeScript, Tailwind CSS, shadcn/Radix UI, React Router, TanStack Query, Framer Motion.
- Backend: Supabase (Postgres, auth, edge functions, storage) in the project `wxlvxkeqhdlknthmliql` (see `docs/audits/login-outage-2026-11-24.md`).
- Analytics: PostHog (only after cookie consent, `src/lib/consent.ts`).
- Payments: Stripe (webhooks), RevenueCat for app purchases.
- Mobile: Expo / React Native (`mobile/`), Android plugins (ML Kit, widgets).
- Video: Remotion (renders), Google Gemini via the `aiChat` / `transcribe-audio` functions.
- Email: Resend via the Supabase auth email hook.
- Hosting: Cloudflare (static site and `moved-site/` worker).

## 9. What to do this week (concrete)

| # | Task | Owner | Done when |
|---|---|---|---|
| 1 | Rowan reviews §2 (ICP) and §4 (headline) | Rowan | Decision written here |
| 2 | Write down the four PostHog funnel numbers | Rowan | Numbers in §7 |
| 3 | Félix reviews this file and marks what to change | Félix | Comments in the file or a call |
| 4 | Approve admin access for Félix (§10) | Rowan | Access works |
| 5 | Connect HubSpot (plan first, then build) | Agent + Félix | Test contact appears |

## 10. Decisions needed before anything is changed

These change who can see data, so Rowan decides first:
1. **Admin access for felixmartel70@gmail.com:** add a Marketing area for Félix, with no payments and no learner emails unless Rowan agrees. Run the SQL by hand after review.
2. **Google Drive sharing:** which folders, and view or edit.
3. **HubSpot:** which account owns the data, and what learner fields go there.
