// Getting the text out of a PDF with pdf.js. Nothing is rendered and nothing is fetched from the network.
import type { PasswordResponses as PasswordResponsesType, getDocument as getDocumentType } from "pdfjs-dist";
import { StatementError } from "./errors";
import type { PdfTextItem } from "./pdfLayout";

/** The parts of pdf.js used here. The browser and the tests load different builds of the same library. */
export interface PdfjsLike {
  getDocument: typeof getDocumentType;
  PasswordResponses: typeof PasswordResponsesType;
}

export async function extractPdfText(bytes: Uint8Array, password: string | undefined, pdfjs: PdfjsLike): Promise<PdfTextItem[][]> {
  const task = pdfjs.getDocument({
    data: bytes.slice(), // pdf.js takes over the buffer, so keep the original for a retry with a password
    password,
    useWorkerFetch: false, // no font or map files are fetched; only the text is needed
    verbosity: 0,
  });

  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    await task.destroy();
    const error = e as { name?: string; code?: number };
    if (error?.name === "PasswordException") {
      if (error.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD) {
        throw new StatementError("That password didn't open the PDF. Check it and try again.", "wrong-password");
      }
      throw new StatementError("This PDF is locked with a password.", "needs-password");
    }
    throw new StatementError("This PDF couldn't be opened. It may be damaged, so try downloading it again.", "damaged-pdf");
  }

  try {
    const pages: PdfTextItem[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const items: PdfTextItem[] = [];
      for (const item of content.items) {
        if (!("str" in item) || item.dir === "ttb") continue;
        const [, , c, d, x, y] = item.transform as number[];
        items.push({ str: item.str, x, y, width: item.width, height: item.height || Math.hypot(c, d) });
      }
      pages.push(items);
      page.cleanup();
    }
    return pages;
  } finally {
    await task.destroy();
  }
}
