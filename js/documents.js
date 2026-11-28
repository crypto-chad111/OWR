(function (root) {
  const OWR = root.OWR || (root.OWR = {});

  const MSG = {
    unsupported: "This file type is not supported. Use txt, md, pdf, docx, odt, rtf, html, or epub.",
    doc: "Older Word .doc files are not supported. Save the document as docx and try again.",
    empty: "That file looks empty.",
    pdfNoText: "This PDF has no selectable text. It looks like a scanned or image only file.",
    pdfPassword: "This PDF is password protected, so OWR cannot open it.",
    pdfFail: "Could not read that PDF.",
    epubProtected: "This EPUB has no readable text. It may be protected.",
    epubEmpty: "This EPUB has no readable text.",
    odtEmpty: "This document has no readable text.",
    odtOther: "This OpenDocument file is not a text document. OWR reads odt text files.",
    docxFail: "Could not read that Word document.",
    generic: "Could not read that file.",
  };

  const BY_EXT = {
    txt: "text",
    text: "text",
    md: "md",
    markdown: "md",
    pdf: "pdf",
    docx: "docx",
    odt: "odt",
    rtf: "rtf",
    html: "html",
    htm: "html",
    xhtml: "html",
    epub: "epub",
    doc: "doc",
  };

  function ReadError(message, code) {
    const err = new Error(message);
    err.name = "ReadError";
    err.code = code || "READ_ERROR";
    return err;
  }

  function extensionOf(name) {
    const base = String(name || "").trim().split(/[/\\]/).pop();
    const match = /\.([a-z0-9]+)$/i.exec(base);
    return match ? match[1].toLowerCase() : "";
  }

  function startsWithAscii(bytes, text) {
    if (bytes.length < text.length) return false;
    for (let i = 0; i < text.length; i++) {
      if (bytes[i] !== text.charCodeAt(i)) return false;
    }
    return true;
  }

  function looksBinary(bytes) {
    const n = Math.min(bytes.length, 8000);
    let odd = 0;
    for (let i = 0; i < n; i++) {
      if (bytes[i] === 0) return true;
    }
    for (let i = 0; i < n; i++) {
      const b = bytes[i];
      if (b < 9 || (b > 13 && b < 32)) odd += 1;
    }
    return n > 0 && odd / n > 0.1;
  }

  function decodeText(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (data.length >= 2 && data[0] === 0xFF && data[1] === 0xFE) {
      return new TextDecoder("utf-16le").decode(data);
    }
    if (data.length >= 2 && data[0] === 0xFE && data[1] === 0xFF) {
      return new TextDecoder("utf-16be").decode(data);
    }
    let start = 0;
    if (data.length >= 3 && data[0] === 0xEF && data[1] === 0xBB && data[2] === 0xBF) start = 3;
    return new TextDecoder("utf-8").decode(start ? data.subarray(start) : data);
  }

  function tidy(text) {
    return String(text || "")
      .replace(/\u0000/g, "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/[ \t]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function detectKind(name, bytes) {
    const ext = extensionOf(name);
    if (BY_EXT[ext]) return BY_EXT[ext];
    if (startsWithAscii(bytes, "%PDF")) return "pdf";
    if (bytes.length >= 4 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0) {
      return "doc";
    }
    if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4B) return "zip";
    const head = decodeText(bytes.subarray(0, Math.min(bytes.length, 600)))
      .replace(/^\uFEFF/, "")
      .trimStart()
      .slice(0, 400)
      .toLowerCase();
    if (head.startsWith("{\\rtf")) return "rtf";
    if (head.startsWith("<!doctype html") || head.startsWith("<html") || /<html[\s>]/.test(head)) return "html";
    if (!bytes.length) return "empty";
    if (!looksBinary(bytes)) return "text";
    return "unknown";
  }

  function zipEntry(zip, path) {
    const direct = zip.file(path);
    if (direct && !direct.dir) return direct;
    const want = path.toLowerCase();
    const found = Object.keys(zip.files).find(function (name) {
      return name.toLowerCase() === want && !zip.files[name].dir;
    });
    return found ? zip.file(found) : null;
  }

  async function detectZipKind(bytes, JSZip) {
    let zip;
    try {
      zip = await JSZip.loadAsync(bytes);
    } catch (err) {
      return "unknown";
    }
    const names = Object.keys(zip.files);
    const lower = names.map(function (name) { return name.toLowerCase(); });
    if (lower.indexOf("word/document.xml") !== -1) return "docx";
    if (lower.indexOf("meta-inf/container.xml") !== -1) return "epub";
    if (lower.indexOf("content.xml") !== -1) {
      const mt = zipEntry(zip, "mimetype");
      if (mt) {
        const text = String(await mt.async("string"));
        if (text.indexOf("opendocument.text") !== -1) return "odt";
        if (text.indexOf("opendocument") !== -1) return "odt-other";
      }
      return "odt";
    }
    return "unknown";
  }

  function attr(tag, name) {
    const re = new RegExp("\\b" + name + "\\s*=\\s*([\"'])([\\s\\S]*?)\\1", "i");
    const match = tag.match(re);
    return match ? OWR.decodeEntities(match[2]) : "";
  }

  function dirname(path) {
    const i = path.lastIndexOf("/");
    return i === -1 ? "" : path.slice(0, i + 1);
  }

  function joinPath(base, rel) {
    const raw = String(rel || "").replace(/\\/g, "/");
    if (!raw) return base;
    const start = raw.charAt(0) === "/" ? raw.slice(1) : base + raw;
    const parts = start.split("/");
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (!part || part === ".") continue;
      if (part === "..") out.pop();
      else {
        try { out.push(decodeURIComponent(part)); }
        catch (err) { out.push(part); }
      }
    }
    return out.join("/");
  }

  function pdfFontSize(item) {
    const t = item && item.transform;
    if (!t) return 0;
    const height = Math.hypot(t[2], t[3]);
    if (height) return height;
    return Math.abs(t[0]) || 0;
  }

  function joinPdfTextItems(items) {
    let text = "";
    let prev = null;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item || typeof item.str !== "string" || item.str === "") continue;
      if (prev) {
        const size = pdfFontSize(item) || pdfFontSize(prev) || 1;
        const sameLine = prev.transform && item.transform
          ? Math.abs(item.transform[5] - prev.transform[5]) < size * 0.5
          : !prev.hasEOL;
        if (!sameLine || prev.hasEOL) {
          if (text && !/\n$/.test(text)) text += "\n";
        } else if (!/\s$/.test(text) && !/^\s/.test(item.str)) {
          const width = prev.width;
          if (prev.transform && item.transform && typeof width === "number" && width > 0) {
            const gap = item.transform[4] - (prev.transform[4] + width);
            if (gap > size * 0.15) text += " ";
          }
        }
      }
      text += item.str;
      prev = item;
    }
    return text;
  }

  async function pdfText(bytes, libs) {
    if (!libs.pdfjsLib || typeof libs.pdfjsLib.getDocument !== "function") {
      throw ReadError("Could not start the PDF reader.", "NEED_PDF");
    }
    const pdfjsLib = libs.pdfjsLib;
    let pdf = null;
    try {
      const task = pdfjsLib.getDocument({
        data: bytes,
        isEvalSupported: false,
        disableFontFace: true,
        useSystemFonts: false,
        verbosity: 0,
      });
      pdf = await task.promise;
      const parts = [];
      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent();
        const pageText = tidy(joinPdfTextItems(content.items || []));
        if (pageText) parts.push(pageText);
      }
      const text = tidy(parts.join("\n\n"));
      if (!text) throw ReadError(MSG.pdfNoText, "PDF_NO_TEXT");
      return text;
    } catch (err) {
      if (err && err.name === "ReadError") throw err;
      const name = err && err.name;
      const message = err && err.message ? String(err.message) : "";
      if (name === "PasswordException" || /password/i.test(message)) {
        throw ReadError(MSG.pdfPassword, "PDF_PASSWORD");
      }
      throw ReadError(MSG.pdfFail, "PDF_FAIL");
    } finally {
      if (pdf && typeof pdf.destroy === "function") {
        try { await pdf.destroy(); } catch (err) { /* ignore */ }
      }
    }
  }

  async function docxText(bytes, libs) {
    if (!libs.mammoth || typeof libs.mammoth.extractRawText !== "function") {
      throw ReadError("Could not start the Word reader.", "NEED_DOCX");
    }
    try {
      const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      const input = { arrayBuffer: arrayBuffer };
      if (typeof Buffer !== "undefined") input.buffer = Buffer.from(bytes);
      const result = await libs.mammoth.extractRawText(input);
      const text = tidy(result && result.value);
      if (!text) throw ReadError(MSG.empty, "EMPTY");
      return text;
    } catch (err) {
      if (err && err.name === "ReadError") throw err;
      throw ReadError(MSG.docxFail, "DOCX_FAIL");
    }
  }

  async function odtText(bytes, libs) {
    if (!libs.JSZip) throw ReadError("Could not open that archive.", "NEED_ZIP");
    let zip;
    try {
      zip = await libs.JSZip.loadAsync(bytes);
    } catch (err) {
      throw ReadError(MSG.generic, "ODT_FAIL");
    }
    const mt = zipEntry(zip, "mimetype");
    if (mt) {
      const kind = String(await mt.async("string"));
      if (kind.indexOf("opendocument") !== -1 && kind.indexOf("opendocument.text") === -1) {
        throw ReadError(MSG.odtOther, "ODT_OTHER");
      }
    }
    const content = zipEntry(zip, "content.xml");
    if (!content) throw ReadError(MSG.odtEmpty, "ODT_EMPTY");
    let xml = String(await content.async("string"));
    const body = xml.match(/<office:body\b[\s\S]*<\/office:body>/);
    if (body) xml = body[0];
    xml = xml.replace(/<text:line-break\b[^>]*\/>/g, "\n");
    xml = xml.replace(/<text:tab\b[^>]*\/>/g, "\t");
    xml = xml.replace(/<text:s\b[^>]*\/>/g, function (tag) {
      const count = tag.match(/\bc\s*=\s*["'](\d+)["']/);
      const n = count ? Math.min(40, parseInt(count[1], 10) || 1) : 1;
      return new Array(n + 1).join(" ");
    });
    xml = xml.replace(/<\/text:[ph]>/g, "\n");
    xml = xml.replace(/<[^>]+>/g, "");
    const text = tidy(OWR.decodeEntities(xml));
    if (!text) throw ReadError(MSG.odtEmpty, "ODT_EMPTY");
    return text;
  }

  async function epubText(bytes, libs) {
    if (!libs.JSZip) throw ReadError("Could not open that archive.", "NEED_ZIP");
    let zip;
    try {
      zip = await libs.JSZip.loadAsync(bytes);
    } catch (err) {
      throw ReadError(MSG.generic, "EPUB_FAIL");
    }
    const encrypted = !!zipEntry(zip, "META-INF/encryption.xml");
    const container = zipEntry(zip, "META-INF/container.xml");
    if (!container) {
      throw ReadError(encrypted ? MSG.epubProtected : MSG.epubEmpty, "EPUB_EMPTY");
    }
    const containerXml = String(await container.async("string"));
    const rootMatch = containerXml.match(/<rootfile\b[^>]*>/i);
    const opfPath = rootMatch ? attr(rootMatch[0], "full-path") : "";
    if (!opfPath) throw ReadError(encrypted ? MSG.epubProtected : MSG.epubEmpty, "EPUB_EMPTY");
    const opfFile = zipEntry(zip, opfPath);
    if (!opfFile) throw ReadError(encrypted ? MSG.epubProtected : MSG.epubEmpty, "EPUB_EMPTY");
    const opf = String(await opfFile.async("string"));
    const base = dirname(opfPath);
    const manifest = {};
    const itemTags = opf.match(/<item\b[^>]*>/gi) || [];
    for (let i = 0; i < itemTags.length; i++) {
      const id = attr(itemTags[i], "id");
      const href = attr(itemTags[i], "href");
      if (id && href) manifest[id] = href;
    }
    const spine = [];
    const refs = opf.match(/<itemref\b[^>]*>/gi) || [];
    for (let i = 0; i < refs.length; i++) {
      const idref = attr(refs[i], "idref");
      if (idref && manifest[idref]) spine.push(manifest[idref]);
    }
    const hrefs = spine.length ? spine : Object.keys(manifest).map(function (id) { return manifest[id]; });
    const parts = [];
    for (let i = 0; i < hrefs.length; i++) {
      const href = hrefs[i].split("#")[0];
      if (!href) continue;
      if (!/\.(x?html?|xml|htm)$/i.test(href) && spine.length === 0) continue;
      const entry = zipEntry(zip, joinPath(base, href));
      if (!entry) continue;
      const raw = String(await entry.async("string"));
      const text = OWR.htmlToText(raw);
      if (text) parts.push(text);
    }
    const text = tidy(parts.join("\n\n"));
    if (!text) throw ReadError(encrypted ? MSG.epubProtected : MSG.epubEmpty, "EPUB_EMPTY");
    return text;
  }

  async function readKind(kind, bytes, libs) {
    if (kind === "empty" || !bytes.length) throw ReadError(MSG.empty, "EMPTY");
    if (kind === "doc") throw ReadError(MSG.doc, "DOC");
    if (kind === "unknown" || kind === "odt-other") {
      throw ReadError(kind === "odt-other" ? MSG.odtOther : MSG.unsupported, kind === "odt-other" ? "ODT_OTHER" : "UNSUPPORTED");
    }
    if (kind === "pdf") return pdfText(bytes, libs);
    if (kind === "docx") return docxText(bytes, libs);
    if (kind === "odt") return odtText(bytes, libs);
    if (kind === "epub") return epubText(bytes, libs);
    if (kind === "zip") {
      if (!libs.JSZip) throw ReadError("Could not open that archive.", "NEED_ZIP");
      const inner = await detectZipKind(bytes, libs.JSZip);
      if (inner === "zip" || inner === "unknown") throw ReadError(MSG.unsupported, "UNSUPPORTED");
      return readKind(inner, bytes, libs);
    }
    const source = decodeText(bytes);
    if (kind === "md") {
      const text = tidy(OWR.markdownToText(source));
      if (!text) throw ReadError(MSG.empty, "EMPTY");
      return text;
    }
    if (kind === "html") {
      const text = tidy(OWR.htmlToText(source));
      if (!text) throw ReadError(MSG.empty, "EMPTY");
      return text;
    }
    if (kind === "rtf") {
      const text = tidy(OWR.rtfToText(source));
      if (!text) throw ReadError(MSG.empty, "EMPTY");
      return text;
    }
    const text = tidy(source);
    if (!text) throw ReadError(MSG.empty, "EMPTY");
    return text;
  }

  async function readDocument(file, libs) {
    const library = libs || {};
    const bytes = new Uint8Array(await file.arrayBuffer());
    let kind = detectKind(file && file.name, bytes);
    if (kind === "zip") {
      if (!library.JSZip) throw ReadError("Could not open that archive.", "NEED_ZIP");
      kind = await detectZipKind(bytes, library.JSZip);
    }
    return readKind(kind, bytes, library);
  }

  const api = {
    readDocument: readDocument,
    detectKind: detectKind,
    joinPdfTextItems: joinPdfTextItems,
    messages: MSG,
    ReadError: ReadError,
  };
  Object.assign(OWR, api);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
