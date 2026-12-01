import PDFDocument from "pdfkit";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { SAMPLE_LAYOUTS, narrationFor, renderSample, transactionsFor } from "@/lib/samples/layouts";
import { StatementError, parseStatement } from "../index";
import type { PdfjsLike } from "../pdf";
import { GLUE, pdfPagesToTable, type PdfTextItem } from "../pdfLayout";

const loadPdfjs = async () => pdfjs as unknown as PdfjsLike;
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();

/** A piece of text as pdf.js reports it. Width assumes an average character is half the font size. */
function text(str: string, x: number, y: number, size = 8): PdfTextItem {
  return { str, x, y, width: str.length * size * 0.5, height: size };
}
/** The same, placed so its right edge sits at `rightEdge`. */
function rightAligned(str: string, rightEdge: number, y: number, size = 8): PdfTextItem {
  return text(str, rightEdge - str.length * size * 0.5, y, size);
}

async function errorCode(promise: Promise<unknown>) {
  try {
    await promise;
    return "no error";
  } catch (e) {
    return e instanceof StatementError ? e.code : String(e);
  }
}

function pdfWith(draw: (doc: PDFKit.PDFDocument) => void): Promise<Uint8Array> {
  const doc = new PDFDocument({ size: "A4" });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Uint8Array>((resolve) => doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks)))));
  draw(doc);
  doc.end();
  return done;
}

describe("pdfPagesToTable", () => {
  it("puts wide right-aligned amounts under a short left-aligned label", () => {
    const header = [text("Date", 40, 700), text("Narration", 100, 700), text("Debit", 300, 700), text("Credit", 380, 700), text("Balance", 460, 700)];
    const rows = [
      ["01/12/2024", "UPI SHOP", "1,23,456.00", "", "8,76,544.00"],
      ["02/12/2024", "SALARY", "", "50,000.00", "9,26,544.00"],
      ["03/12/2024", "ATM", "500.00", "", "9,26,044.00"],
    ].flatMap(([date, narration, debit, credit, balance], i) => {
      const y = 688 - i * 12;
      return [
        text(date, 40, y), text(narration, 100, y),
        ...(debit ? [rightAligned(debit, 370, y)] : []),
        ...(credit ? [rightAligned(credit, 450, y)] : []),
        rightAligned(balance, 530, y),
      ];
    });
    const table = pdfPagesToTable([[...header, ...rows]]);
    expect(table[0]).toEqual(["Date", "Narration", "Debit", "Credit", "Balance"]);
    expect(table.slice(1)).toEqual([
      ["01/12/2024", "UPI SHOP", "1,23,456.00", "", "8,76,544.00"],
      ["02/12/2024", "SALARY", "", "50,000.00", "9,26,544.00"],
      ["03/12/2024", "ATM", "500.00", "", "9,26,044.00"],
    ]);
  });

  it("joins a header split over two lines", () => {
    const items = [
      text("Txn", 40, 712), text("Withdrawal", 300, 712), text("Deposit", 380, 712),
      text("Date", 40, 702), text("Description", 100, 702), text("Amount", 300, 702), text("Amount", 380, 702), text("Balance", 460, 702),
      text("01/12/2024", 40, 688), text("UPI SHOP", 100, 688), text("100.00", 300, 688), text("900.00", 460, 688),
      text("02/12/2024", 40, 676), text("REFUND", 100, 676), text("50.00", 380, 676), text("950.00", 460, 676),
    ];
    const table = pdfPagesToTable([items]);
    expect(table[0]).toEqual(["Txn Date", "Description", "Withdrawal Amount", "Deposit Amount", "Balance"]);
    expect(table[2]).toEqual(["02/12/2024", "REFUND", "", "50.00", "950.00"]);
  });

  it("drops the repeated page heading and header on later pages", () => {
    const page = (title: string, rows: [string, string, string, string][]) => [
      text(title, 40, 760),
      text("Date", 40, 740), text("Particulars", 100, 740), text("Withdrawals", 300, 740), text("Balance", 400, 740),
      ...rows.flatMap(([d, p, w, b], i) => [text(d, 40, 728 - i * 12), text(p, 100, 728 - i * 12), text(w, 300, 728 - i * 12), text(b, 400, 728 - i * 12)]),
    ];
    const table = pdfPagesToTable([
      page("SOME BANK STATEMENT", [["01/12/2024", "A", "10.00", "990.00"], ["02/12/2024", "B", "10.00", "980.00"]]),
      page("SOME BANK STATEMENT (continued)", [["03/12/2024", "C", "10.00", "970.00"], ["04/12/2024", "D", "10.00", "960.00"]]),
    ]);
    expect(table.filter((row) => row[0] === "Date")).toHaveLength(1);
    expect(table.flat().join(" ")).not.toContain("continued");
    expect(table.filter((row) => /^\d/.test(row[0] ?? "")).map((row) => row[1])).toEqual(["A", "B", "C", "D"]);
  });

  it("marks a description cut at the column edge, but not one wrapped at a space", () => {
    const items = [
      text("Date", 40, 700), text("Particulars", 100, 700), text("Withdrawals", 300, 700), text("Balance", 400, 700),
      text("01/12/2024", 40, 688), text("UPI-DR-4000123-RAPIDO-rapido.de", 100, 688), text("10.00", 300, 688), text("990.00", 400, 688),
      text("mo@okdemo-Payment", 100, 678),
      text("02/12/2024", 40, 664), text("UPI-DR-4000456-APOLLO", 100, 664), text("10.00", 300, 664), text("980.00", 400, 664),
      text("PHARMACY-apollo@okdemo", 100, 654),
    ];
    const table = pdfPagesToTable([items]);
    const continuations = table.filter((row) => !row[0] && row[1]).map((row) => row[1]);
    expect(continuations).toEqual([`${GLUE}mo@okdemo-Payment`, "PHARMACY-apollo@okdemo"]);
  });

  it("hands back raw text blocks when there is no header to find", () => {
    const table = pdfPagesToTable([[text("Name", 40, 700), text("Phone", 200, 700)]]);
    expect(table).toEqual([["Name", "Phone"]]);
  });
});

