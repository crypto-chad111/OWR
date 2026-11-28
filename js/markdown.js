(function (root) {
  const OWR = root.OWR || (root.OWR = {});

  function markdownToText(md) {
    let s = String(md || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const saved = [];
    function hold(literal) {
      const token = "\u0000OW" + saved.length + "\u0000";
      saved.push(literal);
      return token;
    }
    s = s.replace(/```[^\n]*\n([\s\S]*?)```/g, function (_, code) { return hold(code); });
    s = s.replace(/~~~[^\n]*\n([\s\S]*?)~~~/g, function (_, code) { return hold(code); });
    s = s.replace(/`([^`]+)`/g, function (_, code) { return hold(code); });
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
    s = s.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
    s = s.replace(/\[([^\]]+)\]\[[^\]]*\]/g, "$1");
    s = s.replace(/^#{1,6}[ \t]+/gm, "");
    s = s.replace(/^>[ \t]?/gm, "");
    s = s.replace(/^[ \t]*[-+*][ \t]+/gm, "");
    s = s.replace(/^[ \t]*\d+\.[ \t]+/gm, "");
    s = s.replace(/^(?:[-*_]\s*){3,}$/gm, "");
    s = s.replace(/(\*\*|__)([\s\S]*?)\1/g, "$2");
    s = s.replace(/(\*|_)([\s\S]*?)\1/g, "$2");
    s = s.replace(/~~([\s\S]*?)~~/g, "$1");
    if (typeof OWR.htmlToText === "function") s = OWR.htmlToText(s);
    s = s.replace(/\u0000OW(\d+)\u0000/g, function (_, index) {
      const code = saved[Number(index)] || "";
      return typeof OWR.decodeHtmlEntities === "function" ? OWR.decodeHtmlEntities(code) : code;
    });
    return s.trim();
  }

  const api = { markdownToText: markdownToText };
  Object.assign(OWR, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
