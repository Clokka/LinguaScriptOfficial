// The backend: takes the page's visit and click counts and passes them to
// PostHog. Nothing is stored on the visitor's device and no IP address,
// browser details or account are sent on. `visit` is a random number made for
// one page view, so one person coming back twice counts as two visits.
const EVENTS = { moved_page_viewed: [], moved_link_clicked: ["target", "place"], moved_picture_seen: ["picture"] };
const ok = (v) => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

/** Checks what the page sent; returns the PostHog event, or null if it isn't ours. */
export function toEvent(body, request, key) {
  const fields = body && Object.hasOwn(EVENTS, body.event) ? EVENTS[body.event] : null;
  if (!fields || !ok(body.visit)) return null;
  const properties = {
    $process_person_profile: false,
    $geoip_disable: true,
    $ip: "0.0.0.0",
    site: "moved",
    country: request.cf?.country ?? "unknown",
    device: /Mobi|Android|iPhone|iPad/i.test(request.headers.get("user-agent") ?? "") ? "phone" : "laptop",
  };
  for (const f of fields) {
    if (!ok(body[f])) return null;
    properties[f] = body[f];
  }
  return { api_key: key, event: body.event, distinct_id: `moved-${body.visit}`, properties, timestamp: new Date().toISOString() };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") return Response.json({ ok: true });
    if (url.pathname !== "/api/event") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response("Use POST", { status: 405 });
    if (request.headers.get("origin") !== url.origin) return new Response("Wrong site", { status: 403 });
    const text = await request.text();
    if (text.length > 500) return new Response("Too big", { status: 413 });
    let body = null;
    try { body = JSON.parse(text); } catch { /* handled below */ }
    const event = toEvent(body, request, env.POSTHOG_KEY);
    if (!event) return new Response("Bad event", { status: 400 });
    ctx.waitUntil(
      fetch("https://eu.i.posthog.com/i/v0/e/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(event),
      }).then((r) => { if (!r.ok) console.error("PostHog said", r.status); }).catch((e) => console.error("PostHog failed", String(e))),
    );
    return new Response(null, { status: 204 });
  },
};
