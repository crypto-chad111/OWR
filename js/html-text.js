(function (root) {
  const OWR = root.OWR || (root.OWR = {});
  const XML_NAMED = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: "\"",
    apos: "'",
  };

  function decodeNumeric(body) {
    const hex = body.charAt(1) === "x" || body.charAt(1) === "X";
    const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10FFFF) return null;
    try { return String.fromCodePoint(code); } catch (err) { return null; }
  }

  function decodeXmlEntities(text) {
    return String(text).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, function (all, body) {
      if (body.charAt(0) === "#") {
        const decoded = decodeNumeric(body);
        return decoded == null ? all : decoded;
      }
      return Object.prototype.hasOwnProperty.call(XML_NAMED, body) ? XML_NAMED[body] : all;
    });
  }

  function decodeHtmlEntities(text) {
    const named = OWR.HTML_ENTITIES || {};
    return String(text).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, function (all, body) {
      if (body.charAt(0) === "#") {
        const decoded = decodeNumeric(body);
        return decoded == null ? all : decoded;
      }
      if (Object.prototype.hasOwnProperty.call(named, body)) return named[body];
      if (Object.prototype.hasOwnProperty.call(XML_NAMED, body)) return XML_NAMED[body];
      return all;
    });
  }

  function htmlToText(html) {
    let s = String(html || "");
    s = s.replace(/<head\b[^>]*>[\s\S]*?<\/head>/gi, "");
    s = s.replace(/<script\b[^>]*>[\s\S]*?(?:<\/script>|$)/gi, "");
    s = s.replace(/<style\b[^>]*>[\s\S]*?(?:<\/style>|$)/gi, "");
    s = s.replace(/<noscript\b[^>]*>[\s\S]*?(?:<\/noscript>|$)/gi, "");
    s = s.replace(/<!--[\s\S]*?-->/g, "");
    s = s.replace(/<br\s*\/?>/gi, "\n");
    s = s.replace(/<\/(p|div|h[1-6]|li|tr|blockquote|section|article|header|footer|pre|table|ul|ol)>/gi, "\n");
    s = s.replace(/<li\b[^>]*>/gi, "\n");
    s = s.replace(/<[^>]+>/g, "");
    s = decodeHtmlEntities(s);
    s = s.replace(/\u00a0/g, " ");
    s = s.replace(/[ \t]+\n/g, "\n").replace(/\n[ \t]+/g, "\n");
    s = s.replace(/[ \t]{2,}/g, " ");
    s = s.replace(/\n{3,}/g, "\n\n");
    return s.trim();
  }

  const api = {
    htmlToText: htmlToText,
    decodeEntities: decodeXmlEntities,
    decodeXmlEntities: decodeXmlEntities,
    decodeHtmlEntities: decodeHtmlEntities,
  };
  Object.assign(OWR, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
