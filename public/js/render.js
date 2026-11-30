/*
 * Newsletter renderer.
 * Turns the site settings and one edition into the newsletter HTML.
 * Used by both the website (js/app.js) and the editor's live preview (js/editor.js).
 */
(function () {
  "use strict";

  // Where each section goes when an edition has no layout of its own.
  var DEFAULT_LAYOUT = [
    { block: "desk", column: "left" },
    { block: "doing_well", column: "left" },
    { block: "hero", column: "top" },
    { block: "feature", column: "middle" },
    { block: "spotlight", column: "middle", half: true },
    { block: "equipment", column: "middle", half: true },
    { block: "improve", column: "right" },
    { block: "challenge", column: "right" }
  ];

  var BLOCK_NAMES = {
    hero: "Top banner photo",
    desk: "Message from Carl",
    doing_well: "What we're doing well",
    feature: "Main feature (photo cards)",
    improve: "Areas we need to improve",
    spotlight: "Seasonal topic",
    equipment: "Reminder section",
    challenge: "Safety challenge"
  };

  var COLORS = ["navy", "orange", "yellow", "red", "green"];
  var DEFAULT_THEME = { navy: "#13294b", orange: "#e25b10", yellow: "#f2b705", red: "#c8102e", green: "#1f7a34" };

  var FONTS = {
    head: ["Oswald", "Bebas Neue", "Anton", "Barlow Condensed", "Roboto Condensed"],
    body: ["Source Sans 3", "Roboto", "Open Sans", "Inter"],
    script: ["Kaushan Script", "Dancing Script", "Caveat", "Pacifico"]
  };

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function icon(name, cls) {
    if (name === "none") return "";
    var set = window.NL_ICONS || {};
    var inner = set[name] || set["shield-check"] || "";
    return (
      '<svg class="nl-icon ' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + "</svg>"
    );
  }

  // Blank lines start new paragraphs; single line breaks are kept.
  function paras(text) {
    return String(text || "")
      .split(/\n\s*\n/)
      .filter(function (p) { return p.trim(); })
      .map(function (p) { return "<p>" + esc(p.trim()).replace(/\n/g, "<br>") + "</p>"; })
      .join("");
  }

  function list(arr) { return Array.isArray(arr) ? arr.filter(function (x) { return x != null && x !== ""; }) : []; }
  function pick(v, fallback) { return v == null || v === "" ? fallback : v; }
  function color(c) { return COLORS.indexOf(c) >= 0 ? c : "navy"; }

  function themeStyle(settings) {
    var t = settings.theme || {};
    var css = [];
    COLORS.forEach(function (c) {
      var v = /^#[0-9a-f]{6}$/i.test(t[c] || "") ? t[c] : DEFAULT_THEME[c];
      css.push("--" + c + ":" + v);
    });
    var f = settings.fonts || {};
    if (FONTS.head.indexOf(f.head) >= 0) css.push("--head:'" + f.head + "', 'Arial Narrow', Arial, sans-serif");
    if (FONTS.body.indexOf(f.body) >= 0) css.push("--body:'" + f.body + "', 'Segoe UI', Arial, sans-serif");
    if (FONTS.script.indexOf(f.script) >= 0) css.push("--script:'" + f.script + "', 'Brush Script MT', cursive");
    return css.join(";");
  }

  function parseImage(src) {
    var parts = String(src || "").split("#");
    var o = { url: parts[0], x: 50, y: 50, contain: false };
    (parts[1] || "").split("&").forEach(function (kv) {
      var p = kv.split("=");
      if (p[0] === "fp") {
        var xy = (p[1] || "").split(",").map(Number);
        if (xy.length === 2 && xy.every(function (n) { return isFinite(n) && n >= 0 && n <= 100; })) { o.x = xy[0]; o.y = xy[1]; }
      }
      if (p[0] === "fit" && p[1] === "contain") o.contain = true;
    });
    return o;
  }
  function buildImage(o) {
    var frag = [];
    if (o.x !== 50 || o.y !== 50) frag.push("fp=" + Math.round(o.x) + "," + Math.round(o.y));
    if (o.contain) frag.push("fit=contain");
    return o.url + (frag.length ? "#" + frag.join("&") : "");
  }

  // An edition can change header/footer/Carl's info just for itself ("overrides").
  // Anything it doesn't change comes from Site settings.
  function effectiveSettings(settings, ed) {
    var o = ed && ed.overrides;
    if (!o || typeof o !== "object") return settings;
    var r = {};
    Object.keys(settings).forEach(function (k) { r[k] = settings[k]; });
    Object.keys(o).forEach(function (k) {
      if ((k === "theme" || k === "fonts") && o[k] && typeof o[k] === "object") {
        var m = {};
        Object.keys(settings[k] || {}).forEach(function (x) { m[x] = settings[k][x]; });
        Object.keys(o[k]).forEach(function (x) { m[x] = o[k][x]; });
        r[k] = m;
      } else {
        r[k] = o[k];
      }
    });
    return r;
  }

  function render(settings, ed, opts) {
    ed = ed || {};
    settings = effectiveSettings(settings || {}, ed);
    opts = opts || {};
    var asset = opts.asset || function (p) { return p; };
    // Photos always fill a fixed frame. "#fp=x,y" picks what stays in view; "&fit=contain" shows the whole photo.
    function img(src, alt, cls) {
      if (!src) return '<div class="nl-img-empty ' + (cls || "") + '">Add a photo</div>';
      var o = parseImage(src);
      var style = "object-position:" + o.x + "% " + o.y + "%" + (o.contain ? ";object-fit:contain" : "");
      return '<img class="' + (cls || "") + (o.contain ? " nl-contain" : "") + '" src="' + esc(asset(o.url)) +
        '" alt="' + esc(alt || "") + '" style="' + style + '">';
    }

    // ---------- Section builders (return "" when a section is empty/hidden) ----------
    var blocks = {
      hero: function () {
        var hero = ed.hero || {};
        if (!hero.image && !hero.headline && !hero.text) return "";
        return '<section class="nl-hero" data-edit="hero"><div class="nl-hero-in"><div class="nl-hero-media">' + img(hero.image, hero.headline, "nl-hero-img") + "</div>" +
          '<div class="nl-hero-panel"><div class="nl-hero-kicker">' + esc(hero.kicker) + "</div>" +
          '<div class="nl-hero-headline' + (String(hero.headline || "").length > 6 ? " is-long" : "") + '">' + esc(hero.headline) + "</div>" +
          '<div class="nl-hero-sub">' + esc(hero.subhead) + "</div>" +
          '<p class="nl-hero-text">' + esc(hero.text) + "</p></div></div></section>";
      },

      desk: function () {
        var msg = ed.message || {};
        var h = '<section class="nl-desk" data-edit="message"><div data-edit="_shared._carl"><div class="nl-desk-tab">' + esc(pick(settings.desk_label, "From the desk of")) + "</div>";
        h += '<div class="nl-desk-name">' + esc(settings.manager_name) + "</div>";
        h += '<div class="nl-desk-role">' + esc(settings.manager_title) + "</div>";
        h += '<div class="nl-desk-photo">' + img(settings.manager_photo, settings.manager_name) + "</div></div>";
        h += '<div class="nl-desk-body">' + paras(msg.body) + "</div>";
        if (msg.highlight) h += '<p class="nl-desk-highlight">' + esc(msg.highlight) + "</p>";
        return h + "</section>";
      },

      doing_well: function () {
        var well = ed.doing_well || {};
        if (!list(well.items).length) return "";
        var h = '<section class="nl-well" data-edit="doing_well"><h2 class="nl-bar nl-bar-green">' + icon(pick(well.icon, "circle-check")) + esc(well.title) + "</h2><ul>";
        list(well.items).forEach(function (it) {
          h += "<li>" + icon(it.icon) + "<div><strong>" + esc(it.title) + "</strong><span>" + esc(it.text) + "</span></div></li>";
        });
        return h + "</ul></section>";
      },

      feature: function () {
        var feat = ed.feature || {};
        if (!feat.title) return "";
        var h = '<section class="nl-feature" data-edit="feature"><div class="nl-feature-head"><div class="nl-diamond">' + icon(feat.icon) + "</div>" +
          "<div><h2>" + esc(feat.title) + "</h2><p>" + esc(feat.subtitle) + "</p></div></div>";
        h += '<div class="nl-cards">';
        list(feat.cards).forEach(function (c) {
          h += '<div class="nl-card">' + img(c.image, c.title) +
            '<div class="nl-card-body">' + icon(c.icon, "nl-card-icon") +
            "<div><h3>" + esc(c.title) + "</h3><p>" + esc(c.text) + "</p></div></div></div>";
        });
        h += "</div>";
        if (feat.banner) h += '<div class="nl-banner">' + esc(feat.banner) + "</div>";
        return h + "</section>";
      },

      improve: function () {
        var imp = ed.improve || {};
        if (!list(imp.items).length) return "";
        var h = '<section class="nl-improve" data-edit="improve"><h2 class="nl-bar nl-bar-orange">' + icon(pick(imp.icon, "triangle-alert")) + esc(imp.title) + "</h2><ul>";
        list(imp.items).forEach(function (it) {
          h += "<li>" + icon(it.icon, "nl-improve-icon") + "<div><h3>" + esc(it.title) + "</h3>";
          if (it.text) h += "<p>" + esc(it.text) + "</p>";
          var b = list(it.bullets);
          if (b.length) h += '<ul class="nl-bullets">' + b.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>";
          if (it.emphasis) h += '<p class="nl-emph">' + esc(it.emphasis) + "</p>";
          h += "</div></li>";
        });
        return h + "</ul></section>";
      },

      spotlight: function () {
        var spot = ed.spotlight || {};
        if (!spot.title) return "";
        var h = '<section class="nl-spot" data-edit="spotlight"><h2 class="nl-bar nl-bar-red">' + icon(spot.icon) + esc(spot.title) + "</h2>";
        h += '<div class="nl-spot-grid">' + img(spot.image, spot.title, "nl-spot-img");
        h += '<div class="nl-spot-list"><h3>' + esc(spot.list1_title) + "</h3><ul>";
        list(spot.list1).forEach(function (it) { h += "<li>" + icon(it.icon) + esc(it.text) + "</li>"; });
        h += "</ul></div>";
        h += '<div class="nl-spot-list nl-spot-list2"><h3>' + esc(spot.list2_title) + "</h3><ul>";
        list(spot.list2).forEach(function (t) { h += "<li>" + esc(t) + "</li>"; });
        h += "</ul>";
        if (spot.alert) h += '<div class="nl-alert">' + esc(spot.alert) + "</div>";
        return h + "</div></div></section>";
      },

      equipment: function () {
        var eq = ed.equipment || {};
        if (!eq.title) return "";
        var check = pick(eq.check_icon, "circle-check");
        var h = '<section class="nl-equip" data-edit="equipment"><h2 class="nl-bar nl-bar-navy">' + icon(eq.icon) + esc(eq.title) + "</h2>";
        var pics = list(eq.images);
        if (pics.length) {
          h += '<div class="nl-equip-imgs" style="grid-template-columns:repeat(' + Math.min(pics.length, 4) + ',1fr)">';
          pics.forEach(function (src) { h += img(src, ""); });
          h += "</div>";
        }
        h += '<ul class="nl-checks">';
        list(eq.checklist).forEach(function (t) { h += "<li>" + icon(check, check === "circle-check" ? "nl-check-solid" : "") + esc(t) + "</li>"; });
        return h + "</ul></section>";
      },

      challenge: function () {
        var ch = ed.challenge || {};
        if (!ch.title) return "";
        var h = '<section class="nl-challenge" data-edit="challenge"><h2 class="nl-bar nl-bar-yellow">' + icon(pick(ch.icon, "target")) + esc(ch.title) + "</h2>";
        h += '<div class="nl-challenge-body"><h3>' + esc(ch.subtitle) + "</h3><ol>";
        list(ch.steps).forEach(function (s) {
          h += "<li><strong>" + esc(s.title) + "</strong><span>" + esc(s.text) + "</span></li>";
        });
        return h + "</ol>" + icon(pick(ch.corner_icon, "traffic-cone"), "nl-challenge-cone") + "</div></section>";
      }
    };

    // Extra boxes Carl creates himself.
    function box(b) {
      if (!b || (!b.title && !b.text && !b.image && !list(b.bullets).length)) return "";
      var c = color(b.color);
      var h = '<section class="nl-box nl-box-' + c + '" data-edit="_boxes">';
      if (b.title) h += '<h2 class="nl-bar nl-bar-' + c + '">' + icon(pick(b.icon, "none")) + esc(b.title) + "</h2>";
      h += '<div class="nl-box-body">';
      if (b.image) h += '<div class="nl-box-img">' + img(b.image, b.title) + "</div>";
      if (b.subtitle) h += "<h3>" + esc(b.subtitle) + "</h3>";
      h += paras(b.text);
      var bl = list(b.bullets);
      if (bl.length) {
        var bi = pick(b.bullet_icon, "none");
        h += '<ul class="nl-box-list' + (bi === "none" ? "" : " has-icons") + '">' +
          bl.map(function (x) { return "<li>" + icon(bi) + "<span>" + esc(x) + "</span></li>"; }).join("") + "</ul>";
      }
      if (b.callout) h += '<div class="nl-box-callout">' + esc(b.callout) + "</div>";
      return h + "</div></section>";
    }

    function blockHtml(entry) {
      var key = entry && entry.block;
      if (!key) return "";
      if (key.indexOf("box:") === 0) {
        var id = key.slice(4);
        var found = list(ed.extra_boxes).filter(function (b) { return b.id === id; })[0];
        return box(found);
      }
      return blocks[key] ? blocks[key]() : "";
    }

    // ---------- Layout ----------
    var layout = Array.isArray(ed.layout) && ed.layout.length ? ed.layout : DEFAULT_LAYOUT;
    var cols = { top: [], left: [], middle: [], right: [] };
    var placed = {};
    layout.forEach(function (e) {
      if (!e || !e.block || e.column === "hidden") return;
      placed[e.block] = true;
      (cols[e.column] || cols.middle).push(e);
    });
    // New extra boxes that haven't been placed yet go at the bottom of the middle column.
    list(ed.extra_boxes).forEach(function (b) {
      if (b.id && !placed["box:" + b.id] && !layout.some(function (e) { return e && e.block === "box:" + b.id; })) {
        cols.middle.push({ block: "box:" + b.id, column: "middle" });
      }
    });

    function column(entries) {
      var out = [], i = 0;
      while (i < entries.length) {
        var a = entries[i], ha = blockHtml(a);
        if (a.half && i + 1 < entries.length && entries[i + 1].half) {
          var hb = blockHtml(entries[i + 1]);
          if (ha && hb) out.push('<div class="nl-pair">' + ha + hb + "</div>");
          else if (ha || hb) out.push(ha || hb);
          i += 2;
        } else {
          if (ha) out.push(ha);
          i += 1;
        }
      }
      return out.join("");
    }

    var topH = column(cols.top), leftH = column(cols.left), midH = column(cols.middle), rightH = column(cols.right);

    var logo = settings.logo
      ? '<img class="nl-logo-img" src="' + esc(asset(parseImage(settings.logo).url)) + '" alt="' + esc(settings.company_name) + '">'
      : '<div class="nl-logo-text"><span class="nl-logo-the">' + esc(pick(settings.logo_text_left, "The")) + "</span>" +
        '<span class="nl-logo-name">' + esc(pick(settings.logo_text_main, "Allen")) + "</span>" +
        '<span class="nl-logo-co">' + esc(pick(settings.logo_text_right, "Co.")) + "</span>" +
        '<span class="nl-logo-inc">' + esc(pick(settings.logo_text_under, "Inc")) + "</span></div>";

    var h = [];
    h.push('<article class="nl" style="' + esc(themeStyle(settings)) + '">');

    // ---------- Masthead ----------
    h.push('<header class="nl-mast" data-edit="_shared._header">');
    h.push('<div class="nl-brand">' + logo + "</div>");
    h.push('<div class="nl-title"><h1>' + esc(settings.newsletter_title) + ' <span>' +
      esc(settings.newsletter_title_accent) + "</span></h1>" +
      '<p class="nl-tagline">' + esc(settings.tagline) + "</p></div>");
    h.push('<div class="nl-mast-right"><div class="nl-edition" data-edit="_basics">' + esc(ed.edition_label) + "</div>");
    h.push('<ul class="nl-values">');
    list(settings.values).forEach(function (v) {
      h.push("<li>" + icon(v.icon) + "<div><strong>" + esc(v.title) + "</strong><span>" + esc(v.text) + "</span></div></li>");
    });
    h.push("</ul></div></header>");

    // ---------- Body ----------
    h.push('<div class="nl-body' + (leftH ? "" : " no-left") + '">');
    if (leftH) h.push('<aside class="nl-aside">' + leftH + "</aside>");
    h.push('<div class="nl-main">' + topH);
    if (midH || rightH) {
      h.push('<div class="nl-cols' + (rightH ? "" : " no-right") + (midH ? "" : " no-middle") + '">');
      if (midH) h.push('<div class="nl-col-a">' + midH + "</div>");
      if (rightH) h.push('<div class="nl-col-b">' + rightH + "</div>");
      h.push("</div>");
    }
    h.push("</div></div>");

    // ---------- Footer ----------
    h.push('<footer class="nl-foot" data-edit="_shared._footer">');
    h.push('<div class="nl-foot-sig">' + icon(pick(settings.footer_icon, "shield-check"), "nl-foot-shield") +
      '<span class="nl-foot-name">' + esc(settings.manager_name) + "</span>" +
      '<span class="nl-foot-role">' + esc(settings.manager_title) + "<br>" + esc(settings.company_name) + "</span></div>");
    h.push('<div class="nl-foot-img">' + (settings.footer_image ? img(settings.footer_image, "") : "") + "</div>");
    h.push('<div class="nl-foot-slogan"><span>' + esc(settings.footer_slogan_line1) + "</span><span>" +
      esc(settings.footer_slogan_line2) + "</span></div>");
    h.push("</footer>");

    h.push("</article>");
    return h.join("");
  }

  window.NL_render = render;
  window.NL_IMAGE = { parse: parseImage, build: buildImage };
  window.NL_effectiveSettings = effectiveSettings;
  window.NL_LAYOUT = { DEFAULT: DEFAULT_LAYOUT, NAMES: BLOCK_NAMES, COLORS: COLORS, THEME: DEFAULT_THEME, FONTS: FONTS };
})();
