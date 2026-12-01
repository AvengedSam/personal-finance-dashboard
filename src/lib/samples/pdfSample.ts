// Lotus Bank: a made-up bank whose statements come as password-protected PDFs, like most Indian banks.
// A4 pages, a title block, the column header repeated on every page, a page footer, amounts
// right-aligned, and long descriptions wrapped inside their column (cut mid-word when a UPI id is too long).
import PDFDocument from "pdfkit";
import type { SynthTransaction } from "./generator";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const FONT_SIZE = 7.5;
const LINE = 9.5;
const ROW_GAP = 3.5;
const TOP = 40;
const BOTTOM = 790;

const COLUMNS = [
  { label: "Date", x: 36, width: 50, align: "left" },
  { label: "Particulars", x: 92, width: 182, align: "left" },
  { label: "Chq/Ref No", x: 280, width: 60, align: "left" },
  { label: "Withdrawals", x: 344, width: 68, align: "right" },
  { label: "Deposits", x: 416, width: 68, align: "right" },
  { label: "Balance", x: 488, width: 71, align: "right" },
] as const;

function dateText(iso: string) {
  return `${iso.slice(8, 10)} ${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
}

/** Wraps at spaces; a word too long for the column is cut where it reaches the edge. */
function wrap(doc: PDFKit.PDFDocument, text: string, width: number): string[] {
  const fits = (s: string) => doc.widthOfString(s) <= width;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (fits(candidate)) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    let rest = word;
    while (!fits(rest)) {
      let n = 1;
      while (n < rest.length && fits(rest.slice(0, n + 1))) n++;
      lines.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    line = rest;
  }
  if (line) lines.push(line);
  return lines;
}

export interface LotusOptions {
  narration: (t: SynthTransaction) => string;
  amount: (paise: number) => string;
  password?: string;
}

export function renderLotusPdf(txns: SynthTransaction[], openingPaise: number, options: LotusOptions): Promise<Uint8Array> {
  const doc = new PDFDocument({
    size: "A4",
    margin: 20,
    bufferPages: true,
    info: { Title: "Lotus Bank statement (sample)", Author: "Lotus Bank (fictional)", CreationDate: new Date(Date.UTC(2026, 11, 1)) },
    ...(options.password ? { userPassword: options.password, ownerPassword: "lotus-owner-demo", pdfVersion: "1.7ext3" as const } : {}),
  });
  const chunks: Buffer[] = [];
  doc.on("data", (chunk: Buffer) => chunks.push(chunk));
  const done = new Promise<Uint8Array>((resolve) => doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks)))));

  const cell = (text: string, column: (typeof COLUMNS)[number], y: number) => {
    const x = column.align === "right" ? column.x + column.width - doc.widthOfString(text) : column.x;
    doc.text(text, x, y, { lineBreak: false });
  };
  const columnHeader = (y: number) => {
    doc.font("Helvetica-Bold").fontSize(FONT_SIZE);
    COLUMNS.forEach((column) => cell(column.label, column, y));
    doc.moveTo(36, y + LINE).lineTo(559, y + LINE).lineWidth(0.5).stroke();
    doc.font("Helvetica").fontSize(FONT_SIZE);
    return y + LINE + 5;
  };

  // Page 1 title block
  doc.font("Helvetica-Bold").fontSize(14).text("LOTUS BANK", 36, TOP, { lineBreak: false });
  doc.font("Helvetica").fontSize(9);
  const titles = [
    "Statement of Account",
    "Account holder: DEMO USER",
    "Account number: XXXXXXXX3390",
    `Statement period: ${dateText(txns[0].date)} to ${dateText(txns[txns.length - 1].date)}`,
  ];
  titles.forEach((text, i) => doc.text(text, 36, TOP + 22 + i * 12, { lineBreak: false }));
  let y = columnHeader(TOP + 22 + titles.length * 12 + 12);

  cell("Opening Balance", COLUMNS[1], y);
  cell(options.amount(openingPaise), COLUMNS[5], y);
  y += LINE + ROW_GAP;

  let balance = openingPaise;
  for (const t of txns) {
    balance += t.direction === "credit" ? t.paise : -t.paise;
    const lines = wrap(doc, options.narration(t), COLUMNS[1].width);
    if (y + lines.length * LINE > BOTTOM) {
      doc.addPage();
      doc.font("Helvetica").fontSize(8).text("LOTUS BANK  |  Statement of Account  |  XXXXXXXX3390", 36, TOP - 14, { lineBreak: false });
      y = columnHeader(TOP + 4);
    }
    cell(dateText(t.date), COLUMNS[0], y);
    lines.forEach((line, i) => cell(line, COLUMNS[1], y + i * LINE));
    cell(t.ref, COLUMNS[2], y);
    cell(options.amount(t.paise), COLUMNS[t.direction === "debit" ? 3 : 4], y);
    cell(options.amount(balance), COLUMNS[5], y);
    y += lines.length * LINE + ROW_GAP;
  }

  // Summary block after the last row
  const withdrawals = txns.filter((t) => t.direction === "debit").reduce((s, t) => s + t.paise, 0);
  const deposits = txns.filter((t) => t.direction === "credit").reduce((s, t) => s + t.paise, 0);
  if (y + 4 * LINE + 20 > BOTTOM) {
    doc.addPage();
    y = TOP;
  }
  y += 16;
  for (const [label, value] of [["Total withdrawals", withdrawals], ["Total deposits", deposits], ["Closing balance", balance]] as const) {
    cell(label, COLUMNS[1], y);
    cell(options.amount(value), COLUMNS[5], y);
    y += LINE + 2;
  }

  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i);
    doc.font("Helvetica").fontSize(7);
    doc.text("This is a computer generated statement and does not need a signature.", 36, 812, { lineBreak: false });
    const page = `Page ${i + 1} of ${range.count}`;
    doc.text(page, 559 - doc.widthOfString(page), 812, { lineBreak: false });
  }
  doc.end();
  return done;
}
