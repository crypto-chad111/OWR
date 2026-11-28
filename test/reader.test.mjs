import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import mammoth from "mammoth";
import JSZip from "jszip";
import { PDFDocument, StandardFonts } from "pdf-lib";

const require = createRequire(import.meta.url);
const pdfjs = require("../vendor/pdf.min.js");
pdfjs.GlobalWorkerOptions.workerSrc = require.resolve("../vendor/pdf.worker.min.js");

const { tokenize, wordScale } = require("../js/tokenize.js");
const { advance, skipBySeconds, remainingSeconds } = require("../js/timing.js");
const { rtfToText } = require("../js/rtf.js");
require("../js/html-entities.js");
const { htmlToText, decodeEntities } = require("../js/html-text.js");
const { markdownToText } = require("../js/markdown.js");
const { readDocument, joinPdfTextItems, messages } = require("../js/documents.js");
const { createImportGate, loadScript, pdfWorkerSetup } = require("../js/loader.js");

const libs = { pdfjsLib: pdfjs, mammoth, JSZip };

function fileFrom(name, data, type) {
  const bytes = typeof data === "string" ? Buffer.from(data) : data;
  return new File([bytes], name, { type: type || "" });
}

function clock(words, extra) {
  return Object.assign({
    words,
    index: 0,
    leftover: 0,
    wpm: 600,
    slowdown: false,
    longExtra: 50,
    longLetters: 10,
    sentenceExtra: 70,
    commaExtra: 30,
  }, extra || {});
}

test("punctuation stays on its word", () => {
  const words = tokenize("reader, you?  extra-ordinary\nend.");
  assert.deepEqual(words.map((word) => word.text), ["reader,", "you?", "extra-ordinary", "end."]);
  assert.equal(words[0].comma, true);
  assert.equal(words[0].end, false);
  assert.equal(words[1].end, true);
  assert.equal(words[1].comma, false);
  assert.equal(words[2].text.includes("-"), true);
  assert.equal(words[3].end, true);
});

test("long words and pauses use the saved ratios", () => {
  const words = tokenize("Hello, extraordinary end.", 10);
  const hello = words[0];
  const long = words[1];
  const end = words[2];
  assert.equal(long.long, true);
  assert.equal(long.letters, "extraordinary".length);
  const on = {
    slowdown: true,
    longExtra: 50,
    longLetters: 10,
    sentenceExtra: 70,
    commaExtra: 30,
  };
  assert.equal(wordScale(hello, on), 1.3);
  assert.equal(wordScale(long, on), 1.5);
  assert.equal(wordScale(end, on), 1.7);
  assert.equal(wordScale(long, Object.assign({}, on, { slowdown: false })), 1);
  const stricter = Object.assign({}, on, { longLetters: 14 });
  assert.equal(wordScale(long, stricter), 1);
});

test("playback spends one word slot at a time", () => {
  const state = clock(tokenize("one two three four five"));
  const first = advance(state, 0.1);
  assert.equal(first.done, false);
  assert.equal(state.index, 1);
  advance(state, 0.05);
  assert.equal(state.index, 1);
  advance(state, 0.05);
  assert.equal(state.index, 2);
  skipBySeconds(state, 30);
  assert.equal(state.index, 5);
  assert.equal(advance(state, 0.2).done, true);
  skipBySeconds(state, -30);
  assert.equal(state.index, 0);
  assert.ok(Math.abs(remainingSeconds(state) - 0.5) < 1e-9);
});

test("slowdown holds a comma longer than a plain word", () => {
  const state = clock(tokenize("Hello, you"), {
    slowdown: true,
    wpm: 600,
  });
  advance(state, 0.1);
  assert.equal(state.index, 0);
  advance(state, 0.1);
  assert.equal(state.index, 1);
});

test("rtf keeps unicode and windows quotes on the word", () => {
  assert.equal(rtfToText("{\\rtf1 caf\\u233? }"), "caf\u00e9");
  const quoted = rtfToText("{\\rtf1 Don\\'92t stop.}");
  assert.equal(quoted, "Don\u2019t stop.");
  const words = tokenize(quoted);
  assert.equal(words[0].text, "Don\u2019t");
  assert.equal(words[1].text, "stop.");
  assert.equal(words[1].end, true);
});

