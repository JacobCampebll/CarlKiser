// Photos uploaded in the editor (sign-in required).
//   POST /api/media            body = image bytes  ->  { url: "/api/media/<key>" }
//   GET  /api/media/<key>      the image
import { getStore } from "@netlify/blobs";
import { readSession, json } from "../lib/auth.mjs";

const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MAX = 5 * 1024 * 1024;

export default async (req, context) => {
  const email = await readSession(req);
  if (!email) return json({ error: "Please sign in." }, 401);
  const store = getStore({ name: "newsletter-media", consistency: "strong" });

  if (req.method === "GET") {
    const key = context.params.key;
    if (!key || !/^[a-z0-9-]+\.(jpg|png|webp|gif)$/.test(key)) return json({ error: "Not found" }, 404);
    const res = await store.getWithMetadata(key, { type: "arrayBuffer" });
    if (!res) return json({ error: "Not found" }, 404);
    return new Response(res.data, {
      headers: { "content-type": res.metadata.contentType || "image/jpeg", "cache-control": "private, max-age=31536000, immutable" },
    });
  }

  if (req.method === "POST") {
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(req.url).origin) return json({ error: "Bad origin" }, 403);
    const type = (req.headers.get("content-type") || "").split(";")[0].trim();
    if (!TYPES[type]) return json({ error: "Please upload a JPG, PNG, WEBP or GIF photo." }, 400);
    const buf = await req.arrayBuffer();
    if (!buf.byteLength) return json({ error: "Empty file" }, 400);
    if (buf.byteLength > MAX) return json({ error: "That photo is too large (5 MB max)." }, 413);
    const key = Date.now().toString(36) + "-" + crypto.randomUUID().slice(0, 8) + "." + TYPES[type];
    await store.set(key, buf, { metadata: { contentType: type, uploaded_by: email } });
    return json({ url: "/api/media/" + key });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: ["/api/media", "/api/media/:key"] };
