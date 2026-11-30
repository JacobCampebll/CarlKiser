(function () {
  "use strict";
  var SUPABASE_URL = "https://knaeexnlyfjgpowihcel.supabase.co";
  var SUPABASE_KEY = "sb_publishable_wN2_R7lOg96B0A20FTeUHw_H8zvLFi8";

  var btn = document.getElementById("ms-btn");
  var switchBtn = document.getElementById("switch-btn");
  var msg = document.getElementById("msg");

  function say(text, isErr) { msg.textContent = text; msg.className = "msg" + (isErr ? " err" : ""); }

  function nextPath() {
    var n = new URLSearchParams(location.search).get("next") || sessionStorage.getItem("nl_next") || "/";
    return /^\/(?!\/)/.test(n) && n.indexOf("/login.html") !== 0 ? n : "/";
  }
  try { sessionStorage.setItem("nl_next", nextPath()); } catch (e) {}

  var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, detectSessionInUrl: true, storageKey: "nl-newsletter-auth" },
  });

  function startLogin(selectAccount) {
    btn.disabled = true;
    say("Opening Microsoft sign-in…");
    var opts = { scopes: "email", redirectTo: location.origin + "/login.html" };
    if (selectAccount) opts.queryParams = { prompt: "select_account" };
    sb.auth.signInWithOAuth({ provider: "azure", options: opts }).then(function (res) {
      if (res.error) { btn.disabled = false; say("Could not start sign-in: " + res.error.message, true); }
    });
  }

  function finish(session) {
    btn.disabled = true;
    say("Checking access…");
    fetch("/api/session", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ access_token: session.access_token }),
      credentials: "same-origin",
    })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, data: d }; }); })
      .then(function (res) {
        if (res.ok) {
          var dest = nextPath();
          try { sessionStorage.removeItem("nl_next"); } catch (e) {}
          location.replace(dest);
          return;
        }
        sb.auth.signOut();
        btn.disabled = false;
        say(res.data.error || "Access denied.", true);
        switchBtn.hidden = false;
      })
      .catch(function () { btn.disabled = false; say("Network problem. Please try again.", true); });
  }

  btn.addEventListener("click", function () { startLogin(false); });
  switchBtn.addEventListener("click", function () { sb.auth.signOut().then(function () { startLogin(true); }); });

  // Back from Microsoft (or already signed in with Supabase)?
  sb.auth.getSession().then(function (res) {
    var s = res.data && res.data.session;
    var hashErr = new URLSearchParams(location.hash.slice(1)).get("error_description");
    if (s) finish(s);
    else if (hashErr) say(hashErr, true);
  });
})();