test("plain text sample starts with the morning passage", async () => {
  const file = fileFrom("sample.txt", readFileSync("samples/sample.txt"));
  const text = await readDocument(file, libs);
  assert.match(text, /Morning light/);
  assert.equal(tokenize(text)[0].text, "Morning");
});

test("markdown, html, and rtf samples keep punctuation and drop scripts", async () => {
  const names = ["sample.md", "sample.html", "sample.rtf"];
  for (const name of names) {
    const text = await readDocument(fileFrom(name, readFileSync("samples/" + name)), libs);
    assert.match(text, /reader,/);
    assert.match(text, /extraordinary/);
    assert.match(text, /this\?/);
    assert.equal(text.includes("SECRETTOKEN"), false);
    assert.equal(text.includes("**"), false);
    const first = tokenize(text)[0].text;
    if (name === "sample.md") assert.equal(first, "Sample");
    if (name === "sample.html") assert.equal(first, "Hello,");
  }
});

test("docx, odt, epub, and pdf samples keep the same words", async () => {
  const names = ["sample.docx", "sample.odt", "sample.epub", "sample.pdf"];
  for (const name of names) {
    const text = await readDocument(fileFrom(name, readFileSync("samples/" + name)), libs);
    assert.match(text, /reader,/, name);
    assert.match(text, /extraordinary/, name);
    assert.match(text, /this\?/, name);
    assert.equal(text.includes("SECRETTOKEN"), false, name);
    const words = tokenize(text);
    assert.equal(words.some((word) => word.text === "reader,"), true, name);
    assert.equal(words.some((word) => word.text === "this?"), true, name);
    if (name === "sample.epub" || name === "sample.docx" || name === "sample.pdf" || name === "sample.odt") {
      assert.equal(words[0].text, "Hello,", name);
    }
  }
});

test("image only pdf explains that there is no text layer", async () => {
  const file = fileFrom("image-only.pdf", readFileSync("samples/image-only.pdf"), "application/pdf");
  await assert.rejects(readDocument(file, libs), (err) => {
    assert.equal(err.code, "PDF_NO_TEXT");
    assert.equal(err.message, messages.pdfNoText);
    return true;
  });
});

test("unsupported and empty files get a clear message", async () => {
  await assert.rejects(
    readDocument(fileFrom("notes.doc", Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0, 0])), libs),
    (err) => err.message === messages.doc
  );
  await assert.rejects(
    readDocument(fileFrom("photo.png", Buffer.from([0, 1, 2, 3, 4, 5, 0, 9])), libs),
    (err) => err.message === messages.unsupported
  );
  await assert.rejects(
    readDocument(fileFrom("empty.txt", ""), libs),
    (err) => err.message === messages.empty
  );
});

test("a file without an extension can still be sniffed", async () => {
  const text = await readDocument(fileFrom("pasted", readFileSync("samples/sample.pdf")), libs);
  assert.match(text, /reader,/);
});

test("html named character references become letters", () => {
  assert.equal(htmlToText("<p>caf&eacute; &agrave; Paris</p>"), "caf\u00e9 \u00e0 Paris");
  assert.equal(decodeEntities("a &amp; b &eacute;"), "a & b &eacute;");
});

test("markdown code keeps angle brackets", () => {
  const text = markdownToText("Use `List&lt;T&gt;` and `a &lt; b &amp;&amp; c &gt; d`.");
  assert.match(text, /List<T>/);
  assert.match(text, /a < b && c > d/);
  assert.equal(text.includes("&lt;"), false);
});

test("rtf table cells stay separate words", () => {
  const text = rtfToText("{\\rtf1 First\\cell Second\\cell\\row}");
  const words = tokenize(text);
  assert.deepEqual(words.map((word) => word.text), ["First", "Second"]);
});

test("pdf items on one word stay together and real gaps split", () => {
  const joined = joinPdfTextItems([
    { str: "extra", transform: [12, 0, 0, 12, 0, 0], width: 28, hasEOL: false },
    { str: "ordinary", transform: [12, 0, 0, 12, 28.2, 0], width: 48, hasEOL: false },
    { str: "Hello", transform: [12, 0, 0, 12, 0, -20], width: 30, hasEOL: false },
    { str: "reader,", transform: [12, 0, 0, 12, 40, -20], width: 36, hasEOL: true },
  ]);
  const words = tokenize(joined);
  assert.equal(words.some((word) => word.text === "extraordinary"), true, joined);
  assert.equal(words.some((word) => word.text === "Hello"), true, joined);
  assert.equal(words.some((word) => word.text === "reader,"), true, joined);
});

