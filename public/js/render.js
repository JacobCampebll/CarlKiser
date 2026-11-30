/*
 * Newsletter renderer.
 * Turns the site settings (content/settings.json) and one edition
 * (content/editions/*.json) into the newsletter HTML. Used by both the public
 * site (js/app.js) and the editor's live preview (admin/preview.js).
 */
(function () {
  "use strict";

  function esc(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function icon(name, cls) {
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

  function render(settings, ed, opts) {
    settings = settings || {};
    ed = ed || {};
    opts = opts || {};
    var asset = opts.asset || function (p) { return p; };
    function img(src, alt, cls) {
      if (!src) return '<div class="nl-img-empty ' + (cls || "") + '">Add a photo</div>';
      return '<img class="' + (cls || "") + '" src="' + esc(asset(src)) + '" alt="' + esc(alt || "") + '">';
    }

    var hero = ed.hero || {};
    var msg = ed.message || {};
    var well = ed.doing_well || {};
    var feat = ed.feature || {};
    var imp = ed.improve || {};
    var spot = ed.spotlight || {};
    var eq = ed.equipment || {};
    var ch = ed.challenge || {};

    var logo = settings.logo
      ? '<img class="nl-logo-img" src="' + esc(asset(settings.logo)) + '" alt="' + esc(settings.company_name) + '">'
      : '<div class="nl-logo-text"><span class="nl-logo-the">The</span><span class="nl-logo-name">Allen</span>' +
        '<span class="nl-logo-co">Co.</span><span class="nl-logo-inc">Inc</span></div>';

    var h = [];
    h.push('<article class="nl">');

    // ---------- Masthead ----------
    h.push('<header class="nl-mast">');
    h.push('<div class="nl-brand">' + logo + "</div>");
    h.push('<div class="nl-title"><h1>' + esc(settings.newsletter_title) + ' <span>' +
      esc(settings.newsletter_title_accent) + "</span></h1>" +
      '<p class="nl-tagline">' + esc(settings.tagline) + "</p></div>");
    h.push('<div class="nl-mast-right"><div class="nl-edition">' + esc(ed.edition_label) + "</div>");
    h.push('<ul class="nl-values">');
    list(settings.values).forEach(function (v) {
      h.push("<li>" + icon(v.icon) + "<div><strong>" + esc(v.title) + "</strong><span>" + esc(v.text) + "</span></div></li>");
    });
    h.push("</ul></div></header>");

    h.push('<div class="nl-body">');

    // ---------- Left column ----------
    h.push('<aside class="nl-aside">');
    h.push('<section class="nl-desk"><div class="nl-desk-tab">From the desk of</div>');
    h.push('<div class="nl-desk-name">' + esc(settings.manager_name) + "</div>");
    h.push('<div class="nl-desk-role">' + esc(settings.manager_title) + "</div>");
    h.push('<div class="nl-desk-photo">' + img(settings.manager_photo, settings.manager_name) + "</div>");
    h.push('<div class="nl-desk-body">' + paras(msg.body) + "</div>");
    if (msg.highlight) h.push('<p class="nl-desk-highlight">' + esc(msg.highlight) + "</p>");
    h.push("</section>");

    if (list(well.items).length) {
      h.push('<section class="nl-well"><h2 class="nl-bar nl-bar-green">' + icon("circle-check") + esc(well.title) + "</h2><ul>");
      list(well.items).forEach(function (it) {
        h.push("<li>" + icon(it.icon) + "<div><strong>" + esc(it.title) + "</strong><span>" + esc(it.text) + "</span></div></li>");
      });
      h.push("</ul></section>");
    }
    h.push("</aside>");

    // ---------- Main area ----------
    h.push('<div class="nl-main">');

    h.push('<section class="nl-hero">' + img(hero.image, hero.headline, "nl-hero-img"));
    h.push('<div class="nl-hero-panel"><div class="nl-hero-kicker">' + esc(hero.kicker) + "</div>" +
      '<div class="nl-hero-headline">' + esc(hero.headline) + "</div>" +
      '<div class="nl-hero-sub">' + esc(hero.subhead) + "</div>" +
      '<p class="nl-hero-text">' + esc(hero.text) + "</p></div></section>");

    h.push('<div class="nl-cols">');

    // Column A
    h.push('<div class="nl-col-a">');
    if (feat.title) {
      h.push('<section class="nl-feature"><div class="nl-feature-head"><div class="nl-diamond">' + icon(feat.icon) + "</div>" +
        "<div><h2>" + esc(feat.title) + "</h2><p>" + esc(feat.subtitle) + "</p></div></div>");
      h.push('<div class="nl-cards">');
      list(feat.cards).forEach(function (c) {
        h.push('<div class="nl-card">' + img(c.image, c.title) +
          '<div class="nl-card-body">' + icon(c.icon, "nl-card-icon") +
          "<div><h3>" + esc(c.title) + "</h3><p>" + esc(c.text) + "</p></div></div></div>");
      });
      h.push("</div>");
      if (feat.banner) h.push('<div class="nl-banner">' + esc(feat.banner) + "</div>");
      h.push("</section>");
    }

    h.push('<div class="nl-lower">');
    if (spot.title) {
      h.push('<section class="nl-spot"><h2 class="nl-bar nl-bar-red">' + icon(spot.icon) + esc(spot.title) + "</h2>");
      h.push('<div class="nl-spot-grid">' + img(spot.image, spot.title, "nl-spot-img"));
      h.push('<div class="nl-spot-list"><h3>' + esc(spot.list1_title) + "</h3><ul>");
      list(spot.list1).forEach(function (it) { h.push("<li>" + icon(it.icon) + esc(it.text) + "</li>"); });
      h.push("</ul></div>");
      h.push('<div class="nl-spot-list nl-spot-list2"><h3>' + esc(spot.list2_title) + "</h3><ul>");
      list(spot.list2).forEach(function (t) { h.push("<li>" + esc(t) + "</li>"); });
      h.push("</ul>");
      if (spot.alert) h.push('<div class="nl-alert">' + esc(spot.alert) + "</div>");
      h.push("</div></div></section>");
    }
    if (eq.title) {
      h.push('<section class="nl-equip"><h2 class="nl-bar nl-bar-navy">' + icon(eq.icon) + esc(eq.title) + "</h2>");
      h.push('<div class="nl-equip-imgs">');
      list(eq.images).forEach(function (src) { h.push(img(src, "")); });
      h.push('</div><ul class="nl-checks">');
      list(eq.checklist).forEach(function (t) { h.push("<li>" + icon("circle-check") + esc(t) + "</li>"); });
      h.push("</ul></section>");
    }
    h.push("</div>"); // lower
    h.push("</div>"); // col a

    // Column B
    h.push('<div class="nl-col-b">');
    if (list(imp.items).length) {
      h.push('<section class="nl-improve"><h2 class="nl-bar nl-bar-orange">' + icon("triangle-alert") + esc(imp.title) + "</h2><ul>");
      list(imp.items).forEach(function (it) {
        h.push("<li>" + icon(it.icon, "nl-improve-icon") + "<div><h3>" + esc(it.title) + "</h3>");
        if (it.text) h.push("<p>" + esc(it.text) + "</p>");
        var b = list(it.bullets);
        if (b.length) h.push('<ul class="nl-bullets">' + b.map(function (x) { return "<li>" + esc(x) + "</li>"; }).join("") + "</ul>");
        if (it.emphasis) h.push('<p class="nl-emph">' + esc(it.emphasis) + "</p>");
        h.push("</div></li>");
      });
      h.push("</ul></section>");
    }
    if (ch.title) {
      h.push('<section class="nl-challenge"><h2 class="nl-bar nl-bar-yellow">' + icon("target") + esc(ch.title) + "</h2>");
      h.push('<div class="nl-challenge-body"><h3>' + esc(ch.subtitle) + "</h3><ol>");
      list(ch.steps).forEach(function (s) {
        h.push("<li><strong>" + esc(s.title) + "</strong><span>" + esc(s.text) + "</span></li>");
      });
      h.push("</ol>" + icon("traffic-cone", "nl-challenge-cone") + "</div></section>");
    }
    h.push("</div>"); // col b

    h.push("</div>"); // cols
    h.push("</div>"); // main
    h.push("</div>"); // body

    // ---------- Footer ----------
    h.push('<footer class="nl-foot">');
    h.push('<div class="nl-foot-sig">' + icon("shield-check", "nl-foot-shield") +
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
})();
