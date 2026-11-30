# Safety & Compliance Newsletter: The Allen Company, Inc.

Bi-monthly newsletter website for Carl Kiser, Training & Safety Compliance Manager.

- **Website** (`/`): shows the latest edition, with a menu of past editions and a print button.
- **Editor** (`/admin/`): forms with a live preview. Carl's instructions are in [HOW-TO-UPDATE.md](HOW-TO-UPDATE.md).
- **Sign-in:** the whole site needs a Microsoft (Azure / Entra ID) login. It goes through the `allen-qc` Supabase project's Azure provider, the same as the other Allen sites. Only the emails listed in `ALLOWED_EMAILS` get in, and every one of them can edit.

## How it works

| Path | What it is |
|---|---|
| `netlify/edge-functions/gate.js` | Runs on **every** request. No valid session cookie: pages redirect to `/login.html`, and everything else gets 401. |
| `public/login.html`, `public/js/login.js` | "Sign in with Microsoft" (Supabase `signInWithOAuth({provider: "azure"})`), then POSTs the token to `/api/session`. |
| `netlify/functions/session.mjs` | Verifies the Microsoft sign-in with Supabase, checks `ALLOWED_EMAILS`, and sets a signed, HttpOnly 12-hour cookie. |
| `netlify/functions/content.mjs` | Reads and saves editions and settings in Netlify Blobs (store `newsletter`). |
| `netlify/functions/media.mjs` | Photo uploads and downloads (store `newsletter-media`). |
| `content/` | Starter content (the July/August 2026 edition). Anything saved in the editor overrides it. |
| `public/js/render.js` | Turns content into the newsletter layout (shared by the site and the editor preview). |
| `public/js/editor*.js` | The editor. `editor-schema.js` defines the form fields and labels. |

Saved content lives in Netlify Blobs, not in git, so changes go live instantly with no rebuild.

## Setup on Netlify

Environment variables (**Project configuration**, then **Environment variables**):

| Variable | Value |
|---|---|
| `ALLOWED_EMAILS` | Comma-separated Microsoft emails allowed to sign in (and edit) |
| `SESSION_SECRET` | A long random string (32+ characters). Changing it signs everyone out. |

Supabase (`allen-qc` project, **Authentication**, then **URL Configuration**, then **Redirect URLs**): add
`https://<site>.netlify.app/login.html`, or `https://<site>.netlify.app/**`.

To add or remove a person, edit `ALLOWED_EMAILS` and redeploy. Removing someone locks them out on their next request.
