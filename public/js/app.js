(function () {
  "use strict";
  var statusEl = document.getElementById("status");
  var target = document.getElementById("newsletter");
  var picker = document.getElementById("edition-picker");

  function getJSON(url) {
    return fetch(url, { cache: "no-store", credentials: "same-origin" }).then(function (r) {
      if (r.status === 401) { location.href = "/login.html?next=" + encodeURIComponent(location.pathname + location.search); throw new Error("Please sign in."); }
      if (!r.ok) throw new Error("(" + r.status + ")");
      return r.json();
    });
  }

  function show(settings, slug) {
    return getJSON("/api/content?edition=" + encodeURIComponent(slug)).then(function (ed) {
      target.innerHTML = window.NL_render(settings, ed);
      document.title = (ed.edition_label ? ed.edition_label + " | " : "") + "Safety & Compliance Newsletter";
      statusEl.hidden = true;
    });
  }

  Promise.all([getJSON("/api/content?settings"), getJSON("/api/content?index")])
    .then(function (res) {
      var settings = res[0];
      var editions = res[1] || [];
      if (!editions.length) { statusEl.textContent = "No editions have been published yet."; return; }
      editions.forEach(function (e, i) {
        var o = document.createElement("option");
        o.value = e.slug;
        o.textContent = e.label + (i === 0 ? " (latest)" : "");
        picker.appendChild(o);
      });
      var wanted = new URLSearchParams(location.search).get("edition");
      var slug = editions.some(function (e) { return e.slug === wanted; }) ? wanted : editions[0].slug;
      picker.value = slug;
      picker.addEventListener("change", function () {
        var url = new URL(location.href);
        if (picker.value === editions[0].slug) url.searchParams.delete("edition");
        else url.searchParams.set("edition", picker.value);
        history.replaceState(null, "", url);
        show(settings, picker.value);
      });
      return show(settings, slug);
    })
    .catch(function (err) {
      statusEl.hidden = false;
      statusEl.textContent = "Sorry, the newsletter could not be loaded. " + err.message;
    });

  // Print = one sheet of regular paper. Save as PDF = one page the size of the newsletter.
  document.getElementById("print-btn").addEventListener("click", function () {
    var nl = target.querySelector(".nl");
    if (!nl) return;
    window.NL_printOnePage(nl.outerHTML).catch(function () { window.print(); });
  });
  // Ctrl+P / Cmd+P uses the one-sheet Print too.
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "p") {
      e.preventDefault();
      document.getElementById("print-btn").click();
    }
  });
  document.getElementById("pdf-btn").addEventListener("click", function () {
    var nl = target.querySelector(".nl");
    if (!nl) return;
    window.NL_savePdf(nl.outerHTML).catch(function () { window.print(); });
  });
  document.getElementById("signout-btn").addEventListener("click", function () {
    fetch("/api/session", { method: "DELETE", credentials: "same-origin" }).finally(function () {
      try { localStorage.removeItem("nl-newsletter-auth"); } catch (e) {}
      location.href = "/login.html";
    });
  });
})();
