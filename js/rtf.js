(function (root) {
  const CP1252 = {
    0x80: "\u20AC",
    0x82: "\u201A",
    0x83: "\u0192",
    0x84: "\u201E",
    0x85: "\u2026",
    0x86: "\u2020",
    0x87: "\u2021",
    0x88: "\u02C6",
    0x89: "\u2030",
    0x8A: "\u0160",
    0x8B: "\u2039",
    0x8C: "\u0152",
    0x8E: "\u017D",
    0x91: "\u2018",
    0x92: "\u2019",
    0x93: "\u201C",
    0x94: "\u201D",
    0x95: "\u2022",
    0x96: "\u2013",
    0x97: "\u2014",
    0x98: "\u02DC",
    0x99: "\u2122",
    0x9A: "\u0161",
    0x9B: "\u203A",
    0x9C: "\u0153",
    0x9E: "\u017E",
    0x9F: "\u0178",
  };

  const SKIP_DEST = new Set([
    "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "datastore",
    "themedata", "xmlnstbl", "filetbl", "listtable", "listoverridetable", "revtbl",
    "rsidtbl", "generator", "pgdsctbl", "latentstyles", "colorschememapping",
    "background", "shp", "shpinst", "sp", "sn", "sv", "blipuid", "nonshppict",
    "header", "footer", "headerl", "headerr", "headerf", "footerl", "footerr",
    "footerf", "stylesheet", "operator", "falt", "title", "subject", "author",
    "manager", "company", "doccomm", "comment", "creatim", "revtim", "printim",
    "buptim", "keywords",
  ]);

  function from1252(code) {
    if (CP1252[code]) return CP1252[code];
    return String.fromCharCode(code);
  }

  function rtfToText(input) {
    const rtf = String(input || "").replace(/^\uFEFF/, "");
    if (!rtf.includes("\\rtf")) return "";
    const stack = [{ ign: false, uc: 1, skip: 0 }];
    let out = "";
    let i = 0;
    const len = rtf.length;

    function curr() {
      return stack[stack.length - 1];
    }

    function emit(ch) {
      const group = curr();
      if (group.skip > 0) {
        group.skip -= 1;
        return;
      }
      if (!group.ign) out += ch;
    }

    while (i < len) {
      const c = rtf[i];
      if (c === "{") {
        const parent = curr();
        stack.push({ ign: parent.ign, uc: parent.uc, skip: 0 });
        i += 1;
        continue;
      }
      if (c === "}") {
        if (stack.length > 1) stack.pop();
        i += 1;
        continue;
      }
      if (c === "\\") {
        i += 1;
        if (i >= len) break;
        const n = rtf[i];
        if (n === "\\") { emit("\\"); i += 1; continue; }
        if (n === "{") { emit("{"); i += 1; continue; }
        if (n === "}") { emit("}"); i += 1; continue; }
        if (n === "\n" || n === "\r") { i += 1; continue; }
        if (n === "~") { emit("\u00A0"); i += 1; continue; }
        if (n === "_") { emit("\u2011"); i += 1; continue; }
        if (n === "-") { i += 1; continue; }
        if (n === "*") { curr().ign = true; i += 1; continue; }
        if (n === "'") {
          const hex = rtf.slice(i + 1, i + 3);
          i += 3;
          const code = parseInt(hex, 16);
          if (!Number.isNaN(code)) emit(from1252(code));
          continue;
        }
        if (n === "u" && i + 1 < len && /[-\d]/.test(rtf[i + 1])) {
          i += 1;
          let sign = 1;
          if (rtf[i] === "-") { sign = -1; i += 1; }
          let num = "";
          while (i < len && /\d/.test(rtf[i])) { num += rtf[i]; i += 1; }
          if (rtf[i] === " ") i += 1;
          let code = sign * parseInt(num, 10);
          if (code < 0) code += 65536;
          const group = curr();
          if (group.skip > 0) group.skip -= 1;
          else if (!group.ign && Number.isFinite(code)) out += String.fromCharCode(code);
          group.skip = group.uc;
          continue;
        }
        let word = "";
        while (i < len && /[a-zA-Z]/.test(rtf[i])) { word += rtf[i]; i += 1; }
        let arg = null;
        if (i < len && (rtf[i] === "-" || /\d/.test(rtf[i]))) {
          let raw = "";
          if (rtf[i] === "-") { raw = "-"; i += 1; }
          while (i < len && /\d/.test(rtf[i])) { raw += rtf[i]; i += 1; }
          if (raw && raw !== "-") arg = parseInt(raw, 10);
        }
        if (rtf[i] === " ") i += 1;
        const group = curr();
        if (word === "uc" && arg != null) { group.uc = Math.max(0, Math.min(16, arg)); continue; }
        if (word === "bin" && arg != null && arg > 0) { i += arg; continue; }
        if (word === "par" || word === "line" || word === "row") { if (!group.ign) out += "\n"; continue; }
        if (word === "cell" || word === "nestcell") { emit(" "); continue; }
        if (word === "tab") { emit("\t"); continue; }
        if (word === "emdash") { emit("\u2014"); continue; }
        if (word === "endash") { emit("\u2013"); continue; }
        if (word === "lquote") { emit("\u2018"); continue; }
        if (word === "rquote") { emit("\u2019"); continue; }
        if (word === "ldblquote") { emit("\u201C"); continue; }
        if (word === "rdblquote") { emit("\u201D"); continue; }
        if (word === "bullet") { emit("\u2022"); continue; }
        if (SKIP_DEST.has(word)) group.ign = true;
        continue;
      }
      if (c === "\r" || c === "\n") { i += 1; continue; }
      emit(c);
      i += 1;
    }

    return out.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  const api = { rtfToText: rtfToText };
  root.OWR = Object.assign(root.OWR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
