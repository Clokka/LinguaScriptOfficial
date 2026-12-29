/**
 * The team's outside tools, shown in the admin's "Tools" area (src/components/admin/ToolsArea.tsx).
 *
 * - `openUrl` is always shown as an "Open" button.
 * - `embedUrl` is optional. Only set it to a link the tool itself offers for embedding
 *   (for example a PostHog shared dashboard or a Miro board embed link). Many sites
 *   refuse to load inside another page; the admin then shows a note and the Open button.
 * - No passwords or API keys go in this file. Data connections (HubSpot, Buffer, Stripe)
 *   need a server-side function and a secret stored in Supabase, added later.
 */
export type AdminTool = {
  id: string;
  name: string;
  what: string;
  openUrl: string;
  embedUrl?: string | null;
  status: "ready" | "needs-setup" | "not-connected";
  note?: string;
};

export const ADMIN_TOOLS: AdminTool[] = [
  {
    id: "posthog",
    name: "PostHog",
    what: "Visitors, sign-ups, languages and funnels.",
    openUrl: "https://eu.posthog.com",
    embedUrl: null,
    status: "needs-setup",
    note: "Paste a shared dashboard link here to show it inside the admin.",
  },
  {
    id: "hubspot",
    name: "HubSpot CRM",
    what: "Contacts, deals and sales emails.",
    openUrl: "https://app-eu1.hubspot.com",
    embedUrl: null,
    status: "needs-setup",
    note: "HubSpot does not allow its own pages inside other sites. Showing CRM data here needs a private app token on the server (next step).",
  },
  {
    id: "miro",
    name: "Miro",
    what: "Team planning and flow boards.",
    openUrl: "https://miro.com",
    embedUrl: null,
    status: "needs-setup",
    note: "Paste a board's embed link here (from Miro's Share → Embed).",
  },
  {
    id: "confluence",
    name: "Confluence",
    what: "Team meeting notes and plans.",
    openUrl: "https://www.atlassian.com/software/confluence",
    embedUrl: null,
    status: "needs-setup",
    note: "Confluence pages usually need a login and block embedding. Open it in a new tab.",
  },
  {
    id: "buffer",
    name: "Buffer",
    what: "Scheduling social posts.",
    openUrl: "https://publish.buffer.com",
    embedUrl: null,
    status: "needs-setup",
    note: "Buffer blocks embedding. Its data would need the Buffer API and a token on the server.",
  },
  {
    id: "stripe",
    name: "Stripe",
    what: "Payments and subscriptions.",
    openUrl: "https://dashboard.stripe.com",
    embedUrl: null,
    status: "not-connected",
    note: "Stripe is not connected to the tools here yet.",
  },
  {
    id: "supabase",
    name: "Supabase (database)",
    what: "LinguaScript's database, auth and functions. The admin already reads from it.",
    openUrl: "https://supabase.com/dashboard",
    embedUrl: null,
    status: "ready",
    note: "The database is not shown here. Only the team with the Supabase login can open it.",
  },
];
