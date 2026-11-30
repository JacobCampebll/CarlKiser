/* What the editor forms contain. Labels and hints are written for Carl. */
(function () {
  "use strict";

  var ICONS = [
    ["hard-hat", "Hard hat"], ["shield-check", "Shield"], ["users", "Group of people"], ["user-check", "Person with check"],
    ["handshake", "Handshake"], ["clipboard-check", "Clipboard (checked)"], ["clipboard-list", "Clipboard (list)"],
    ["traffic-cone", "Traffic cone"], ["construction", "Construction barrier"], ["triangle-alert", "Warning triangle"],
    ["octagon-alert", "Stop / alert"], ["ban", "Do-not sign"], ["eye", "Eye"], ["brush", "Broom / brush"],
    ["shirt", "Vest / clothing"], ["person-standing", "Person standing"], ["footprints", "Footprints"],
    ["sun", "Sun / heat"], ["thermometer", "Thermometer"], ["droplet", "Water drop"], ["glass-water", "Glass of water"],
    ["snowflake", "Snowflake / cold"], ["cloud-lightning", "Storm"], ["umbrella", "Umbrella / rain"], ["flame", "Fire"],
    ["zap", "Electrical"], ["siren", "Siren / emergency"], ["heart-pulse", "Health / first aid"], ["phone", "Phone"],
    ["megaphone", "Megaphone / speak up"], ["ear", "Hearing"], ["glasses", "Eye protection"],
    ["hand-helping", "Helping hand"], ["truck", "Truck"], ["wrench", "Wrench / equipment"], ["route", "Route"],
    ["signpost", "Signpost"], ["target", "Target"], ["circle-check", "Checkmark"], ["lightbulb", "Idea / tip"],
    ["graduation-cap", "Training"], ["book-open", "Book / policy"], ["calendar-check", "Calendar"],
    ["search", "Inspect / search"]
  ];

  var icon = { key: "icon", label: "Icon", type: "icon" };
  function iconField(key, label, def, allowNone) { return { key: key, label: label, type: "icon", default: def, allowNone: allowNone }; }

  var COLOR_OPTIONS = [["navy", "Navy blue"], ["orange", "Orange"], ["yellow", "Yellow"], ["red", "Red"], ["green", "Green"]];
  var COLUMN_OPTIONS = [["top", "Across the top"], ["left", "Left column (narrow)"], ["middle", "Middle column (wide)"], ["right", "Right column"], ["hidden", "Hidden"]];
  var COLUMN_NAMES = { top: "top", left: "left", middle: "middle", right: "right", hidden: "hidden" };

  function FONT_OPTS(kind) { return window.NL_LAYOUT.FONTS[kind].map(function (f) { return [f, f]; }); }
  function newId() { return Math.random().toString(36).slice(2, 10); }

  var edition = [
    { key: "edition_label", label: "Edition name", type: "string", hint: 'Shown at the top right, e.g. "September 2026 Edition".' },
    { key: "date", label: "First month of this edition", type: "month", hint: "Editions cover two months (e.g. July for July / August). The newest edition is shown first on the website." },
    { key: "published", label: "Show on website", type: "bool", hint: "Untick to keep this as a draft only you two can find in the editor." },

    { label: "Page layout: move sections around", type: "group", key: "_layout", fields: [
      { key: "layout", label: "Sections, in order", type: "list", itemName: "section to the layout", noAutoOpen: true,
        hint: "Use the ↑ ↓ arrows to change the order. Pick a column for each. Two sections in a row with “Side by side” ticked sit next to each other.",
        titleFn: function (item, data) {
          var name = window.NL_LAYOUT.NAMES[item.block];
          if (!name && item.block && item.block.indexOf("box:") === 0) {
            var b = (data.extra_boxes || []).filter(function (x) { return x.id === item.block.slice(4); })[0];
            name = b ? "Extra box: " + (b.title || "untitled") : "(deleted box)";
          }
          return (name || "Choose a section") + "  ·  " + (COLUMN_NAMES[item.column] || "middle") + (item.half ? " · side by side" : "");
        },
        fields: [
          { key: "block", label: "Section", type: "blockselect" },
          { key: "column", label: "Where", type: "select", options: COLUMN_OPTIONS, default: "middle" },
          { key: "half", label: "Side by side with the next section", type: "bool", default: false }
        ] }
    ] },

    { key: "hero", label: "① Top banner photo", type: "section", fields: [
      { key: "image", label: "Wide photo", type: "image", ratio: "18/5", hint: "Any photo works. It's cropped to fit the banner." },
      { key: "kicker", label: "Small line", type: "string" },
      { key: "headline", label: "Big yellow word", type: "string" },
      { key: "subhead", label: "Line under the big word", type: "string" },
      { key: "text", label: "Short message", type: "text" }
    ] },

    { key: "message", label: "② Message from Carl", type: "section", hint: "Carl's name, title and photo are in “Header, footer & Carl's photo” above.", fields: [
      { key: "body", label: "Your message", type: "text", rows: 8, hint: "Leave a blank line between paragraphs." },
      { key: "highlight", label: "Highlighted quote (orange)", type: "text", rows: 3 }
    ] },

    { key: "doing_well", label: "③ What we're doing well (green)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string" },
      iconField("icon", "Title bar icon", "circle-check", true),
      { key: "items", label: "Items", type: "list", itemName: "item", titleKey: "title", fields: [
        icon, { key: "title", label: "Title", type: "string" }, { key: "text", label: "Description", type: "text", rows: 2 }
      ] }
    ] },

    { key: "feature", label: "④ Main feature (blue, photo cards)", type: "section", fields: [
      icon,
      { key: "title", label: "Title", type: "string", hint: "e.g. Work Zone Awareness. Clear it to hide this section." },
      { key: "subtitle", label: "Subtitle (yellow)", type: "string" },
      { key: "cards", label: "Photo cards", type: "list", itemName: "card", titleKey: "title", hint: "4 or 5 cards look best.", fields: [
        { key: "image", label: "Photo", type: "image", ratio: "6/5" }, icon,
        { key: "title", label: "Title", type: "string" }, { key: "text", label: "Description", type: "text", rows: 3 }
      ] },
      { key: "banner", label: "Yellow banner message", type: "string" }
    ] },

    { key: "improve", label: "⑤ Areas we need to improve (orange)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string" },
      iconField("icon", "Title bar icon", "triangle-alert", true),
      { key: "items", label: "Items", type: "list", itemName: "item", titleKey: "title", fields: [
        icon, { key: "title", label: "Title", type: "string" },
        { key: "text", label: "Description", type: "text", rows: 2 },
        { key: "bullets", label: "Bullet points (optional)", type: "strings", itemName: "bullet" },
        { key: "emphasis", label: "Bold red callout (optional)", type: "string" }
      ] }
    ] },

    { key: "spotlight", label: "⑥ Seasonal topic (red), e.g. Heat, Cold Stress", type: "section", fields: [
      icon,
      { key: "title", label: "Title", type: "string", hint: "Clear it to hide this section." },
      { key: "image", label: "Photo (tall frame)", type: "image", ratio: "3/5" },
      { key: "list1_title", label: "First list heading", type: "string" },
      { key: "list1", label: "First list", type: "list", itemName: "line", titleKey: "text", fields: [
        icon, { key: "text", label: "Text", type: "string" }
      ] },
      { key: "list2_title", label: "Second list heading (red)", type: "string" },
      { key: "list2", label: "Second list (bullets)", type: "strings", itemName: "bullet" },
      { key: "alert", label: "Red alert box", type: "string" }
    ] },

    { key: "equipment", label: "⑦ Reminder section (blue), e.g. Equipment", type: "section", fields: [
      icon,
      { key: "title", label: "Title", type: "string", hint: "Clear it to hide this section." },
      { key: "images", label: "Photos (up to 4)", type: "images", ratio: "1/1" },
      { key: "checklist", label: "Checklist", type: "strings", itemName: "checklist item" },
      iconField("check_icon", "Checklist icon", "circle-check", true)
    ] },

    { key: "challenge", label: "⑧ Safety challenge (yellow)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string", hint: "Clear it to hide this section." },
      iconField("icon", "Title bar icon", "target", true),
      { key: "subtitle", label: "Challenge name", type: "string" },
      { key: "steps", label: "Numbered steps", type: "list", itemName: "step", titleKey: "title", fields: [
        { key: "title", label: "Step", type: "string" }, { key: "text", label: "Question / detail", type: "string" }
      ] },
      iconField("corner_icon", "Corner picture (bottom right)", "traffic-cone", true)
    ] },

    { label: "⑨ Extra boxes (make your own sections)", type: "group", key: "_boxes", fields: [
      { key: "extra_boxes", label: "Your boxes", type: "list", itemName: "box", titleKey: "title",
        hint: "e.g. Upcoming Training, Employee Recognition, Policy Update. New boxes are added to the Page layout at the bottom of the middle column. Move them there.",
        onAdd: function (item, data) {
          item.id = newId();
          if (!Array.isArray(data.layout)) data.layout = JSON.parse(JSON.stringify(window.NL_LAYOUT.DEFAULT));
          data.layout.push({ block: "box:" + item.id, column: "middle", half: false });
        },
        onRemove: function (item, data) {
          if (Array.isArray(data.layout)) data.layout = data.layout.filter(function (e) { return e.block !== "box:" + item.id; });
        },
        fields: [
          { key: "title", label: "Title", type: "string" },
          { key: "color", label: "Color", type: "select", options: COLOR_OPTIONS, default: "navy" },
          iconField("icon", "Title bar icon", "none", true),
          { key: "image", label: "Photo (optional)", type: "image", ratio: "4/3" },
          { key: "subtitle", label: "Heading inside the box (optional)", type: "string" },
          { key: "text", label: "Text", type: "text", rows: 4, hint: "Leave a blank line between paragraphs." },
          { key: "bullets", label: "List (optional)", type: "strings", itemName: "line" },
          iconField("bullet_icon", "List icon", "none", true),
          { key: "callout", label: "Colored banner at the bottom (optional)", type: "string" }
        ] }
    ] }
  ];

  // Shared by every issue. Grouped the way it appears on the page.
  var settings = [
    { key: "_header", label: "Header (top of the page)", type: "group", fields: [
      { key: "company_name", label: "Company name", type: "string" },
      { key: "logo", label: "Company logo picture (optional)", type: "image", hint: "Upload a logo picture, or leave empty to use the text logo below." },
      { key: "logo_text_left", label: "Text logo: small word, left", type: "string", default: "The" },
      { key: "logo_text_main", label: "Text logo: big word", type: "string", default: "Allen" },
      { key: "logo_text_right", label: "Text logo: small word, right", type: "string", default: "Co." },
      { key: "logo_text_under", label: "Text logo: word underneath", type: "string", default: "Inc" },
      { key: "newsletter_title", label: "Newsletter title (blue part)", type: "string" },
      { key: "newsletter_title_accent", label: "Newsletter title (orange part)", type: "string" },
      { key: "tagline", label: "Tagline", type: "string" },
      { key: "values", label: "Company values (top right)", type: "list", itemName: "value", titleKey: "title", fields: [
        icon, { key: "title", label: "Title", type: "string" }, { key: "text", label: "Text", type: "string" }
      ] }
    ] },
    { key: "_carl", label: "From the desk of: Carl's name, title & photo", type: "group", fields: [
      { key: "desk_label", label: "Label above the name", type: "string", default: "From the desk of" },
      { key: "manager_name", label: "Name", type: "string" },
      { key: "manager_title", label: "Job title", type: "string" },
      { key: "manager_photo", label: "Photo", type: "image", ratio: "1/1" }
    ] },
    { key: "_footer", label: "Footer (bottom of the page)", type: "group", fields: [
      iconField("footer_icon", "Icon next to the name", "shield-check", true),
      { key: "footer_image", label: "Footer photo", type: "image", ratio: "7/1" },
      { key: "footer_slogan_line1", label: "Slogan, line 1 (white)", type: "string" },
      { key: "footer_slogan_line2", label: "Slogan, line 2 (yellow)", type: "string" }
    ] },
    { key: "theme", label: "Colors", type: "section", fields: [
      { key: "navy", label: "Navy blue (headers, footer)", type: "color", default: "#13294b" },
      { key: "orange", label: "Orange", type: "color", default: "#e25b10" },
      { key: "yellow", label: "Yellow", type: "color", default: "#f2b705" },
      { key: "red", label: "Red", type: "color", default: "#c8102e" },
      { key: "green", label: "Green", type: "color", default: "#1f7a34" }
    ] },
    { key: "fonts", label: "Fonts", type: "section", fields: [
      { key: "head", label: "Headings", type: "select", options: FONT_OPTS("head"), default: "Oswald" },
      { key: "body", label: "Body text", type: "select", options: FONT_OPTS("body"), default: "Source Sans 3" },
      { key: "script", label: "Signature (Carl's name)", type: "select", options: FONT_OPTS("script"), default: "Kaushan Script" }
    ] }
  ];

  // Show the shared parts inside every newsletter too, right after "Show on website".
  edition.splice(3, 0, {
    key: "_shared", type: "shared",
    label: "Header, footer & Carl's photo (same on every issue)"
  });

  // Character limits: roughly the size of the original newsletter's text, with room to spare,
  // so text always fits its box. Keyed by where the field sits in the form.
  var LIMITS = {
    "edition_label": 32,
    "hero.kicker": 30, "hero.headline": 8, "hero.subhead": 32, "hero.text": 120,
    "message.body": 450, "message.highlight": 140,
    "doing_well.title": 28, "doing_well.items.title": 34, "doing_well.items.text": 100,
    "feature.title": 26, "feature.subtitle": 55, "feature.cards.title": 32, "feature.cards.text": 92, "feature.banner": 70,
    "improve.title": 30, "improve.items.title": 32, "improve.items.text": 100, "improve.items.bullets": 40, "improve.items.emphasis": 60,
    "spotlight.title": 28, "spotlight.list1_title": 24, "spotlight.list1.text": 32, "spotlight.list2_title": 40,
    "spotlight.list2": 26, "spotlight.alert": 70,
    "equipment.title": 36, "equipment.checklist": 36,
    "challenge.title": 28, "challenge.subtitle": 32, "challenge.steps.title": 26, "challenge.steps.text": 40,
    "extra_boxes.title": 30, "extra_boxes.subtitle": 50, "extra_boxes.text": 450, "extra_boxes.bullets": 60, "extra_boxes.callout": 60,
    "company_name": 40, "logo_text_left": 5, "logo_text_main": 8, "logo_text_right": 5, "logo_text_under": 5,
    "newsletter_title": 22, "newsletter_title_accent": 12, "tagline": 65,
    "values.title": 15, "values.text": 28,
    "desk_label": 20, "manager_name": 20, "manager_title": 45,
    "footer_slogan_line1": 26, "footer_slogan_line2": 26
  };
  function applyLimits(defs, prefix) {
    defs.forEach(function (d) {
      if (d.type === "group") return applyLimits(d.fields, prefix);
      var path = prefix + d.key;
      if (LIMITS[path]) d.max = LIMITS[path];
      if (d.fields && (d.type === "section" || d.type === "list")) applyLimits(d.fields, path + ".");
    });
  }
  applyLimits(edition, "");
  applyLimits(settings, "");

  window.NL_SCHEMA = { ICONS: ICONS, edition: edition, settings: settings };
})();
