# Watch reviews and phone Google sign-in

## Findings

- `WatchGoalGate` used elapsed daily minutes as a permanent playback lock. Reviewing cards never reset those minutes and the component never checked card states. Pro and Free shared the same loop.
- Google returns were routed to a separate native callback screen. This could replace the WebView holding the pending nonce and return listener. Android can also deliver the link before `openAuthSessionAsync` resolves.

## Changes

- Keep the daily review reminder, but count only red/orange cards for the signed-in learner and video's language. A green-only deck does not block watching. A count failure does not block playback.
- Acknowledge the reminder once per account/language/day when choosing Review, Keep watching or Back. Returning from review no longer repeats the same reminder. The review ladder is unchanged.
- Keep native Google callbacks on the existing WebView screen; accept a callback only for the matching pending attempt, at most once. Listen to Android link delivery as well as the browser result. Cancellation/failure clears the pending attempt with a retry message.

## Verification and release

Browser check: app sign-in sends a valid attempt nonce, cancellation displays a retry message, and another attempt starts without runtime errors. This is a simulated native bridge, not real Google login.

Automated checks: `bun run test:watch-goal`, `bun run test:phone-google`, `bun run test:stremio`.
The Stremio test had stale assertions for display names after recent label changes; removed copy assertions, retaining functional subtitle/configuration checks.

A real phone Google sign-in cannot be verified without a native device. Release a new phone build for native routing changes; website changes reach Cloudflare through the connected main branch. Do not publish through Lovable or change provider/domain settings.

This checkout is already on main and recent changes are already committed there. No PR-creation tool or accessible GitHub API connection is available in this session, so no pull request or GitHub merge was performed. Existing sync commits are preserved, not rewritten. Live deployment/playback of the recent Stremio function remains unverified.

## Reusable verification prompt

> On a new phone build, sign in with Google through LinguaScript's browser page. Confirm return to the existing app page, account loading, and no backend-address consent screen. Cancel and retry once. With a Pro test account, reach the daily watch goal with red/orange cards, choose Review and turn them green, then return to the same video and confirm uninterrupted playback. Repeat with an already-green deck and another learning language. Check Free follows the same completion rule. Do not change the SRS ladder, publish through Lovable, or alter OAuth provider settings. Report actual device results and any remaining blocker; do not treat mock sign-in as a successful real login.