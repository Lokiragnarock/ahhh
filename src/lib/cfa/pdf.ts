// Lazy pdfjs loader. Imported dynamically so only CFA questions pay for it.
// The worker is a static file copied to public/ by scripts/copy-pdf-worker.mjs
// (webpack's minifier cannot bundle the .mjs worker), served from this app's
// own origin. It is code, not the student's PDF.
import type { PDFDocumentProxy } from "pdfjs-dist";

type PdfjsModule = typeof import("pdfjs-dist");

let pdfjsPromise: Promise<PdfjsModule> | null = null;

export function loadPdfjs(): Promise<PdfjsModule> {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return m;
    });
  }
  return pdfjsPromise;
}

// The PDF bytes go straight from the student's File into the in-browser
// worker. Nothing is fetched, uploaded or stored.
export async function openPdf(file: File): Promise<PDFDocumentProxy> {
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({ data }).promise;
}
