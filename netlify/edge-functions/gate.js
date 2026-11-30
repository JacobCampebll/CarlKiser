// Every request to the site passes through here. No valid session = no access.
import { readSession } from "../lib/auth.mjs";

export default async (request, context) => {
  const email = await readSession(request);
  if (email) return context.next();

  const url = new URL(request.url);
  const wantsPage = (request.headers.get("accept") || "").includes("text/html");
  if (wantsPage) {
    const next = encodeURIComponent(url.pathname + url.search);
    return Response.redirect(new URL("/login.html?next=" + next, url), 302);
  }
  return new Response(JSON.stringify({ error: "Please sign in." }), {
    status: 401,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
};

export const config = {
  path: "/*",
  excludedPath: ["/login.html", "/js/login.js", "/favicon.svg", "/api/session"],
};
