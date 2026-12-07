/*
 * Print and PDF buttons. The newsletter is drawn in a hidden frame with columns that stretch,
 * at the width that gives it the same shape as a landscape 11 x 8.5 page, so it fills the page:
 *  - "Print": one sheet of letter paper (landscape), with a thin edge printers need.
 *  - "Save as PDF": one landscape page shaped like letter paper, edge to edge, no margins.
 */
(function () {
  "use strict";

  var DPI = 96;
  var PRINT = { w: 11, h: 8.5, margin: 0.25 }; // inches, landscape letter
  var MIN_W = 1500, MAX_W = 2600, STEP = 20;     // layout widths to try (1500 = the designed width)

  // Columns stretch with the width (instead of fixed side columns), so a wider layout gets shorter.
  var STRETCH =
    ".nl { max-width: none !important; margin: 0 !important; box-shadow: none !important; }" +
    ".nl-body { grid-template-columns: 19.5% minmax(0, 1fr) !important; }" +
    ".nl-cols { grid-template-columns: minmax(0, 1fr) 32% !important; }" +
    ".nl-body.no-left { grid-template-columns: 1fr !important; }" +
    ".nl-cols.no-right, .nl-cols.no-middle { grid-template-columns: 1fr !important; }" +
    // Sizes tied to screen width would shrink on paper; keep the desktop size.
    ".nl-title h1 { font-size: 58px !important; }" +
    "html, body { margin: 0 !important; background: #fff !important; }" +
    "@media print { .nl { break-inside: avoid; } }";

  function cssLinks() {
    return Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) {
      return '<link rel="stylesheet" href="' + l.href + '">';
    }).join("");
  }

  // Find the layout width whose shape (width / height) is closest to the page's shape.
  function bestWidth(doc, targetRatio) {
    var nl = doc.querySelector(".nl");
    var best = null;
    for (var w = MIN_W; w <= MAX_W; w += STEP) {
      nl.style.width = w + "px";
      var h = nl.getBoundingClientRect().height;
      var diff = Math.abs(w / h - targetRatio);
      if (!best || diff < best.diff) best = { width: w, height: h, diff: diff };
    }
    nl.style.width = best.width + "px";
    best.height = Math.ceil(nl.getBoundingClientRect().height);
    return best;
  }

  function printOnePage(articleHtml, mode) {
    var old = document.getElementById("nl-print-frame");
    if (old) old.remove();
    var frame = document.createElement("iframe");
    frame.id = "nl-print-frame";
    frame.setAttribute("aria-hidden", "true");
    // Very wide frame so the desktop layout is used while measuring.
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:" + (MAX_W + 100) + "px;height:1200px;border:0;visibility:hidden;";
    document.body.appendChild(frame);

    var doc = frame.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title>' + document.title.replace(/</g, "") + "</title>" +
      cssLinks() + "<style>" + STRETCH + '</style><style id="fit"></style></head><body>' + articleHtml + "</body></html>");
    doc.close();

    function go() {
      var fit, css;
      if (mode === "pdf") {
        // One landscape page shaped like letter paper, sized exactly to the newsletter: no margins.
        fit = bestWidth(doc, PRINT.w / PRINT.h);
        if (!(fit.height > 300)) throw new Error("Newsletter could not be measured for the PDF.");
        css = "@page { size: " + fit.width + "px " + fit.height + "px; margin: 0; }" +
          ".nl { width: " + fit.width + "px !important; }";
      } else {
        var pw = (PRINT.w - 2 * PRINT.margin) * DPI, ph = (PRINT.h - 2 * PRINT.margin) * DPI;
        fit = bestWidth(doc, pw / ph);
        var scale = Math.min(pw / fit.width, ph / fit.height);
        if (!(scale > 0.2)) throw new Error("Newsletter could not be measured for printing.");
        css = "@page { size: letter landscape; margin: " + PRINT.margin + "in; }" +
          ".nl { width: " + fit.width + "px !important; zoom: " + (Math.floor(scale * 1000) / 1000) + "; }";
      }
      doc.getElementById("fit").textContent = css;
      frame.contentWindow.focus();
      frame.contentWindow.print();
      return fit;
    }

    // Wait until every stylesheet has actually loaded. Measuring an unstyled page gives a
    // huge height and a tiny print, so this must finish first.
    function stylesLoaded() {
      return Promise.all(Array.prototype.map.call(doc.querySelectorAll('link[rel="stylesheet"]'), function (l) {
        return new Promise(function (resolve) {
          var tries = 0;
          (function check() {
            var ok = false;
            try { ok = !!(l.sheet && l.sheet.cssRules); } catch (e) { ok = !!l.sheet; } // cross-origin fonts sheet
            if (ok || tries++ > 100) return resolve();
            setTimeout(check, 50);
          })();
        });
      }));
    }
    // The page is styled once the newsletter's grid is in place.
    function styled() {
      return new Promise(function (resolve) {
        var tries = 0;
        (function check() {
          var body = doc.querySelector(".nl-body");
          var ok = body && frame.contentWindow.getComputedStyle(body).display === "grid";
          if (ok || tries++ > 100) return resolve();
          setTimeout(check, 50);
        })();
      });
    }
    return stylesLoaded()
      .then(styled)
      .then(function () { return doc.fonts && doc.fonts.ready; })
      .then(function () {
        // Wait for photos so heights are measured correctly.
        return Promise.all(Array.prototype.map.call(doc.images, function (img) {
          return img.complete ? null : new Promise(function (r) { img.onload = img.onerror = r; });
        }));
      })
      .then(go);
  }

  window.NL_printOnePage = printOnePage;
  window.NL_savePdf = function (articleHtml) { return printOnePage(articleHtml, "pdf"); };
})();
