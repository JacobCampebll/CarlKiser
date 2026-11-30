// Newsletter content API (sign-in required).
//   GET    /api/content?settings           site settings
//   GET    /api/content?index              list of editions (newest first)
//   GET    /api/content?edition=<slug>     one edition
//   PUT    /api/content  {settings:{...}}  or  {slug, edition:{...}}
//   DELETE /api/content?edition=<slug>          moves it to Recently deleted
//   GET    /api/content?trash                   Recently deleted list
//   PUT    /api/content  {restore: <slug>}      bring a deleted edition back
import { getStore } from "@netlify/blobs";
import { readSession, json } from "../lib/auth.mjs";
import { seedSettings, seedEditions } from "../lib/seed.mjs";

const store = () => getStore({ name: "newsletter", consistency: "strong" });
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

async function getEdition(s, slug) {
  const saved = await s.get("editions/" + slug, { type: "json" });
  if (saved) return saved.deleted ? null : saved;
  return seedEditions[slug] || null;
}

async function listEditions(s, includeHidden) {
  const slugs = new Set(Object.keys(seedEditions));
  const { blobs } = await s.list({ prefix: "editions/" });
  blobs.forEach((b) => slugs.add(b.key.slice("editions/".length)));
  const out = [];
  for (const slug of slugs) {
    const ed = await getEdition(s, slug);
    if (!ed) continue;
    if (ed.published === false && !includeHidden) continue;
    out.push({ slug, label: ed.edition_label || slug, date: ed.date || "", published: ed.published !== false });
  }
  return out.sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

// Deleted editions that can be brought back: copies kept in trash/, plus
// built-in starter editions that were deleted before the trash existed.
async function listTrash(s) {
  const out = new Map();
  const { blobs } = await s.list({ prefix: "trash/" });
  for (const b of blobs) {
    const t = await s.get(b.key, { type: "json" });
    if (!t || !t.edition) continue;
    const slug = b.key.slice("trash/".length);
    out.set(slug, { slug, label: t.edition.edition_label || slug, deleted_at: t.deleted_at, deleted_by: t.deleted_by });
  }
  for (const slug of Object.keys(seedEditions)) {
    if (out.has(slug)) continue;
    const saved = await s.get("editions/" + slug, { type: "json" });
    if (saved && saved.deleted) {
      out.set(slug, { slug, label: seedEditions[slug].edition_label || slug, deleted_at: saved.deleted_at,
        deleted_by: saved.deleted_by, original: true });
    }
  }
  return [...out.values()].sort((a, b) => String(b.deleted_at).localeCompare(String(a.deleted_at)));
}

export default async (req) => {
  const email = await readSession(req);
  if (!email) return json({ error: "Please sign in." }, 401);
  const s = store();
  const url = new URL(req.url);

  if (req.method === "GET") {
    if (url.searchParams.has("settings")) {
      return json((await s.get("settings", { type: "json" })) || seedSettings);
    }
    if (url.searchParams.has("trash")) {
      return json(await listTrash(s));
    }
    if (url.searchParams.has("index")) {
      return json(await listEditions(s, url.searchParams.get("all") === "1"));
    }
    const slug = url.searchParams.get("edition");
    if (slug && SLUG.test(slug)) {
      const ed = await getEdition(s, slug);
      return ed ? json(ed) : json({ error: "Edition not found" }, 404);
    }
    return json({ error: "Bad request" }, 400);
  }

  if (req.method === "PUT") {
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json({ error: "Bad origin" }, 403);
    let body;
    try { body = await req.json(); } catch { return json({ error: "Invalid data" }, 400); }
    const stamp = { updated_by: email, updated_at: new Date().toISOString() };
    if (typeof body.restore === "string" && SLUG.test(body.restore)) {
      const slug = body.restore;
      const t = await s.get("trash/" + slug, { type: "json" });
      if (t && t.edition) {
        await s.setJSON("editions/" + slug, { ...t.edition, ...stamp });
        await s.delete("trash/" + slug);
      } else if (seedEditions[slug]) {
        await s.delete("editions/" + slug); // starter edition comes back as it was originally
      } else {
        return json({ error: "Nothing to restore" }, 404);
      }
      return json({ ok: true, slug });
    }
    if (body.settings && typeof body.settings === "object") {
      await s.setJSON("settings", { ...body.settings, ...stamp });
      return json({ ok: true });
    }
    if (body.edition && typeof body.edition === "object" && SLUG.test(body.slug || "")) {
      await s.setJSON("editions/" + body.slug, { ...body.edition, ...stamp });
      return json({ ok: true, slug: body.slug });
    }
    return json({ error: "Nothing to save" }, 400);
  }

  if (req.method === "DELETE") {
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json({ error: "Bad origin" }, 403);
    const slug = url.searchParams.get("edition");
    if (!slug || !SLUG.test(slug)) return json({ error: "Bad request" }, 400);
    const deleted_at = new Date().toISOString();
    // Keep a copy so it can be restored from "Recently deleted".
    const current = await getEdition(s, slug);
    if (current) await s.setJSON("trash/" + slug, { edition: current, deleted_by: email, deleted_at });
    // Tombstone so built-in starter editions stay deleted too.
    await s.setJSON("editions/" + slug, { deleted: true, deleted_by: email, deleted_at });
    return json({ ok: true });
  }

  return json({ error: "Method not allowed" }, 405);
};

export const config = { path: "/api/content" };
