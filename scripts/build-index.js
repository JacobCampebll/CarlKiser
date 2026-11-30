// Builds content/editions-index.json (the list of editions, newest first).
// Netlify runs this automatically on every publish; see netlify.toml.
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "content", "editions");
const list = fs.readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (data.published === false) return null;
    return { slug: f.replace(/\.json$/, ""), label: data.edition_label || f, date: data.date || "" };
  })
  .filter(Boolean)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

fs.writeFileSync(path.join(__dirname, "..", "content", "editions-index.json"), JSON.stringify(list, null, 2) + "\n");
console.log(`Wrote ${list.length} edition(s) to content/editions-index.json`);