// Row-by-row accuracy of the Lotus PDF is checked with the other samples in samples.test.ts
describe("Lotus Bank PDF sample", () => {
  const layout = SAMPLE_LAYOUTS.find((l) => l.id === "lotus")!;
  const truth = transactionsFor(layout);
  let locked: Uint8Array;

  beforeAll(async () => {
    locked = await renderSample(layout);
  }, 60_000);

  it("asks for the password, rejects a wrong one, opens with the right one", async () => {
    expect(await errorCode(parseStatement(layout.fileName, locked, { loadPdfjs }))).toBe("needs-password");
    expect(await errorCode(parseStatement(layout.fileName, locked, { loadPdfjs, password: "wrong" }))).toBe("wrong-password");
    const opened = await parseStatement(layout.fileName, locked, { loadPdfjs, password: layout.password });
    expect(opened.rows).toHaveLength(truth.length);
  }, 60_000);

  it("reads the same without a password when the PDF has none", async () => {
    const open = await parseStatement(layout.fileName, await renderSample(layout, { password: null }), { loadPdfjs });
    expect(open.rows.map((r) => r.description)).toEqual(truth.map((t) => tidy(narrationFor("lotus", t))));
  }, 60_000);
});

describe("PDFs that can't be read", () => {
  it("explains a scanned PDF with no text", async () => {
    const scanned = await pdfWith((doc) => doc.rect(50, 50, 300, 400).fill("#cccccc"));
    expect(await errorCode(parseStatement("scan.pdf", scanned, { loadPdfjs }))).toBe("scanned-pdf");
  });

  it("explains a damaged PDF", async () => {
    const damaged = new TextEncoder().encode("%PDF-1.7\nthis is not really a pdf");
    expect(await errorCode(parseStatement("broken.pdf", damaged, { loadPdfjs }))).toBe("damaged-pdf");
  });
});
