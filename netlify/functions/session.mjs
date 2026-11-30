// POST: exchange a Microsoft (Supabase) sign-in for a site session.
// GET: who am I?   DELETE: sign out.
import { readSession, createSessionToken, sessionCookie, clearCookie, emailFromSupabaseToken, isAllowed, json } from "../lib/auth.mjs";

export default async (req) => {
  if (req.method === "GET") {
    const email = await readSession(req);
    return email ? json({ email }) : json({ error: "Not signed in" }, 401);
  }
  if (req.method === "DELETE") {
    return json({ ok: true }, 200, { "set-cookie": clearCookie() });
  }
  if (req.method === "POST") {
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin) return json({ error: "Bad origin" }, 403);
    let body = {};
    try { body = await req.json(); } catch {}
    if (!body.access_token) return json({ error: "Missing sign-in token" }, 400);
    const email = await emailFromSupabaseToken(body.access_token);
    if (!email) return json({ error: "Microsoft sign-in could not be verified. Please try again." }, 401);
    if (!isAllowed(email)) return json({ error: `${email} does not have access to this site.`, email }, 403);
    return json({ ok: true, email }, 200, { "set-cookie": sessionCookie(await createSessionToken(email)) });
  }
  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/session" };
