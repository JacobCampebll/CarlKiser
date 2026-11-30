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

  var edition = [
    { key: "edition_label", label: "Edition name", type: "string", hint: 'Shown at the top right, e.g. "September 2026 Edition".' },
    { key: "date", label: "Month", type: "month", hint: "The newest month is shown first on the website." },
    { key: "published", label: "Show on website", type: "bool", hint: "Untick to keep this as a draft only you two can find in the editor." },

    { key: "hero", label: "① Top banner photo", type: "section", fields: [
      { key: "image", label: "Wide photo", type: "image", hint: "A wide, landscape photo works best." },
      { key: "kicker", label: "Small line", type: "string" },
      { key: "headline", label: "Big yellow word", type: "string" },
      { key: "subhead", label: "Line under the big word", type: "string" },
      { key: "text", label: "Short message", type: "text" }
    ] },

    { key: "message", label: "② Message from Carl", type: "section", fields: [
      { key: "body", label: "Your message", type: "text", rows: 8, hint: "Leave a blank line between paragraphs." },
      { key: "highlight", label: "Highlighted quote (orange)", type: "text", rows: 3 }
    ] },

    { key: "doing_well", label: "③ What we're doing well (green)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string" },
      { key: "items", label: "Items", type: "list", itemName: "item", titleKey: "title", fields: [
        icon, { key: "title", label: "Title", type: "string" }, { key: "text", label: "Description", type: "text", rows: 2 }
      ] }
    ] },

    { key: "feature", label: "④ Main feature (blue, photo cards)", type: "section", fields: [
      icon,
      { key: "title", label: "Title", type: "string", hint: "e.g. Work Zone Awareness. Clear it to hide this section." },
      { key: "subtitle", label: "Subtitle (yellow)", type: "string" },
      { key: "cards", label: "Photo cards", type: "list", itemName: "card", titleKey: "title", hint: "4 or 5 cards look best.", fields: [
        { key: "image", label: "Photo", type: "image" }, icon,
        { key: "title", label: "Title", type: "string" }, { key: "text", label: "Description", type: "text", rows: 3 }
      ] },
      { key: "banner", label: "Yellow banner message", type: "string" }
    ] },

    { key: "improve", label: "⑤ Areas we need to improve (orange)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string" },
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
      { key: "image", label: "Tall photo", type: "image" },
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
      { key: "images", label: "Photos (up to 4)", type: "images" },
      { key: "checklist", label: "Checklist", type: "strings", itemName: "checklist item" }
    ] },

    { key: "challenge", label: "⑧ Monthly safety challenge (yellow)", type: "section", fields: [
      { key: "title", label: "Box title", type: "string" },
      { key: "subtitle", label: "Challenge name", type: "string" },
      { key: "steps", label: "Numbered steps", type: "list", itemName: "step", titleKey: "title", fields: [
        { key: "title", label: "Step", type: "string" }, { key: "text", label: "Question / detail", type: "string" }
      ] }
    ] }
  ];

  var settings = [
    { key: "company_name", label: "Company name", type: "string" },
    { key: "logo", label: "Company logo (optional)", type: "image", hint: "Leave empty to use the text logo." },
    { key: "newsletter_title", label: "Newsletter title (blue part)", type: "string" },
    { key: "newsletter_title_accent", label: "Newsletter title (orange part)", type: "string" },
    { key: "tagline", label: "Tagline", type: "string" },
    { key: "manager_name", label: "Your name", type: "string" },
    { key: "manager_title", label: "Your job title", type: "string" },
    { key: "manager_photo", label: "Your photo", type: "image" },
    { key: "values", label: "Company values (top right)", type: "list", itemName: "value", titleKey: "title", fields: [
      icon, { key: "title", label: "Title", type: "string" }, { key: "text", label: "Text", type: "string" }
    ] },
    { key: "footer_image", label: "Footer photo", type: "image" },
    { key: "footer_slogan_line1", label: "Footer slogan, line 1", type: "string" },
    { key: "footer_slogan_line2", label: "Footer slogan, line 2 (yellow)", type: "string" }
  ];

  window.NL_SCHEMA = { ICONS: ICONS, edition: edition, settings: settings };
})();
