/*
 * "Print" button: prints the newsletter on ONE sheet of regular paper.
 * The full desktop layout is drawn in a hidden frame, then scaled down to fit a letter page
 * (portrait or landscape, whichever fits bigger). "Save as PDF" is separate and unchanged.
 */
(function () {
  "use strict";

  var PAPER = { w: 8.5, h: 11, margin: 0.3 }; // inches (US Letter)
  var DPI = 96;
  var WIDTHS = [1500, 1600, 1700, 1800, 1900]; // layout widths to try (1500 = the designed width; never narrower)

  function cssLinks() {
    return Array.prototype.map.call(document.querySelectorAll('link[rel="stylesheet"]'), function (l) {
      return '<link rel="stylesheet" href="' + l.href + '">';
    }).join("");
  }

  // Pick the layout width + orientation that makes the newsletter biggest on one page.
  function bestFit(doc) {
    var nl = doc.querySelector(".nl");
    var best = null;
    WIDTHS.forEach(function (w) {
      nl.style.width = w + "px";
      var h = nl.offsetHeight;
      [["landscape", PAPER.h, PAPER.w], ["portrait", PAPER.w, PAPER.h]].forEach(function (o) {
        var pw = (o[1] - 2 * PAPER.margin) * DPI, ph = (o[2] - 2 * PAPER.margin) * DPI;
        var scale = Math.min(pw / w, ph / h);
        if (!best || scale > best.scale) best = { width: w, height: h, scale: scale, orientation: o[0] };
      });
    });
    return best;
  }

  function printOnePage(articleHtml) {
    var old = document.getElementById("nl-print-frame");
    if (old) old.remove();
    var frame = document.createElement("iframe");
    frame.id = "nl-print-frame";
    frame.setAttribute("aria-hidden", "true");
    // Wide frame so the desktop layout is used while measuring.
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:2000px;height:1200px;border:0;visibility:hidden;";
    document.body.appendChild(frame);

    var doc = frame.contentDocument;
    doc.open();
    doc.write('<!doctype html><html><head><meta charset="utf-8"><title>' + document.title.replace(/</g, "") + "</title>" +
      cssLinks() + '<style id="fit"></style></head><body style="margin:0;background:#fff">' + articleHtml + "</body></html>");
    doc.close();

    function go() {
      var fit = bestFit(doc);
      if (!(fit.scale > 0.2)) throw new Error("Newsletter could not be measured for printing.");
      var s = Math.floor(fit.scale * 1000) / 1000;
      doc.getElementById("fit").textContent =
        "@page { size: letter " + fit.orientation + "; margin: " + PAPER.margin + "in; }" +
        "html, body { background: #fff !important; }" +
        ".nl { width: " + fit.width + "px !important; max-width: none !important; margin: 0 auto !important;" +
        " box-shadow: none !important; zoom: " + s + "; }" +
        // Sizes tied to screen width would shrink on paper; keep the desktop size.
        ".nl-title h1 { font-size: 58px !important; }" +
        "@media print { .nl { break-inside: avoid; } }";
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
})();
