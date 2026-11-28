import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PDFDocument, StandardFonts } from "pdf-lib";
import JSZip from "jszip";

const require = createRequire(import.meta.url);
const { SAMPLE } = require("../js/sample.js");

const P1 = "Hello, reader, can you read this?";
const P2 = "A long word like extraordinary waits here; then the end.";

mkdirSync("samples", { recursive: true });

writeFileSync("samples/sample.txt", SAMPLE + "\n", "utf8");

writeFileSync(
  "samples/sample.md",
  [
    "# Sample",
    "",
    "Hello, **reader,** can you read this?",
    "",
    "A long word like [extraordinary](https://example.com) waits here; then the end.",
    "",
    "<script>SECRETTOKEN</script>",
    "",
  ].join("\n"),
  "utf8"
);

writeFileSync(
  "samples/sample.html",
  [
    "<!DOCTYPE html>",
    "<html lang=\"en\">",
    "<head>",
    "<meta charset=\"utf-8\">",
    "<title>Sample</title>",
    "<style>body { color: black; }</style>",
    "<script>SECRETTOKEN</script>",
    "</head>",
    "<body>",
    "<p>Hello, <strong>reader,</strong> can you read this?</p>",
    "<p>A long word like <em>extraordinary</em> waits here; then the end.</p>",
    "</body>",
    "</html>",
    "",
  ].join("\n"),
  "utf8"
);

writeFileSync(
  "samples/sample.rtf",
  [
    "{\\rtf1\\ansi\\ansicpg1252\\deff0",
    "{\\fonttbl{\\f0\\fswiss Helvetica;}}",
    "\\f0\\fs24 Hello, reader, can you read this?\\par",
    "A long word like extraordinary waits here; then the end.\\par",
    "}",
    "",
  ].join("\n"),
  "utf8"
);

function docxBuffer() {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  );
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t xml:space="preserve">${P1}</w:t></w:r></w:p>
    <w:p><w:r><w:t xml:space="preserve">${P2}</w:t></w:r></w:p>
  </w:body>
</w:document>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

function odtBuffer() {
  const zip = new JSZip();
  zip.file("mimetype", "application/vnd.oasis.opendocument.text", { compression: "STORE" });
  zip.file(
    "content.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0">
  <office:body>
    <office:text>
      <text:p>${P1}</text:p>
      <text:p>${P2}</text:p>
    </office:text>
  </office:body>
</office:document-content>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

function epubBuffer() {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );
  zip.file(
    "OEBPS/content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="uid">urn:owr:sample</dc:identifier>
    <dc:title>OWR sample</dc:title>
    <dc:language>en</dc:language>
  </metadata>
  <manifest>
    <item id="chap" href="chap.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="chap"/>
  </spine>
</package>`
  );
  zip.file(
    "OEBPS/chap.xhtml",
    `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <title>Sample</title>
  <style>p { color: black; }</style>
  <script>SECRETTOKEN</script>
</head>
<body>
  <p>Hello, <strong>reader,</strong> can you read this?</p>
  <p>A long word like extraordinary waits here; then the end.</p>
</body>
</html>`
  );
  return zip.generateAsync({ type: "nodebuffer" });
}

async function pdfBuffer(draw) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([612, 792]);
  await draw(pdf, page);
  return Buffer.from(await pdf.save());
}

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

const [docx, odt, epub, textPdf, imagePdf] = await Promise.all([
  docxBuffer(),
  odtBuffer(),
  epubBuffer(),
  pdfBuffer(async (pdf, page) => {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    page.drawText(P1, { x: 72, y: 720, size: 16, font });
    page.drawText(P2, { x: 72, y: 690, size: 16, font });
  }),
  pdfBuffer(async (pdf, page) => {
    const image = await pdf.embedPng(png);
    page.drawImage(image, { x: 40, y: 40, width: 160, height: 160 });
  }),
]);

writeFileSync("samples/sample.docx", docx);
writeFileSync("samples/sample.odt", odt);
writeFileSync("samples/sample.epub", epub);
writeFileSync("samples/sample.pdf", textPdf);
writeFileSync("samples/image-only.pdf", imagePdf);
console.log("samples ready");
