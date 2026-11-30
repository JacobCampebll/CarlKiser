// Live preview in the editor: shows the newsletter exactly as it will look.
(function () {
  "use strict";
  CMS.registerPreviewStyle("https://fonts.googleapis.com/css2?family=Kaushan+Script&family=Oswald:wght@400;500;600;700&family=Source+Sans+3:ital,wght@0,400;0,600;0,700;1,400&display=swap");
  CMS.registerPreviewStyle("/css/newsletter.css");

  var settingsCache = null;
  var settingsPromise = fetch("/content/settings.json", { cache: "no-cache" })
    .then(function (r) { return r.json(); })
    .then(function (s) { settingsCache = s; return s; })
    .catch(function () { settingsCache = {}; return {}; });

  function assetFn(getAsset) {
    return function (p) {
      try { var a = getAsset(p); return a ? a.toString() : p; } catch (e) { return p; }
    };
  }

  var EditionPreview = createClass({
    getInitialState: function () { return { settings: settingsCache }; },
    componentDidMount: function () {
      var self = this;
      if (!settingsCache) settingsPromise.then(function (s) { self.setState({ settings: s }); });
    },
    render: function () {
      var data = this.props.entry.get("data").toJS();
      var html = window.NL_render(this.state.settings || {}, data, { asset: assetFn(this.props.getAsset) });
      return h("div", { style: { background: "#e9ecf1", padding: "12px" }, dangerouslySetInnerHTML: { __html: html } });
    }
  });

  var SettingsPreview = createClass({
    getInitialState: function () { return { edition: null }; },
    componentDidMount: function () {
      var self = this;
      fetch("/content/editions-index.json", { cache: "no-cache" })
        .then(function (r) { return r.json(); })
        .then(function (list) { return list.length ? fetch("/content/editions/" + list[0].slug + ".json").then(function (r) { return r.json(); }) : {}; })
        .then(function (ed) { self.setState({ edition: ed }); })
        .catch(function () { self.setState({ edition: {} }); });
    },
    render: function () {
      var data = this.props.entry.get("data").toJS();
      var html = window.NL_render(data, this.state.edition || {}, { asset: assetFn(this.props.getAsset) });
      return h("div", { style: { background: "#e9ecf1", padding: "12px" }, dangerouslySetInnerHTML: { __html: html } });
    }
  });

  CMS.registerPreviewTemplate("editions", EditionPreview);
  CMS.registerPreviewTemplate("general", SettingsPreview);
})();
