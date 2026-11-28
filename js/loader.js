(function (root) {
  function createImportGate() {
    let token = 0;
    return {
      start: function () {
        token += 1;
        return token;
      },
      invalidate: function () {
        token += 1;
        return token;
      },
      isCurrent: function (id) {
        return id === token;
      },
    };
  }

  function loadScript(doc, src) {
    return new Promise(function (resolve, reject) {
      const abs = new URL(src, doc.baseURI || "http://localhost/").href;
      let existing = doc.querySelector('script[data-owr="' + src + '"]');
      if (existing && existing.dataset.ready === "1") {
        resolve();
        return;
      }
      if (existing && existing.dataset.failed === "1") {
        existing.remove();
        existing = null;
      }
      const script = existing || doc.createElement("script");
      function done() {
        script.dataset.ready = "1";
        delete script.dataset.failed;
        resolve();
      }
      function fail() {
        script.dataset.failed = "1";
        reject(new Error("Could not load a reader library."));
      }
      script.addEventListener("load", done, { once: true });
      script.addEventListener("error", fail, { once: true });
      if (!existing) {
        script.src = abs;
        script.async = false;
        script.dataset.owr = src;
        (doc.head || doc.documentElement).appendChild(script);
      }
    });
  }

  const api = { createImportGate: createImportGate, loadScript: loadScript };
  root.OWR = Object.assign(root.OWR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