test("a pdf with a styled word does not split that word", async () => {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const size = 18;
  const extraWidth = font.widthOfTextAtSize("extra", size);
  page.drawText("extra", { x: 72, y: 720, size, font });
  page.drawText("ordinary", { x: 72 + extraWidth, y: 720, size, font: bold });
  const helloWidth = font.widthOfTextAtSize("Hello", size);
  const spaceWidth = font.widthOfTextAtSize(" ", size);
  page.drawText("Hello", { x: 72, y: 680, size, font });
  page.drawText("reader,", { x: 72 + helloWidth + spaceWidth, y: 680, size, font });
  const bytes = Buffer.from(await pdf.save());
  const text = await readDocument(fileFrom("styled.pdf", bytes, "application/pdf"), libs);
  const words = tokenize(text);
  assert.equal(words.some((word) => word.text === "extraordinary"), true, text);
  assert.equal(words.some((word) => word.text === "reader,"), true, text);
});

test("pdf worker is resolved from the page, and file pages keep the main-thread reader", () => {
  const root = pdfWorkerSetup("http://localhost:8080/");
  assert.equal(root.workerSrc, "http://localhost:8080/vendor/pdf.worker.min.js");
  assert.deepEqual(root.scripts, ["vendor/pdf.min.js"]);

  const nested = pdfWorkerSetup("https://example.com/apps/owr/index.html");
  assert.equal(nested.workerSrc, "https://example.com/apps/owr/vendor/pdf.worker.min.js");
  assert.deepEqual(nested.scripts, ["vendor/pdf.min.js"]);

  const directory = pdfWorkerSetup("https://example.com/apps/owr/");
  assert.equal(directory.workerSrc, "https://example.com/apps/owr/vendor/pdf.worker.min.js");
  assert.deepEqual(directory.scripts, ["vendor/pdf.min.js"]);

  const file = pdfWorkerSetup("file:///tmp/OWR/index.html");
  assert.equal(file.workerSrc, "");
  assert.deepEqual(file.scripts, ["vendor/pdf.worker.min.js", "vendor/pdf.min.js"]);
});

test("a newer import wins and a failed script can load again", async () => {
  const gate = createImportGate();
  const first = gate.start();
  const second = gate.start();
  assert.equal(gate.isCurrent(first), false);
  assert.equal(gate.isCurrent(second), true);
  gate.invalidate();
  assert.equal(gate.isCurrent(second), false);

  const scripts = [];
  const doc = {
    baseURI: "http://localhost/",
    head: {
      appendChild(el) {
        el.parentNode = doc.head;
        scripts.push(el);
      },
    },
    querySelector(selector) {
      const name = /data-owr="([^"]+)"/.exec(selector)[1];
      return scripts.find((el) => el.dataset.owr === name && el.parentNode) || null;
    },
    createElement() {
      const listeners = { load: [], error: [] };
      return {
        dataset: {},
        src: "",
        async: false,
        parentNode: null,
        addEventListener(type, fn, options) {
          listeners[type].push({ fn, once: options && options.once });
        },
        emit(type) {
          const list = listeners[type].slice();
          listeners[type] = listeners[type].filter((entry) => !entry.once);
          list.forEach((entry) => entry.fn());
        },
        remove() {
          this.parentNode = null;
        },
      };
    },
  };

  const failed = loadScript(doc, "vendor/pdf.min.js");
  assert.equal(scripts.length, 1);
  scripts[0].emit("error");
  await assert.rejects(failed);
  let settled = false;
  const retry = loadScript(doc, "vendor/pdf.min.js").then(() => { settled = true; });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(settled, false);
  const live = scripts.filter((el) => el.parentNode);
  assert.equal(live.length, 1);
  assert.notEqual(live[0], scripts[0]);
  live[0].emit("load");
  await retry;
  assert.equal(settled, true);
});
