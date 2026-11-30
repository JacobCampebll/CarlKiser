// Newsletter content API (sign-in required).
//   GET    /api/content?settings           site settings
//   GET    /api/content?index              list of editions (newest first)
//   GET    /api/content?edition=<slug>     one edition
//   PUT    /api/content  {settings:{...}}  or  {slug, edition:{...}}
//   DELETE /api/content?edition=<slug>          moves it to Recently deleted
//   GET    /api/content?trash                   Recently deleted list
//   GET    /api/content?versions=<slug>         version history (v1 = original)
//   GET    /api/content?version=<slug>&n=<n>    one version
//   PUT    /api/content  {slug, restoreVersion: n, session}  copy an old version into a new version
//
// Versions: v1 is the original and is never overwritten. Each editing session
// (identified by the editor's "session" id) makes one new version; auto-saves in the
// same session update that version.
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

const vKey = (slug, n) => "versions/" + slug + "/" + n;
const metaKey = (slug) => "versions/" + slug + "/meta";

async function listVersions(s, slug) {
  const meta = await s.get(metaKey(slug), { type: "json" });
  if (meta && meta.list && meta.list.length) return meta.list.map(({ session, ...v }) => v);
  const ed = await getEdition(s, slug);
  return ed ? [{ n: 1, at: ed.updated_at || null, by: ed.updated_by || null, note: "Original" }] : [];
}

async function getVersion(s, slug, n) {
  const v = await s.get(vKey(slug, n), { type: "json" });
  if (v) return v;
  if (n === 1) {
    const meta = await s.get(metaKey(slug), { type: "json" });
    if (!meta || !meta.list || !meta.list.length) return getEdition(s, slug);
  }
  return null;
}

// Save an edition as a version. Same session = update that version; new session = next version.
async function saveVersioned(s, slug, edition, session, email, note) {
  const now = new Date().toISOString();
  const meta = (await s.get(metaKey(slug), { type: "json" })) || { list: [] };
  if (!meta.list.length) {
    const prev = await getEdition(s, slug);
    if (prev) {
      // Lock in what was there before the first change as the original (v1).
      await s.setJSON(vKey(slug, 1), { ...prev, version: 1 });
      meta.list.push({ n: 1, at: prev.updated_at || null, updated: prev.updated_at || null, by: prev.updated_by || null, note: "Original", session: "original" });
    }
  }
  const last = meta.list[meta.list.length - 1];
  let n;
  if (last && session && last.session === session && !note) {
    n = last.n; last.updated = now; last.by = email;
  } else {
    n = (last ? last.n : 0) + 1;
    meta.list.push({ n, at: now, updated: now, by: email, session: session || "s" + now, note: note || (meta.list.length ? "" : "Original") });
  }
  const data = { ...edition, updated_by: email, updated_at: now, version: n };
  await s.setJSON(vKey(slug, n), data);
  await s.setJSON("editions/" + slug, data);
  await s.setJSON(metaKey(slug), meta);
  return n;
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
    if (url.searchParams.has("versions")) {
      const slug = url.searchParams.get("versions");
      if (!SLUG.test(slug || "")) return json({ error: "Bad request" }, 400);
      return json(await listVersions(s, slug));
    }
    if (url.searchParams.has("version")) {
      const slug = url.searchParams.get("version"), n = parseInt(url.searchParams.get("n"), 10);
      if (!SLUG.test(slug || "") || !(n > 0)) return json({ error: "Bad request" }, 400);
      const v = await getVersion(s, slug, n);
      return v ? json(v) : json({ error: "Version not found" }, 404);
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
      const n = await saveVersioned(s, body.slug, body.edition, String(body.session || ""), email);
      return json({ ok: true, slug: body.slug, version: n });
    }
    if (SLUG.test(body.slug || "") && Number.isInteger(body.restoreVersion) && body.restoreVersion > 0) {
      const old = await getVersion(s, body.slug, body.restoreVersion);
      if (!old) return json({ error: "Version not found" }, 404);
      const n = await saveVersioned(s, body.slug, old, String(body.session || ""), email, "Restored from v" + body.restoreVersion);
      return json({ ok: true, slug: body.slug, version: n });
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
