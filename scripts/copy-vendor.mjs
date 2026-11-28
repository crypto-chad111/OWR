import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("vendor", { recursive: true });

// pdf.min.js and pdf.worker.min.js stay as the classic-script builds in vendor/.
// pdfjs-dist 4 and later ship ES modules only, and 3.11 pulls in canvas, tar,
// and @mapbox/node-pre-gyp, so this script does not copy pdf.js from npm.
const files = [
  ["node_modules/mammoth/mammoth.browser.min.js", "vendor/mammoth.browser.min.js"],
  ["node_modules/jszip/dist/jszip.min.js", "vendor/jszip.min.js"],
];

for (const [from, to] of files) {
  copyFileSync(from, to);
  console.log(to);
}
