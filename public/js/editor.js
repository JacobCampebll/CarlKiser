/* Newsletter editor: form on the left, live preview on the right. */
(function () {
  "use strict";
  var S = window.NL_SCHEMA;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    settings: {},
    editions: [],      // [{slug,label,date,published}]
    mode: null,        // "edition" | "settings"
    slug: null,        // current edition slug (null = new, not saved yet)
    data: null,        // object being edited
    dirty: false,
    open: {},          // which sections/list items are expanded, by path
    retitlers: []
  };

  // ---------------- helpers ----------------
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function api(url, opts) {
    opts = opts || {};
    opts.credentials = "same-origin";
    opts.cache = "no-store";
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) { location.href = "/login.html?next=/admin/"; throw new Error("Please sign in again."); }
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (!r.ok) throw new Error(d.error || "Something went wrong (" + r.status + ").");
        return d;
      });
    });
  }
  function toast(msg, kind) {
    var t = $("toast");
    t.textContent = msg;
    t.className = "toast show " + (kind || "");
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.className = "toast"; }, kind === "err" ? 7000 : 3000);
  }
  function slugify(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "edition";
  }
  // Editions are bi-monthly: "July / August 2026", or "December 2026 / January 2027" across a new year.
  function editionLabel(dateStr) {
    var a = new Date((dateStr || "").slice(0, 7) + "-15T12:00:00");
    if (isNaN(a)) return "";
    var b = new Date(a); b.setMonth(b.getMonth() + 1);
    var m = function (d) { return d.toLocaleString("en-US", { month: "long" }); };
    return a.getFullYear() === b.getFullYear()
      ? m(a) + " / " + m(b) + " " + a.getFullYear()
      : m(a) + " " + a.getFullYear() + " / " + m(b) + " " + b.getFullYear();
  }
  function iconSvg(name) {
    var inner = (window.NL_ICONS || {})[name] || "";
    return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + inner + "</svg>";
  }
  // ---------------- auto-save ----------------
  // Every change goes live by itself about 1.5 seconds after typing stops.
  var saveTimer = null;
  var SAVE_DELAY = 1500;

  function setDirty(v) {
    state.dirty = v;
    if (v) state.saveError = null;
    updateStatus();
  }
  // Work out which header/footer fields this edition has changed from Site settings.
  var IGNORE = { updated_by: 1, updated_at: 1, version: 1 };
  function emptyish(v) { return v == null || v === "" || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length); }
  function syncOverrides() {
    if (state.mode !== "edition" || !state.sharedEff) return;
    var eff = state.sharedEff, base = state.settings, out = {};
    Object.keys(eff).forEach(function (k) {
      if (IGNORE[k]) return;
      if (k === "theme" || k === "fonts") {
        var sub = {}, b = base[k] || {};
        Object.keys(eff[k] || {}).forEach(function (x) {
          if (!emptyish(eff[k][x]) && eff[k][x] !== b[x]) sub[x] = eff[k][x];
        });
        if (Object.keys(sub).length) out[k] = sub;
      } else if (JSON.stringify(eff[k]) !== JSON.stringify(base[k]) && !(emptyish(eff[k]) && emptyish(base[k]))) {
        out[k] = clone(eff[k]);
      }
    });
    if (Object.keys(out).length) state.data.overrides = out; else delete state.data.overrides;
    updateCustomBanner();
  }
  function updateCustomBanner() {
    var box = $("shared-custom");
    if (!box) return;
    var names = state.mode === "edition" ? overrideNames() : [];
    box.hidden = !names.length;
    $("shared-custom-text").textContent = "Customized for this edition: " + names.join(", ");
  }
  function overrideNames() {
    var labels = {};
    (function walk(defs) { defs.forEach(function (d) { if (d.fields && d.type === "group") walk(d.fields); labels[d.key] = d.label; }); })(S.settings);
    return Object.keys(state.data.overrides || {}).map(function (k) { return labels[k] || k; });
  }

  function changed() {
    syncOverrides();
    if (state.previewing) { state.previewing = null; drawVersions(); }
    state.version = (state.version || 0) + 1;
    setDirty(true);
    schedulePreview();
    scheduleSave(SAVE_DELAY);
  }
  function scheduleSave(ms) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, ms);
  }
  // One editing session = one version. A new session starts when a newsletter is opened,
  // or after 30 minutes without changes.
  var SESSION_IDLE = 30 * 60 * 1000;
  function newSession() { state.session = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); state.sessionLast = 0; }
  function timeNow(d) { return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); }
  function updateStatus() {
    var st = $("save-status");
    if (!st) return;
    var cls = "save-status", text;
    if (state.saveError) { cls += " err"; text = "⚠ Not saved: " + state.saveError + " Retrying…"; }
    else if (state.needsName) { cls += " err"; text = "⚠ Type an edition name to save."; }
    else if (state.saving) { cls += " busy"; text = "Saving…"; }
    else if (state.dirty) { cls += " busy"; text = "Saving soon…"; }
    else if (state.lastSaved) {
      cls += " ok";
      text = "✓ Saved " + timeNow(state.lastSaved) + (state.currentVersion ? " · v" + state.currentVersion : "") +
        (state.mode === "settings" ? " · on every newsletter"
        : state.data && state.data.published === false ? " · draft, not on the website" : " · live on website");
    } else {
      cls += " ok";
      var vtag = state.currentVersion ? " · v" + state.currentVersion : "";
      text = state.mode === "edition" && state.data && state.data.published === false
        ? "✓ All saved" + vtag + " · draft, not on the website" : "✓ All saved" + vtag + " · changes go live automatically";
    }
    st.className = cls;
    st.textContent = text;
  }

  // ---------------- preview ----------------
  var pvTimer;
  function schedulePreview() { clearTimeout(pvTimer); pvTimer = setTimeout(renderPreview, 120); }
  function withoutOverrides(ed) {
    var c = clone(ed || {}) || {};
    delete c.overrides;
    return c;
  }
  function renderPreview() {
    var html;
    $("preview-label").textContent = state.previewing ? "Previewing v" + state.previewing.n + " (not the current version)" : "Live preview";
    $("preview-back").hidden = !state.previewing;
    $("preview").classList.toggle("is-old", !!state.previewing);
    if (state.previewing) html = state.mode === "settings"
      ? window.NL_render(state.previewing.data, withoutOverrides(state.previewEdition))
      : window.NL_render(state.settings, state.previewing.data);
    else if (state.mode === "settings") html = window.NL_render(state.data, withoutOverrides(state.previewEdition));
    else html = window.NL_render(state.settings, state.data);
    $("preview-inner").innerHTML = html;
    fitPreview();
  }
  function fitPreview() {
    var wrap = $("preview"), inner = $("preview-inner");
    var w = wrap.clientWidth - 24;
    var scale = Math.min(1, w / 1500);
    inner.style.transform = "scale(" + scale + ")";
    inner.style.width = "1500px";
    $("preview-sizer").style.height = Math.ceil(inner.scrollHeight * scale) + 24 + "px";
  }
  window.addEventListener("resize", fitPreview);

  function blockOptions() {
    var names = window.NL_LAYOUT.NAMES;
    var opts = Object.keys(names).map(function (k) { return [k, names[k]]; });
    (state.data.extra_boxes || []).forEach(function (b) {
      if (b.id) opts.push(["box:" + b.id, "Extra box: " + (b.title || "untitled")]);
    });
    return opts;
  }

  function refreshForm() {
    var main = $("editor-main"), top = main.scrollTop;
    var form = $("form");
    form.innerHTML = "";
    state.retitlers = [];
    form.appendChild(historyBox());
    state.schema.forEach(function (def) { form.appendChild(field(def, state.data, def.key)); });
    main.scrollTop = top;
    schedulePreview();
  }

  // Older editions have no layout saved yet; start from the standard one.
  function prepareEdition(ed) {
    if (!Array.isArray(ed.layout) || !ed.layout.length) ed.layout = clone(window.NL_LAYOUT.DEFAULT);
    if (!Array.isArray(ed.extra_boxes)) ed.extra_boxes = [];
    ed.extra_boxes.forEach(function (b) { if (!b.id) b.id = Math.random().toString(36).slice(2, 10); });
    return ed;
  }

  // ---------------- image upload ----------------
  function shrink(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type) || file.type === "image/gif") return resolve(file);
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 2000, w = img.naturalWidth, h = img.naturalHeight;
        var r = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.round(w * r); c.height = Math.round(h * r);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { resolve(b || file); }, "image/jpeg", 0.85);
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(file); };
      img.src = url;
    });
  }
  function upload(file) {
    toast("Uploading photo…");
    return shrink(file).then(function (blob) {
      return api("/api/media", { method: "POST", headers: { "content-type": blob.type || "image/jpeg" }, body: blob });
    }).then(function (d) { toast("Photo added."); return d.url; });
  }

  // ---------------- form builder ----------------
  // "12 / 30" counter under a text box. Orange when close, red at the limit.
  function counter(input, max) {
    var c = el("span", { class: "counter" });
    function upd() {
      var n = input.value.length;
      c.textContent = n + " / " + max;
      c.className = "counter" + (n >= max ? " full" : n >= max * 0.85 ? " near" : "");
      c.title = n >= max ? "That's the limit for this spot so it fits the newsletter." : "";
    }
    input.addEventListener("input", upd);
    upd();
    return c;
  }
  function limited(input, max) {
    if (!max) return input;
    input.setAttribute("maxlength", max);
    return el("div", { class: "with-counter" }, [input, counter(input, max)]);
  }

  function field(def, obj, path) {
    var id = "f-" + path.replace(/[^a-z0-9]+/gi, "-");
    var val = obj[def.key];
    if ((val == null || val === "") && def.default != null && def.type !== "bool") val = def.default;
    var hint = def.hint ? el("div", { class: "hint", text: def.hint }) : null;
    function set(v) { obj[def.key] = v; changed(); }

    switch (def.type) {
      case "string":
        return el("div", { class: "field" }, [
          el("label", { for: id, text: def.label }),
          limited(el("input", { id: id, type: "text", value: val || "", oninput: function (e) { set(e.target.value); } }), def.max),
          hint
        ]);
      case "text":
        var ta = el("textarea", { id: id, rows: def.rows || 3, oninput: function (e) { set(e.target.value); } });
        ta.value = val || "";
        return el("div", { class: "field" }, [el("label", { for: id, text: def.label }), limited(ta, def.max), hint]);
      case "bool":
        return el("div", { class: "field field-check" }, [
          el("label", {}, [
            el("input", { type: "checkbox", checked: def.default === false ? val === true : val !== false, onchange: function (e) { set(e.target.checked); } }),
            " " + def.label
          ]),
          hint
        ]);
      case "month":
        return el("div", { class: "field" }, [
          el("label", { for: id, text: def.label }),
          el("input", { id: id, type: "month", value: (val || "").slice(0, 7), onchange: function (e) {
            set(e.target.value ? e.target.value + "-01" : "");
          } }),
          hint
        ]);
      case "icon":
        var cur = val || def.default || "shield-check";
        var iconOpts = (def.allowNone ? [["none", "(No icon)"]] : []).concat(S.ICONS);
        var sel = el("select", { id: id }, iconOpts.map(function (o) {
          return el("option", { value: o[0], text: o[1], selected: o[0] === cur });
        }));
        var sw = el("span", { class: "icon-swatch" });
        sw.innerHTML = iconSvg(cur);
        sel.addEventListener("change", function () { sw.innerHTML = iconSvg(sel.value); set(sel.value); });
        return el("div", { class: "field" }, [el("label", { for: id, text: def.label }), el("div", { class: "icon-row" }, [sw, sel]), hint]);
      case "select":
        var cur2 = val != null && val !== "" ? val : def.default;
        var s2 = el("select", { id: id, onchange: function (e) { set(e.target.value); } }, def.options.map(function (o) {
          return el("option", { value: o[0], text: o[1], selected: o[0] === cur2 });
        }));
        return el("div", { class: "field" }, [el("label", { for: id, text: def.label }), s2, hint]);
      case "color":
        var ci = el("input", { id: id, type: "color", value: /^#[0-9a-f]{6}$/i.test(val || "") ? val : def.default });
        ci.addEventListener("input", function () { set(ci.value); });
        return el("div", { class: "field field-color" }, [
          el("label", { for: id, text: def.label }),
          el("div", { class: "color-row" }, [ci, el("button", { type: "button", class: "btn btn-quiet", text: "Reset", onclick: function () {
            ci.value = def.default; set(def.default);
          } })]),
          hint
        ]);
      case "blockselect":
        var bs = el("select", { id: id, onchange: function (e) { set(e.target.value); } });
        function fillBlocks() {
          var v = obj[def.key] || "";
          bs.innerHTML = "";
          blockOptions().forEach(function (o) { bs.appendChild(el("option", { value: o[0], text: o[1], selected: o[0] === v })); });
          if (!v) bs.insertBefore(el("option", { value: "", text: "Choose a section…", selected: true }), bs.firstChild);
        }
        fillBlocks();
        bs.addEventListener("focus", fillBlocks);
        return el("div", { class: "field" }, [el("label", { for: id, text: def.label }), bs, hint]);
      case "group":
        return details(def.label, path, def.fields.map(function (f) { return field(f, obj, path + "." + f.key); }), "section");
      case "image":
        return el("div", { class: "field" }, [el("label", { text: def.label }), imagePicker(val, set, def.ratio), hint]);
      case "images":
        return el("div", { class: "field" }, [el("label", { text: def.label }), imagesList(obj, def), hint]);
      case "strings":
        return el("div", { class: "field" }, [el("label", { text: def.label }), stringsList(obj, def, path), hint]);
      case "list":
        return el("div", { class: "field" }, [el("label", { text: def.label }), hint, objectList(obj, def, path)]);
      case "section":
        if (!obj[def.key] || typeof obj[def.key] !== "object") obj[def.key] = {};
        return details(def.label, path, [hint].concat(def.fields.map(function (f) { return field(f, obj[def.key], path + "." + f.key); })), "section");
      case "shared":
        // Edit a working copy of "Site settings + this edition's changes". Only the fields that end up
        // different from Site settings are saved, on the edition (see syncOverrides).
        state.sharedEff = clone(window.NL_effectiveSettings(state.settings, state.data));
        if (!state.sharedEff.theme) state.sharedEff.theme = {};
        if (!state.sharedEff.fonts) state.sharedEff.fonts = {};
        var top = [el("p", { class: "shared-note", text: "Changes here are for this edition only. To change every edition, use Site settings." }),
          el("div", { class: "shared-custom", id: "shared-custom", hidden: true }, [
            el("span", { id: "shared-custom-text" }),
            el("button", { type: "button", class: "btn btn-small", text: "Reset to Site settings", onclick: function () {
              if (!confirm("Undo this edition's header, footer and photo changes and use Site settings instead?")) return;
              state.sharedEff = clone(state.settings);
              changed(); refreshForm();
            } })
          ])];
        setTimeout(updateCustomBanner, 0);
        return details(def.label, path, top.concat(S.settings.map(function (f) { return field(f, state.sharedEff, path + "." + f.key); })), "section shared");
    }
    return null;
  }

  function details(title, path, kids, cls, extraHead) {
    var d = el("details", { class: cls || "", open: !!state.open[path], "data-path": path });
    d.addEventListener("toggle", function () { state.open[path] = d.open; });
    var sum = el("summary", {}, [el("span", { class: "sum-title", text: title })].concat(extraHead || []));
    d.appendChild(sum);
    d.appendChild(el("div", { class: "details-body" }, kids));
    return d;
  }

  // Photo picker. With a frame shape (ratio), the thumbnail shows exactly what will appear on the
  // newsletter; click it to choose which part of the photo stays in view.
  function imagePicker(val, set, ratio) {
    var IM = window.NL_IMAGE;
    var box = el("div", { class: "img-pick" });
    function draw(v) {
      box.innerHTML = "";
      var o = v ? IM.parse(v) : null;
      if (!o) {
        box.appendChild(el("div", { class: "img-none", text: "No photo" }));
      } else if (!ratio) {
        box.appendChild(el("img", { class: "img-thumb-plain", src: o.url, alt: "" }));
      } else {
        var r = ratio.split("/").map(Number), wide = r[0] / r[1] >= 1;
        var frame = el("div", { class: "img-frame", title: "Click the part of the photo that should stay in view",
          style: "aspect-ratio:" + ratio + ";" + (wide ? "width:210px" : "height:170px") });
        var pic = el("img", { src: o.url, alt: "", style: "object-position:" + o.x + "% " + o.y + "%;object-fit:" + (o.contain ? "contain" : "cover") });
        var dot = el("span", { class: "img-dot", style: "left:" + o.x + "%;top:" + o.y + "%" });
        frame.appendChild(pic);
        if (!o.contain) frame.appendChild(dot);
        frame.addEventListener("click", function (e) {
          if (o.contain) return;
          var b = frame.getBoundingClientRect();
          o.x = Math.max(0, Math.min(100, Math.round((e.clientX - b.left) / b.width * 100)));
          o.y = Math.max(0, Math.min(100, Math.round((e.clientY - b.top) / b.height * 100)));
          set(IM.build(o)); draw(IM.build(o));
        });
        box.appendChild(el("div", { class: "img-frame-wrap" }, [
          frame,
          el("div", { class: "img-tip", text: o.contain ? "Whole photo shown" : "Click the photo to choose what stays in view" })
        ]));
      }
      var input = el("input", { type: "file", accept: "image/*", hidden: true, onchange: function (e) {
        var f = e.target.files[0];
        if (!f) return;
        upload(f).then(function (url) { set(url); draw(url); }).catch(function (err) { toast(err.message, "err"); });
      } });
      box.appendChild(el("div", { class: "img-actions" }, [
        input,
        el("button", { type: "button", class: "btn", text: v ? "Change photo" : "Upload photo", onclick: function () { input.click(); } }),
        v ? el("button", { type: "button", class: "btn btn-quiet", text: "Remove", onclick: function () { set(""); draw(""); } }) : null,
        v && ratio ? el("label", { class: "img-fit" }, [
          el("input", { type: "checkbox", checked: o.contain, onchange: function (e) {
            o.contain = e.target.checked; set(IM.build(o)); draw(IM.build(o));
          } }),
          " Show whole photo (no cropping)"
        ]) : null,
        v && ratio && !o.contain && (o.x !== 50 || o.y !== 50) ? el("button", { type: "button", class: "btn btn-quiet", text: "Re-center", onclick: function () {
          o.x = 50; o.y = 50; set(IM.build(o)); draw(IM.build(o));
        } }) : null
      ]));
    }
    draw(val);
    return box;
  }

  function rowTools(arr, i, rerender, onRemove) {
    function move(d) {
      return function (e) {
        e.preventDefault(); e.stopPropagation();
        var j = i + d;
        if (j < 0 || j >= arr.length) return;
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        changed(); rerender();
      };
    }
    return el("span", { class: "row-tools" }, [
      el("button", { type: "button", class: "icon-btn", title: "Move up", "aria-label": "Move up", text: "↑", onclick: move(-1), disabled: i === 0 }),
      el("button", { type: "button", class: "icon-btn", title: "Move down", "aria-label": "Move down", text: "↓", onclick: move(1), disabled: i === arr.length - 1 }),
      el("button", { type: "button", class: "icon-btn danger", title: "Remove", "aria-label": "Remove", text: "✕", onclick: function (e) {
        e.preventDefault(); e.stopPropagation();
        if (!confirm("Remove this?")) return;
        var gone = arr.splice(i, 1)[0];
        if (onRemove) onRemove(gone);
        changed(); rerender();
      } })
    ]);
  }

  function objectList(obj, def, path) {
    if (!Array.isArray(obj[def.key])) obj[def.key] = [];
    var arr = obj[def.key];
    var wrap = el("div", { class: "list" });
    function draw() {
      wrap.innerHTML = "";
      arr.forEach(function (item, i) {
        var p = path + "[" + i + "]";
        var titleOf = function () {
          return (def.titleFn ? def.titleFn(item, state.data) : item && item[def.titleKey]) || "New " + def.itemName;
        };
        var d = details(titleOf(), p, def.fields.map(function (f) { return field(f, item, p + "." + f.key); }), "item",
          [rowTools(arr, i, draw, def.onRemove ? function (gone) { def.onRemove(gone, state.data); refreshForm(); } : null)]);
        state.retitlers.push(function () { d.querySelector(".sum-title").textContent = titleOf(); });
        wrap.appendChild(d);
      });
      wrap.appendChild(el("button", { type: "button", class: "btn btn-add", text: "+ Add " + def.itemName, onclick: function () {
        var blank = {};
        def.fields.forEach(function (f) {
          blank[f.key] = f.type === "strings" ? [] : f.default != null ? f.default : f.type === "icon" ? "shield-check" : "";
        });
        arr.push(blank);
        state.open[path + "[" + (arr.length - 1) + "]"] = true;
        if (def.onAdd) { def.onAdd(blank, state.data); changed(); refreshForm(); return; }
        changed(); draw();
      } }));
    }
    draw();
    return wrap;
  }

  function stringsList(obj, def) {
    if (!Array.isArray(obj[def.key])) obj[def.key] = [];
    var arr = obj[def.key];
    var wrap = el("div", { class: "list" });
    function draw() {
      wrap.innerHTML = "";
      arr.forEach(function (v, i) {
        wrap.appendChild(el("div", { class: "str-row" }, [
          limited(el("input", { type: "text", value: v || "", "aria-label": def.itemName + " " + (i + 1), oninput: function (e) { arr[i] = e.target.value; changed(); } }), def.max),
          rowTools(arr, i, draw)
        ]));
      });
      wrap.appendChild(el("button", { type: "button", class: "btn btn-add", text: "+ Add " + def.itemName, onclick: function () {
        arr.push(""); changed(); draw();
        var inputs = wrap.querySelectorAll("input"); if (inputs.length) inputs[inputs.length - 1].focus();
      } }));
    }
    draw();
    return wrap;
  }

  function imagesList(obj, def) {
    if (!Array.isArray(obj[def.key])) obj[def.key] = [];
    var arr = obj[def.key];
    var wrap = el("div", { class: "list img-grid" });
    function draw() {
      wrap.innerHTML = "";
      arr.forEach(function (v, i) {
        wrap.appendChild(el("div", { class: "img-cell" }, [
          imagePicker(v, function (nv) { if (nv) arr[i] = nv; else { arr.splice(i, 1); draw(); } changed(); }, def.ratio),
          rowTools(arr, i, draw)
        ]));
      });
      wrap.appendChild(el("button", { type: "button", class: "btn btn-add", text: "+ Add photo", onclick: function () {
        var input = el("input", { type: "file", accept: "image/*" });
        input.onchange = function () {
          if (!input.files[0]) return;
          upload(input.files[0]).then(function (url) { arr.push(url); changed(); draw(); }).catch(function (e) { toast(e.message, "err"); });
        };
        input.click();
      } }));
    }
    draw();
    return wrap;
  }

  // ---------------- version history ----------------
  function personName(email) {
    if (!email) return "";
    return email.split("@")[0].split(/[._]/).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
  }
  function when(iso) {
    if (!iso) return "";
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  }
  function historyBox() {
    var d = el("details", { class: "section history", open: !!state.historyOpen, "data-path": "_history" });
    d.addEventListener("toggle", function () {
      state.historyOpen = d.open;
      if (d.open) loadVersions();
    });
    d.appendChild(el("summary", {}, [el("span", { class: "sum-title", text: "Version history" }),
      el("span", { class: "history-cur", id: "history-cur", text: state.currentVersion ? "v" + state.currentVersion : "" })]));
    d.appendChild(el("div", { class: "details-body", id: "history-body" }, [el("p", { class: "hint", text: "Loading…" })]));
    if (state.versions) setTimeout(drawVersions, 0);
    return d;
  }
  // Same history tools for a newsletter and for Site settings.
  function versionUrls() {
    if (state.mode === "settings") {
      return { list: "/api/content?settingsVersions", one: function (n) { return "/api/content?settingsVersion=" + n; },
        restoreBody: function (n) { return { restoreSettingsVersion: n, session: state.session }; } };
    }
    var slug = state.slug;
    return { list: "/api/content?versions=" + encodeURIComponent(slug),
      one: function (n) { return "/api/content?version=" + encodeURIComponent(slug) + "&n=" + n; },
      restoreBody: function (n) { return { slug: slug, restoreVersion: n, session: state.session }; } };
  }
  function loadVersions() {
    if (state.mode === "edition" && !state.slug) { state.versions = []; drawVersions(); return Promise.resolve(); }
    var key = state.mode + ":" + state.slug;
    return api(versionUrls().list).then(function (list) {
      if (state.mode + ":" + state.slug !== key) return;
      state.versions = list;
      if (list.length) state.currentVersion = list[list.length - 1].n;
      drawVersions(); updateStatus();
    }).catch(function () {});
  }
  function drawVersions() {
    var body = $("history-body"), cur = $("history-cur");
    if (cur) cur.textContent = state.currentVersion ? "v" + state.currentVersion : "";
    if (!body) return;
    body.innerHTML = "";
    body.appendChild(el("p", { class: "hint", text: state.mode === "settings"
      ? "v1 is the original header, footer and settings, and is never changed. Each time they're changed (here or inside a newsletter), that becomes the next version. The website always uses the newest one."
      : "v1 is the original and is never changed. Each time the newsletter is opened and changed, that becomes the next version. The website always shows the newest one." }));
    var list = (state.versions || []).slice().reverse();
    if (!list.length) { body.appendChild(el("p", { class: "hint", text: "Versions appear here after the first save." })); return; }
    var ul = el("ul", { class: "version-list" });
    list.forEach(function (v) {
      var isCur = v.n === state.currentVersion;
      var tags = [];
      if (v.n === 1) tags.push(el("em", { class: "vtag orig", text: "Original" }));
      if (isCur) tags.push(el("em", { class: "vtag cur", text: "Current" }));
      if (v.note && v.note !== "Original") tags.push(el("em", { class: "vtag", text: v.note }));
      var viewing = state.previewing && state.previewing.n === v.n;
      ul.appendChild(el("li", { class: "version" + (viewing ? " viewing" : "") }, [
        el("div", { class: "vmain" }, [
          el("strong", { text: "v" + v.n }), " "
        ].concat(tags).concat([
          el("div", { class: "vmeta", text: [when(v.updated || v.at), personName(v.by)].filter(Boolean).join(" · ") }) ])),
        el("div", { class: "vbtns" }, [
          isCur ? null : el("button", { type: "button", class: "btn btn-small", text: viewing ? "Viewing" : "Preview", onclick: function () { previewVersion(v.n); } }),
          isCur ? null : el("button", { type: "button", class: "btn btn-small", text: "Restore", onclick: function () { restoreVersion(v.n); } })
        ])
      ]));
    });
    body.appendChild(ul);
  }
  function previewVersion(n) {
    api(versionUrls().one(n)).then(function (data) {
      state.previewing = { n: n, data: data };
      renderPreview(); drawVersions();
      if (window.matchMedia("(max-width: 1100px)").matches) {
        document.body.classList.add("show-preview");
        $("preview-toggle").textContent = "Back to editing";
      }
    }).catch(function (e) { toast(e.message, "err"); });
  }
  function stopPreview() { state.previewing = null; renderPreview(); drawVersions(); }
  function restoreVersion(n) {
    if (!confirm("Make v" + n + " the current version?\n\nIt becomes a new version on the website. Nothing is deleted. You can always go back.")) return;
    var slug = state.slug, mode = state.mode;
    flush().then(function () {
      newSession();
      return api("/api/content", { method: "PUT", headers: { "content-type": "application/json" },
        body: JSON.stringify(versionUrls().restoreBody(n)) });
    }).then(function (res) {
      toast("Restored v" + n + " as v" + res.version + ".", "ok");
      return (mode === "settings" ? openSettings() : openEdition(slug))
        .then(function () { state.historyOpen = true; refreshForm(); loadVersions(); });
    }).catch(function (e) { toast(e.message, "err"); });
  }

  // ---------------- screens ----------------
  // Finish saving, then go somewhere else.
  function flush() {
    clearTimeout(saveTimer);
    if (state.dirty) return save();
    return state.saving || Promise.resolve();
  }
  function leave(go) {
    flush().then(function () {
      if (state.dirty && !confirm("Your latest changes couldn't be saved. Leave anyway?")) return;
      go();
    });
  }

  function drawSidebar() {
    var list = $("edition-list");
    list.innerHTML = "";
    state.editions.forEach(function (e) {
      var active = state.mode === "edition" && state.slug === e.slug;
      list.appendChild(el("li", {}, [el("button", { type: "button", class: "side-item" + (active ? " active" : ""), onclick: function () {
        if (state.mode === "edition" && state.slug === e.slug) return;
        leave(function () { openEdition(e.slug); });
      } }, [el("span", { text: e.label }), e.published ? null : el("em", { class: "badge", text: "Draft" })])]));
    });
    $("settings-btn").classList.toggle("active", state.mode === "settings");
    var trash = state.trash || [];
    $("trash-wrap").hidden = !trash.length;
    var tl = $("trash-list");
    tl.innerHTML = "";
    trash.forEach(function (t) {
      tl.appendChild(el("li", { class: "trash-item" }, [
        el("span", { class: "trash-label", text: t.label }),
        el("button", { type: "button", class: "btn btn-small", text: "Restore", onclick: function () { restore(t); } })
      ]));
    });
  }

  function drawForm(title, schema, note) {
    var form = $("form");
    form.innerHTML = "";
    $("form-title").textContent = title;
    $("form-note").textContent = (note || "") + " Tip: click any part of the preview to jump to it.";
    state.schema = schema;
    state.retitlers = [];
    form.appendChild(historyBox());
    schema.forEach(function (def) { form.appendChild(field(def, state.data, def.key)); });
    $("delete-btn").hidden = !(state.mode === "edition" && state.slug);
    setDirty(state.dirty);
    renderPreview();
    $("editor-main").scrollTop = 0;
  }

  function loadSettings() {
    return api("/api/content?settings").then(function (s) {
      if (!s.theme) s.theme = {};
      if (!s.fonts) s.fonts = {};
      state.settings = s;
      state.settingsSaved = JSON.stringify(s);
    });
  }

  function openEdition(slug) {
    return loadSettings().then(function () { return api("/api/content?edition=" + encodeURIComponent(slug)); }).then(function (ed) {
      state.mode = "edition"; state.slug = slug; state.data = prepareEdition(ed); state.open = {};
      state.lastSaved = null; state.needsName = false; state.saveError = null;
      state.currentVersion = ed.version || 1; state.versions = null; state.previewing = null;
      state.editionSaved = JSON.stringify(state.data);
      newSession();
      loadVersions();
      setDirty(false);
      drawSidebar();
      drawForm(ed.edition_label || slug, S.edition, "Open a section below to change it. The preview updates as you type.");
    }).catch(function (e) { toast(e.message, "err"); });
  }

  function openSettings() {
    return api("/api/content?settings").then(function (s) {
      state.mode = "settings"; state.slug = null; state.data = s; state.open = {};
      if (!s.theme) s.theme = {};
      if (!s.fonts) s.fonts = {};
      var latest = state.editions[0];
      var p = latest ? api("/api/content?edition=" + latest.slug) : Promise.resolve({});
      return p.then(function (ed) {
        state.previewEdition = ed;
        state.previewing = null;
        state.currentVersion = s.version || 1; state.versions = null;
        newSession();
        loadVersions();
        state.lastSaved = null; state.needsName = false; state.saveError = null;
        setDirty(false);
        drawSidebar();
        drawForm("Site settings", S.settings, "These appear on every newsletter: header, footer, your photo and title.");
      });
    }).catch(function (e) { toast(e.message, "err"); });
  }

  function startNextEdition() { leave(startNextEditionNow); }
  function startNextEditionNow() {
    // Copy the newest edition that's on the website and move it on two months.
    var latest = state.editions.filter(function (e) { return e.published; })[0] || state.editions[0];
    var nextDate = (function () {
      var d = new Date(((latest && latest.date) || new Date().toISOString()).slice(0, 7) + "-15T12:00:00");
      d.setMonth(d.getMonth() + 2);
      return d.toISOString().slice(0, 7) + "-01";
    })();
    var existing = state.editions.filter(function (e) { return (e.date || "").slice(0, 7) === nextDate.slice(0, 7); })[0];
    if (existing) {
      toast("“" + existing.label + "” is already started. Opening it.");
      openEdition(existing.slug);
      return;
    }
    var base = loadSettings().then(function () { return latest ? api("/api/content?edition=" + latest.slug) : {}; });
    base.then(function (ed) {
      var copy = clone(ed) || {};
      delete copy.updated_by; delete copy.updated_at;
      copy.date = nextDate;
      copy.edition_label = editionLabel(copy.date) + " Edition";
      copy.published = false;
      delete copy.version;
      state.mode = "edition"; state.slug = null; state.data = prepareEdition(copy); state.open = { message: true };
      state.lastSaved = null; state.needsName = false; state.saveError = null;
      state.currentVersion = null; state.versions = []; state.previewing = null;
      state.editionSaved = null;
      newSession();
      drawSidebar();
      drawForm("New: " + copy.edition_label, S.edition,
        "This is a copy of the last edition, saved as a draft that employees can't see. Change what's new; it saves as you go. Tick “Show on website” when it's ready.");
      changed();
    }).catch(function (e) { toast(e.message, "err"); });
  }

  function put(body) {
    return api("/api/content", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  }

  function save() {
    clearTimeout(saveTimer);
    if (state.saving) { state.saveAgain = true; return state.saving; }
    if (!state.dirty) return Promise.resolve();

    var version = state.version, mode = state.mode, req, refreshList = false;
    if (!state.session || (state.sessionLast && Date.now() - state.sessionLast > SESSION_IDLE)) newSession();
    var prevVersion = state.currentVersion;
    if (mode === "settings") {
      req = put({ settings: state.data, session: state.session }).then(function (res) {
        state.sessionLast = Date.now();
        state.currentVersion = res.version;
        state.data.version = res.version;
        state.settings = clone(state.data); state.settingsSaved = JSON.stringify(state.settings);
        if (res.version !== prevVersion || state.historyOpen) loadVersions();
      });
    } else {
      if (!String(state.data.edition_label || "").trim()) { state.needsName = true; updateStatus(); return Promise.resolve(); }
      state.needsName = false;
      var slug = state.slug;
      if (!slug) {
        var baseSlug = (((state.data.date || "").slice(0, 7) || "edition") + "-" + slugify(state.data.edition_label.replace(/edition/i, ""))).replace(/-+$/, "");
        slug = baseSlug;
        var n = 2;
        while (state.editions.some(function (e) { return e.slug === slug; })) slug = baseSlug + "-" + n++;
      }
      var known = state.editions.filter(function (e) { return e.slug === slug; })[0];
      refreshList = !known || known.label !== state.data.edition_label || known.date !== state.data.date ||
        known.published !== (state.data.published !== false);
      var editionSnap = JSON.stringify(state.data);
      var editionChanged = !state.slug || editionSnap !== state.editionSaved;
      var editionReq = editionChanged
        ? put({ slug: slug, edition: JSON.parse(editionSnap), session: state.session })
        : Promise.resolve(null);
      req = editionReq.then(function (res) {
        state.slug = slug;
        state.sessionLast = Date.now();
        if (res) {
          state.editionSaved = editionSnap;
          state.currentVersion = res.version;
          if (res.version !== prevVersion || state.historyOpen) loadVersions();
        }
        $("delete-btn").hidden = false;
      }).then(function () { if (refreshList) return loadIndex(); });
    }

    state.saving = req.then(function () {
      state.saveError = null;
      state.lastSaved = new Date();
      if (state.version === version) state.dirty = false;
      if (mode === "edition") $("form-title").textContent = state.data.edition_label;
      drawSidebar();
    }).catch(function (e) {
      state.saveError = e.message;
      scheduleSave(5000);
    }).then(function () {
      state.saving = null;
      updateStatus();
      if (state.saveAgain || (state.dirty && !state.saveError)) { state.saveAgain = false; return save(); }
    });
    updateStatus();
    return state.saving;
  }

  function del() {
    if (!state.slug) return;
    if (!confirm("Delete “" + (state.data.edition_label || state.slug) + "”?\n\nYou can bring it back from “Recently deleted” in the left-hand list.")) return;
    clearTimeout(saveTimer);
    var slug = state.slug;
    (state.saving || Promise.resolve())
      .then(function () {
        setDirty(false);
        return api("/api/content?edition=" + encodeURIComponent(slug), { method: "DELETE" });
      })
      .then(function () {
        toast("Deleted. To undo, click Restore under “Recently deleted”.");
        return loadIndex().then(function () {
          if (state.editions[0]) openEdition(state.editions[0].slug); else openSettings();
        });
      })
      .catch(function (e) { toast(e.message, "err"); });
  }

  function loadIndex() {
    return Promise.all([api("/api/content?index&all=1"), api("/api/content?trash").catch(function () { return []; })])
      .then(function (r) { state.editions = r[0]; state.trash = r[1]; drawSidebar(); });
  }

  function restore(item) {
    leave(function () {
      api("/api/content", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ restore: item.slug }) })
        .then(function () { return loadIndex(); })
        .then(function () {
          toast("Restored “" + item.label + "”.", "ok");
          return openEdition(item.slug);
        })
        .catch(function (e) { toast(e.message, "err"); });
    });
  }

  // Click any part of the preview to jump to its fields.
  function openPath(path) {
    if (path === "_basics") {
      if (state.mode !== "edition") return;
      $("editor-main").scrollTo({ top: 0, behavior: "smooth" });
      var f = $("f-edition-label"); if (f) f.focus();
      return;
    }
    if (state.mode === "settings") {
      if (path.indexOf("_shared.") !== 0) { toast("That part is edited inside each newsletter. Pick one on the left."); return; }
      path = path.slice("_shared.".length);
    }
    var parts = path.split("."), acc = [];
    parts.forEach(function (p) { acc.push(p); state.open[acc.join(".")] = true; });
    refreshForm();
    var target = document.querySelector('#form details[data-path="' + path + '"]');
    if (!target) return;
    document.body.classList.remove("show-preview");
    $("preview-toggle").textContent = "Show preview";
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    target.classList.add("flash");
    setTimeout(function () { target.classList.remove("flash"); }, 1600);
  }
  $("preview-inner").addEventListener("click", function (e) {
    var hit = e.target.closest("[data-edit]");
    if (hit) { e.preventDefault(); openPath(hit.getAttribute("data-edit")); }
  });

  // Keep list headings (and layout names of renamed boxes) up to date.
  function retitleAll() { (state.retitlers || []).forEach(function (f) { f(); }); }
  $("form").addEventListener("input", retitleAll);
  $("form").addEventListener("change", retitleAll);

  // ---------------- start ----------------
  $("delete-btn").addEventListener("click", del);
  $("preview-back").addEventListener("click", stopPreview);
  $("new-btn").addEventListener("click", startNextEdition);
  $("settings-btn").addEventListener("click", function () { leave(openSettings); });
  $("preview-toggle").addEventListener("click", function () {
    document.body.classList.toggle("show-preview");
    $("preview-toggle").textContent = document.body.classList.contains("show-preview") ? "Back to editing" : "Show preview";
    fitPreview();
  });
  $("signout-btn").addEventListener("click", function () { leave(signOut); });
  function signOut() {
    fetch("/api/session", { method: "DELETE", credentials: "same-origin" }).finally(function () {
      try { localStorage.removeItem("nl-newsletter-auth"); } catch (e) {}
      location.href = "/login.html";
    });
  }
  document.addEventListener("keydown", function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); flush(); }
  });
  window.addEventListener("beforeunload", function (e) {
    if (state.dirty || state.saving) { flush(); e.preventDefault(); e.returnValue = ""; }
  });
  // Save right away when switching to another tab or app.
  document.addEventListener("visibilitychange", function () { if (document.hidden && state.dirty) flush(); });

  Promise.all([api("/api/session"), api("/api/content?settings"), loadIndex()])
    .then(function (r) {
      $("who").textContent = r[0].email;
      if (!r[1].theme) r[1].theme = {};
      if (!r[1].fonts) r[1].fonts = {};
      state.settings = r[1];
      state.settingsSaved = JSON.stringify(r[1]);
      $("loading").hidden = true;
      if (state.editions[0]) return openEdition(state.editions[0].slug);
      return openSettings();
    })
    .catch(function (e) { $("loading").textContent = e.message; });
})();
