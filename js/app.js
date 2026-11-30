(function () {
  "use strict";
  var statusEl = document.getElementById("status");
  var target = document.getElementById("newsletter");
  var picker = document.getElementById("edition-picker");

  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(url + " (" + r.status + ")");
      return r.json();
    });
  }

  function show(settings, slug) {
    return getJSON("/content/editions/" + encodeURIComponent(slug) + ".json").then(function (ed) {
      target.innerHTML = window.NL_render(settings, ed);
      document.title = (ed.edition_label ? ed.edition_label + " | " : "") + "Safety & Compliance Newsletter";
      statusEl.hidden = true;
    });
  }

  Promise.all([getJSON("/content/settings.json"), getJSON("/content/editions-index.json")])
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

  document.getElementById("print-btn").addEventListener("click", function () { window.print(); });
})();
