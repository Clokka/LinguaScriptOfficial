/**
 * Product analytics — one place for every PostHog event.
 *
 * THE FUNNEL (build this in PostHog → Product analytics → Funnel, in order):
 *   1. $pageview (landing)          — automatic
 *   2. cta_clicked                   — landing "Start" buttons
 *   3. signed_up                     — account created (email or Google)
 *   4. onboarding_completed          — language, hobby, goal chosen
 *   5. video_started                 — first value: a video opens
 *   6. word_saved   (first_word_saved once)  — the "aha" moment
 *   7. flashcard_reviewed / word_turned_green — the learning loop
 *   8. paywall_viewed → checkout_started → upgrade_completed — revenue
 *
 * Every event automatically carries the visitor's first-touch source
 * (utm_source / referrer), campaign and motivation (anime / exam / travel …),
 * so any funnel can be broken down by "which ad brought them".
 *
 * Event names are snake_case, past tense. Never put emails or free text in
 * properties. Tracking must never break the app, so everything is try/catch.
 */
import { posthogStarted, withPosthog } from "@/lib/posthog";
import { captureAttribution, segment } from "@/lib/experiments";
import { getLanguageLabel } from "@/lib/languages";

export type AnalyticsEvent =
  | "school_enquiry_submitted"
  | "cta_clicked"
  | "signup_started"
  | "signed_up"
  | "onboarding_language_chosen"
  | "onboarding_step_completed"
  | "onboarding_completed"
  | "video_started"
  | "video_completed"
  | "word_saved"
  | "words_exported"
  | "first_word_saved"
  | "flashcard_reviewed"
  | "word_turned_green"
  | "gold_word_tapped"
  | "daily_goal_reached"
  | "tester_picked"
  | "tester_joined"
  | "paywall_viewed"
  | "checkout_started"
  | "upgrade_completed"
  | "chrome_store_clicked"
  | "extension_connected"
  | "write_checked"
  | "linguascript_built"
  | "linguascript_saved"
  | "friend_invite_shared"
  | "speak_finished"
  | "studio_video_made"
  | "mcp_connect_clicked"
  | "stremio_addon_install_clicked"
  | "phone_gold_enabled"
  | "phone_gold_disabled"
  | "phone_widget_requested"
  | "phone_link_failed"
  | "phone_subtitles_enabled"
  | "phone_subtitles_disabled"
  | "phone_captions_anywhere_enabled"
  | "phone_captions_anywhere_disabled"
  | "phone_colour_enabled"
  | "phone_colour_disabled"
  | "phone_colour_style"
  | "overlay_prompt_shown"
  | "overlay_prompt_allowed"
  | "overlay_prompt_dismissed"
  | "page_scan_started"
  | "page_scanned"
  | "teacher_group_created"
  | "teacher_clip_created"
  | "teacher_student_invited"
  | "teacher_calendar_subscribed"
  | "teacher_calendar_connected"
  | "teacher_clip_added_to_lesson"
  | "student_calendar_subscribed"
  | "a1_unit_completed"
  | "a1_test_finished"
  | "a1_words_known_updated"
  | "a1_checklist_ticked"
  | "gift_opened"
  | "demo_step_completed"
  | "demo_completed"
  | "buddy_invited"
  | "laptop_link_sent"
  | "goal_plan_made"
  | "goal_plan_shared"
  | "video_added"
  | "video_carry_on"
  | "film_opened"
  | "film_saved"
  | "film_hidden"
  | "film_place_clicked"
  | "film_taste_changed";

type Props = Record<string, string | number | boolean | null | undefined>;

let registered = false;

/** Attach first-touch attribution to every event (call once at startup). */
export function initAnalytics() {
  if (registered || !posthogStarted()) return;
  registered = true;
  try {
    const attr = captureAttribution(); // first touch, saved per visitor
    const seg = segment();
    withPosthog((posthog) => posthog.register_once({
      first_source: attr.source,
      first_campaign: attr.campaign,
      first_motivation: attr.motivation,
    }));
    withPosthog((posthog) => posthog.register({ device: seg.device, browser_language: seg.browser_language, region: seg.region }));
  } catch { /* never break the app */ }
}

/** Type localStorage.setItem("ls.debugAnalytics","1") in the console to see every event. */
const debug = () => { try { return localStorage.getItem("ls.debugAnalytics") === "1"; } catch { return false; } };

export function track(event: AnalyticsEvent, props: Props = {}) {
  try {
    if (debug()) console.info("[analytics]", event, props);
    withPosthog((posthog) => posthog.capture(event, props));
  } catch { /* never break the app */ }
}

/** Fire an event only the first time on this device (e.g. first_word_saved). */
export function trackOnce(event: AnalyticsEvent, props: Props = {}) {
  const key = `ls.once.${event}`;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, new Date().toISOString());
  } catch { /* private mode: fall through and track anyway */ }
  track(event, props);
}

/** Person properties shown on the user's PostHog profile (for cohorts). */
export function setPerson(props: Props) {
  try {
    withPosthog((posthog) => posthog.setPersonProperties(props));
  } catch { /* never break the app */ }
}

/**
 * The languages as readable PostHog properties ("Portuguese", not "pt"), so a
 * report or a person's page says at a glance what they speak and want to learn.
 * Empty answers are left out, so they never wipe a real one.
 */
export function languageProps(a: { native?: string | null; learning?: string | null; level?: string | null }): Props {
  const props: Props = {};
  if (a.native) props.native_language = getLanguageLabel(a.native.toLowerCase());
  if (a.learning) props.learning_language = getLanguageLabel(a.learning.toLowerCase());
  if (a.level) props.language_level = /^(beginner|a1)$/i.test(a.level) ? "Beginner (A1)" : a.level.toUpperCase();
  return props;
}
