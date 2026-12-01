// Loads pdf.js in the browser only when someone opens a PDF. Its worker is a file served by this site
// (copied in by scripts/copy-pdf-worker.mjs), so no third-party server is involved.
import type { PdfjsLike } from "./pdf";

export async function loadBrowserPdfjs(): Promise<PdfjsLike> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("/pdf.worker.min.mjs", document.baseURI).toString();
  return pdfjs;
}
