// Reading one file for the import queue: password, saved column layout, automatic detection, or a
// fall-back to picking the columns by hand.
import { StatementError, layoutFingerprint, parseSheets, parseTable, readTables, type ParseResult, type RawSheet, type Table } from "@/lib/statements";
import { allLayouts } from "@/lib/statements/layoutStore";

export interface Loaded {
  fileName: string;
  bytes: Uint8Array; // kept in memory only, for saving and the duplicate check
  kind: ParseResult["kind"];
  sheetName: string | null;
  table: Table;
  result: ParseResult | null; // null while the columns still need picking by hand
  remembered: boolean;
}

export type ReadOutcome =
  | { status: "ready"; loaded: Loaded }
  | { status: "needs-columns"; loaded: Loaded; message: string }
  | { status: "needs-password"; wrong: boolean }
  | { status: "error"; message: string };

export function messageFor(e: unknown) {
  return e instanceof StatementError ? e.message : "Something went wrong reading this file. Try the CSV or Excel version.";
}

/** Tries each layout the user saved earlier against each sheet: same header row, same column names. */
function readWithSavedLayout(kind: ParseResult["kind"], sheets: RawSheet[]): ParseResult | null {
  for (const saved of allLayouts()) {
    for (const sheet of sheets) {
      const cells = sheet.table[saved.headerRow];
      if (!cells || layoutFingerprint(cells) !== saved.fingerprint) continue;
      try {
        return parseTable(sheet.table, { rowIndex: saved.headerRow, cells, mapping: saved.mapping, score: 0 }, kind, sheet.name);
      } catch {
        // That layout no longer fits this file; try the next one
      }
    }
  }
  return null;
}

export async function readStatementFile(fileName: string, bytes: Uint8Array, password?: string): Promise<ReadOutcome> {
  let read: Awaited<ReturnType<typeof readTables>>;
  try {
    read = await readTables(fileName, bytes, { password });
  } catch (e) {
    if (e instanceof StatementError && (e.code === "needs-password" || e.code === "wrong-password")) {
      return { status: "needs-password", wrong: e.code === "wrong-password" };
    }
    return { status: "error", message: messageFor(e) };
  }
  const { kind, sheets } = read;
  const base = { fileName, bytes, kind };
  const remembered = readWithSavedLayout(kind, sheets);
  if (remembered) {
    return { status: "ready", loaded: { ...base, sheetName: remembered.sheetName, table: remembered.table, result: remembered, remembered: true } };
  }
  try {
    const result = parseSheets(kind, sheets);
    return { status: "ready", loaded: { ...base, sheetName: result.sheetName, table: result.table, result, remembered: false } };
  } catch (e) {
    // Couldn't read it on its own: keep the raw rows so the columns can be picked by hand
    const sheet = sheets.reduce((a, b) => (b.table.length > a.table.length ? b : a));
    return { status: "needs-columns", loaded: { ...base, sheetName: sheet.name, table: sheet.table, result: null, remembered: false }, message: messageFor(e) };
  }
}
