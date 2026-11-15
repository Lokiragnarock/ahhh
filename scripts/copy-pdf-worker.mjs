// Keeps public/pdf.worker.min.mjs in step with the pinned pdfjs-dist. The
// worker is served as a plain static file (webpack's minifier chokes on it).
import fs from "node:fs";
fs.mkdirSync("public", { recursive: true });
fs.copyFileSync("node_modules/pdfjs-dist/build/pdf.worker.min.mjs", "public/pdf.worker.min.mjs");
