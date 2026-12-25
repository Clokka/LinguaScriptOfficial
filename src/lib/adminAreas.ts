/** Which team job opens which admin area. The database rules (RLS) are the real lock. */
export const ADMIN_AREAS = [
  { id: "home", label: "Home", hint: "What needs you today.", roles: ["admin", "marketer", "engineer"] },
  { id: "people", label: "People", hint: "Who signed up, what they speak and what they want to learn.", roles: ["admin"] },
  { id: "campaigns", label: "Campaigns", hint: "Gift links to share. Each one shows who used it.", roles: ["admin"] },
  { id: "ugc", label: "UGC", hint: "Videos from creators, from first idea to posted.", roles: ["admin", "marketer", "engineer"] },
  { id: "tracking", label: "Tracking", hint: "The deep numbers live in PostHog. These buttons take you there.", roles: ["admin", "marketer", "engineer"] },
  { id: "payments", label: "Payments", hint: "Make a payment link, or give someone Pro.", roles: ["admin"] },
  { id: "partners", label: "Partners", hint: "Affiliates, and schools that got in touch.", roles: ["admin", "marketer"] },
  { id: "videos", label: "Videos", hint: "Films, subtitles and the rows on the home page.", roles: ["admin"] },
  { id: "team", label: "Team", hint: "Check-ins, meetings and logins.", roles: ["admin", "marketer", "engineer"] },
] as const;

export type AdminArea = (typeof ADMIN_AREAS)[number]["id"];

export const areasFor = (roles: string[]) =>
  ADMIN_AREAS.filter((a) => (a.roles as readonly string[]).some((r) => roles.includes(r)));
