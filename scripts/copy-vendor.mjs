import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("vendor", { recursive: true });

const files = [
  ["node_modules/pdfjs-dist/build/pdf.min.js", "vendor/pdf.min.js"],
  ["node_modules/pdfjs-dist/build/pdf.worker.min.js", "vendor/pdf.worker.min.js"],
  ["node_modules/mammoth/mammoth.browser.min.js", "vendor/mammoth.browser.min.js"],
  ["node_modules/jszip/dist/jszip.min.js", "vendor/jszip.min.js"],
];

for (const [from, to] of files) {
  copyFileSync(from, to);
  console.log(to);
}
