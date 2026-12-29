/**
 * The admin's areas. The master (role "admin") opens everything and ticks, per
 * person, which of the `share` areas they see (/admin/admin → table
 * team_access). The database checks the same list with can_open(), so hiding a
 * tab is never the only lock. Keep the ids in step with docs/sql/admin-team.sql.
 */
export const ADMIN_AREAS = [
  { id: "home", label: "Home", hint: "What needs you today.", share: false, gives: "" },
  { id: "people", label: "People", hint: "Who signed up, what they speak and what they want to learn.", share: true, gives: "Sees learners' emails and languages" },
  { id: "campaigns", label: "Campaigns", hint: "Gift links to share. Each one shows who used it.", share: true, gives: "Can make free Pro links" },
  { id: "ugc", label: "UGC", hint: "Videos from creators, from first idea to posted.", share: true, gives: "Adds and moves creator videos" },
  { id: "tracking", label: "Tracking", hint: "The deep numbers live in PostHog. These buttons take you there.", share: true, gives: "Buttons to PostHog and the other trackers" },
  { id: "partners", label: "Partners", hint: "Affiliates, and schools that got in touch.", share: true, gives: "Sees affiliates' sales and school requests" },
  { id: "videos", label: "Videos", hint: "Films, subtitles and the rows on the home page.", share: true, gives: "Adds, changes and deletes films" },
  { id: "website", label: "Landing pages", hint: "Choose the homepage and loading screens.", share: true, gives: "Can change the live homepage" },
  { id: "tools", label: "Tools", hint: "HubSpot, Miro, Confluence, Buffer, PostHog and the database, in one place.", share: true, gives: "Opens the team's outside tools" },
  { id: "payments", label: "Payments", hint: "Make a payment link, or give someone Pro.", share: false, gives: "" },
  { id: "team", label: "Team", hint: "Check-ins and meetings.", share: false, gives: "" },
] as const;

export type AdminArea = (typeof ADMIN_AREAS)[number]["id"];
export const SHARED_AREAS = ADMIN_AREAS.filter((a) => a.share);

/** Quick starts for the master. Every tick can still be changed per person. */
export const JOBS: { name: string; areas: AdminArea[] }[] = [
  { name: "CRO manager", areas: ["tracking"] },
  { name: "UGC manager", areas: ["ugc"] },
  { name: "Marketing", areas: ["campaigns", "ugc", "tracking"] },
  { name: "Partner manager", areas: ["partners"] },
  { name: "Video editor", areas: ["videos"] },
  { name: "Engineer", areas: ["website", "tracking"] },
];

/** Payments are for the master only; Home and Team are for everyone on the team. */
export const areasFor = (master: boolean, ticked: string[]) =>
  ADMIN_AREAS.filter((a) => master || a.id === "home" || a.id === "team" || (a.share && ticked.includes(a.id)));
