// Entry point: bytes of any supported statement in, a checked list of transactions out.
import { checkBalances } from "./check";
import { StatementError } from "./errors";
import { detectHeader, isUsableMapping, layoutFingerprint, mappingFromCells } from "./header";
import { parseRows } from "./parse";
import { extractPdfText, type PdfjsLike } from "./pdf";
import { pdfPagesToTable } from "./pdfLayout";
import { detectFileKind, readCsvBytes, readExcel } from "./read";
import type { ColumnMapping, HeaderMatch, ParseResult, Table } from "./types";

export * from "./types";
export { StatementError, type StatementErrorCode } from "./errors";
export { detectFileKind } from "./read";
export { isUsableMapping, layoutFingerprint, mappingFromCells } from "./header";

export interface ReadOptions {
  /** For a password-protected PDF. Used once to open the file and never stored. */
  password?: string;
  /** How to load pdf.js. The browser default loads it on demand; tests pass the Node build. */
  loadPdfjs?: () => Promise<PdfjsLike>;
}

export interface ParseOptions {
  /** A mapping the user picked, or one remembered for this layout. Used instead of auto-detection. */
  mapping?: ColumnMapping;
  /** Force the header row (0-based), for layouts the detector gets wrong. */
  headerRow?: number;
}

/** Parses one table with a known header row and mapping. Used again when the user changes the mapping. */
export function parseTable(
  table: Table,
  header: HeaderMatch,
  kind: ParseResult["kind"],
  sheetName: string | null,
): ParseResult {
  const parsed = parseRows(table, header.rowIndex, header.mapping);
  if (parsed.rows.length === 0) {
    throw new StatementError("Found the header row, but no transactions under it. Check the column mapping.", "no-rows");
  }
  const { rows, check } = checkBalances(parsed.rows, parsed.openingBalance);
  const totals = rows.reduce((t, r) => ({ debit: t.debit + r.debit, credit: t.credit + r.credit }), { debit: 0, credit: 0 });
  const dates = rows.map((r) => r.date).sort();
  return {
    kind,
    sheetName,
    table,
    header,
    fingerprint: layoutFingerprint(header.cells),
    rows,
    openingBalance: parsed.openingBalance,
    check,
    warnings: parsed.warnings,
    period: dates.length ? { from: dates[0], to: dates[dates.length - 1] } : null,
    totals,
  };
}

function headerFor(table: Table, options: ParseOptions): HeaderMatch | null {
  if (options.headerRow !== undefined) {
    const cells = table[options.headerRow] ?? [];
    const mapping = options.mapping ?? mappingFromCells(cells);
    return { rowIndex: options.headerRow, cells, mapping, score: Object.keys(mapping).length };
  }
  const detected = detectHeader(table);
  if (detected && options.mapping && isUsableMapping(options.mapping)) {
    return { ...detected, mapping: options.mapping };
  }
  return detected;
}

export interface RawSheet {
  name: string | null; // null for a CSV file
  table: Table;
}

const loadBrowserPdfjs = async () => (await import("./pdfBrowser")).loadBrowserPdfjs();

/** Reads the file into raw grids of cells, one per sheet (a PDF gives one), without interpreting them. */
export async function readTables(
  fileName: string,
  bytes: Uint8Array,
  options: ReadOptions = {},
): Promise<{ kind: ParseResult["kind"]; sheets: RawSheet[] }> {
  const kind = detectFileKind(fileName, bytes);
  if (kind === "unknown") {
    throw new StatementError("This doesn't look like a CSV, Excel or PDF statement.", "unknown-format");
  }
  if (kind === "pdf") {
    const pages = await extractPdfText(bytes, options.password, await (options.loadPdfjs ?? loadBrowserPdfjs)());
    if (!pages.some((items) => items.some((item) => item.str.trim() !== ""))) {
      throw new StatementError(
        "This PDF has no text in it, so it is probably a scanned image. Download the e-statement PDF, or the CSV or Excel version, from net banking.",
        "scanned-pdf",
      );
    }
    return { kind, sheets: [{ name: null, table: pdfPagesToTable(pages) }] };
  }
  return { kind, sheets: kind === "csv" ? [{ name: null, table: readCsvBytes(bytes) }] : readExcel(bytes) };
}

export async function parseStatement(
  fileName: string,
  bytes: Uint8Array,
  options: ParseOptions & ReadOptions = {},
): Promise<ParseResult> {
  const { kind, sheets } = await readTables(fileName, bytes, options);
  return parseSheets(kind, sheets, options);
}

/** Picks the sheet whose header looks most like a statement and reads its transactions. */
export function parseSheets(kind: ParseResult["kind"], sheets: RawSheet[], options: ParseOptions = {}): ParseResult {
  let best: { name: string | null; table: Table; header: HeaderMatch } | null = null;
  for (const sheet of sheets) {
    const header = headerFor(sheet.table, options);
    if (header && (!best || header.score > best.header.score)) best = { name: sheet.name, table: sheet.table, header };
  }
  if (!best) {
    throw new StatementError(
      "Couldn't find the header row (the one with the transaction date, description and amount columns). Pick it below.",
      "no-header",
    );
  }
  return parseTable(best.table, best.header, kind, best.name);
}
