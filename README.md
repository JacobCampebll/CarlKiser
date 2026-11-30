# Safety & Compliance Newsletter: The Allen Company, Inc.

Monthly newsletter website for Carl Kiser, Training & Safety Compliance Manager.

- **Website** (`index.html`): shows the latest edition, with a menu of past editions and a print button.
- **Editor** (`/admin`): form-based editor (Decap CMS) with a live preview. Carl's instructions are in [HOW-TO-UPDATE.md](HOW-TO-UPDATE.md).

## How it works

| Path | What it is |
|---|---|
| `content/editions/*.json` | One file per monthly edition (written by the editor) |
| `content/settings.json` | Header, footer, Carl's name, title and photo, company values |
| `content/editions-index.json` | Generated list of editions (`node scripts/build-index.js`; Netlify runs it on every deploy) |
| `images/uploads/` | Photos uploaded through the editor |
| `js/render.js` | Turns content into the newsletter layout (shared by the site and the editor preview) |
| `css/newsletter.css` | Styling, mobile layout and print layout |
| `admin/config.yml` | Editor form definitions |

No framework and no npm install are needed. It's a static site.

## One-time setup on Netlify (about 10 minutes)

1. **Deploy:** in Netlify, choose **Add new project**, then **Import from Git**, and pick this repo.
   Netlify reads the build settings from `netlify.toml`.
2. **Production branch:** the editor saves to `main` (see `backend.branch` in `admin/config.yml`).
   Merge this work into `main`, or change that value to match.
3. **Enable Identity:** go to **Project configuration**, then **Identity**, and click **Enable Identity**.
4. **Lock down sign-ups:** under **Identity**, then **Registration preferences**, choose **Invite only**.
5. **Enable Git Gateway:** under **Identity**, then **Services**, click **Git Gateway** and **Enable**.
6. **Invite Carl:** under **Identity**, then **Users**, click **Invite users** and enter Carl's email.
   He clicks the email link, sets a password, and lands in the editor.

## Local preview

```bash
python3 -m http.server 8080
```

Open http://localhost:8080. To try the editor locally, run `npx decap-server` in a second terminal and open http://localhost:8080/admin/.
