// linguascript.co.uk is static files (dist/), plus this small door for AI apps:
//   https://linguascript.co.uk/mcp  ← the link people paste into ChatGPT or Claude.
// It passes requests to the "mcp" function and the login to our auth server, so nobody sees a Supabase address.
// Only the paths in wrangler.jsonc "run_worker_first" come here; every other page is served as before.
const BACK = "https://wxlvxkeqhdlknthmliql.supabase.co";
const SITE = "https://linguascript.co.uk";
const CORS = {
  "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id",
  "access-control-expose-headers": "mcp-session-id, www-authenticate",
};
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

/** Sends the request on, with only the headers it needs (never cookies). */
function pass(request, url) {
  const headers = new Headers();
  for (const h of ["authorization", "content-type", "accept", "mcp-session-id", "mcp-protocol-version", "last-event-id"]) {
    const v = request.headers.get(h);
    if (v) headers.set(h, v);
  }
  return fetch(url, { method: request.method, headers, body: request.method === "POST" ? request.body : undefined, redirect: "manual", ...(request.method === "POST" ? { duplex: "half" } : {}) });
}
function open(res, extra = {}) {
  const headers = new Headers({ ...CORS, ...extra });
  for (const h of ["content-type", "mcp-session-id", "cache-control"]) { const v = res.headers.get(h); if (v) headers.set(h, v); }
  return new Response(res.body, { status: res.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname.replace(/\/$/, "");
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });

    if (path === "/mcp") {
      // Someone opened the link in a browser: show them how to connect.
      if (request.method === "GET" && (request.headers.get("accept") || "").includes("text/html")) return Response.redirect(`${SITE}/ai`, 302);
      if (!["GET", "POST", "DELETE"].includes(request.method)) return json({ error: "method_not_allowed" }, 405);
      const res = await pass(request, `${BACK}/functions/v1/mcp`);
      return open(res, res.status === 401 ? { "www-authenticate": `Bearer resource_metadata="${SITE}/.well-known/oauth-protected-resource/mcp"` } : {});
    }
    if (path.startsWith("/.well-known/oauth-protected-resource"))
      return json({ resource: `${SITE}/mcp`, resource_name: "LinguaScript", authorization_servers: [SITE], scopes_supported: ["openid", "email", "profile"], bearer_methods_supported: ["header"] });
    if (path.startsWith("/.well-known/oauth-authorization-server") || path === "/.well-known/openid-configuration")
      return json({
        issuer: SITE, authorization_endpoint: `${SITE}/oauth/authorize`, token_endpoint: `${SITE}/oauth/token`, registration_endpoint: `${SITE}/oauth/register`,
        jwks_uri: `${BACK}/auth/v1/.well-known/jwks.json`, response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none", "client_secret_basic", "client_secret_post"],
        scopes_supported: ["openid", "email", "profile"], response_modes_supported: ["query"], subject_types_supported: ["public"], id_token_signing_alg_values_supported: ["RS256", "ES256"],
      });
    if (path === "/oauth/authorize" && request.method === "GET") {
      const to = new URL(`${BACK}/auth/v1/oauth/authorize`);
      url.searchParams.forEach((v, k) => { if (k !== "resource") to.searchParams.append(k, v); });
      const res = await fetch(to, { redirect: "manual" });
      const next = res.headers.get("location");
      return next ? new Response(null, { status: 302, headers: { location: next, "cache-control": "no-store" } }) : open(res);
    }
    if (path === "/oauth/token" && request.method === "POST") return open(await pass(request, `${BACK}/auth/v1/oauth/token`), { "cache-control": "no-store" });
    if (path === "/oauth/register" && request.method === "POST") return open(await pass(request, `${BACK}/auth/v1/oauth/clients/register`), { "cache-control": "no-store" });
    return env.ASSETS.fetch(request);
  },
};
