// Shared sign-in helpers (used by the edge gate and the API functions).
// Works in both Node (Functions) and Deno (Edge Functions) via Web Crypto.

export const SUPABASE_URL = "https://knaeexnlyfjgpowihcel.supabase.co";
export const SUPABASE_KEY = "sb_publishable_wN2_R7lOg96B0A20FTeUHw_H8zvLFi8"; // public key, safe to ship
export const COOKIE = "nl_session";
export const SESSION_HOURS = 12;

const enc = new TextEncoder();

function env(name) {
  if (typeof Netlify !== "undefined" && Netlify.env) return Netlify.env.get(name);
  return globalThis.process?.env?.[name];
}

/** Emails allowed in (ALLOWED_EMAILS env var, comma-separated). Empty list = nobody. */
export function allowedEmails() {
  return String(env("ALLOWED_EMAILS") || "")
    .split(/[,\s;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowed(email) {
  return !!email && allowedEmails().includes(String(email).toLowerCase());
}

function b64url(bytes) {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromB64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function hmacKey() {
  const secret = env("SESSION_SECRET");
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET is not set (needs 32+ characters)");
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

export async function createSessionToken(email) {
  const payload = b64url(enc.encode(JSON.stringify({ email: email.toLowerCase(), exp: Date.now() + SESSION_HOURS * 3600e3 })));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(payload));
  return payload + "." + b64url(sig);
}

/** Returns the signed-in email, or null. Re-checks the allow list every time. */
export async function readSession(request) {
  try {
    const cookie = request.headers.get("cookie") || "";
    const m = cookie.match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]+)"));
    if (!m) return null;
    const [payload, sig] = m[1].split(".");
    if (!payload || !sig) return null;
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(), fromB64url(sig), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    if (!data.exp || data.exp < Date.now()) return null;
    return isAllowed(data.email) ? data.email : null;
  } catch {
    return null;
  }
}

export function sessionCookie(token) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}`;
}
export function clearCookie() {
  return `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

/** Ask Supabase who owns this Microsoft sign-in token. */
export async function emailFromSupabaseToken(accessToken) {
  const r = await fetch(SUPABASE_URL + "/auth/v1/user", {
    headers: { apikey: SUPABASE_KEY, Authorization: "Bearer " + accessToken },
  });
  if (!r.ok) return null;
  const user = await r.json();
  return (user && user.email ? String(user.email).toLowerCase() : null);
}

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}
