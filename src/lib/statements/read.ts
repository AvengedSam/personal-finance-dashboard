// Reading the bytes of an uploaded file into a grid of cells.
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { excelSerialToIso } from "./normalize";
import type { Table } from "./types";

export type FileKind = "csv" | "excel" | "pdf" | "unknown";

export function detectFileKind(name: string, bytes: Uint8Array): FileKind {
  const b = bytes;
  if (b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) return "pdf"; // %PDF
  if (b[0] === 0x50 && b[1] === 0x4b) return "excel"; // xlsx / ods (zip)
  if (b[0] === 0xd0 && b[1] === 0xcf) return "excel"; // legacy xls
  const ext = name.toLowerCase().split(".").pop() ?? "";
  if (["xls", "xlsx", "xlsm", "ods"].includes(ext)) return "excel"; // some banks send HTML saved as .xls
  if (["csv", "txt", "tsv"].includes(ext)) return "csv";
  return "unknown";
}

export function readCsv(text: string): Table {
  const result = Papa.parse<string[]>(text.replace(/^﻿/, ""), { skipEmptyLines: false });
  return result.data.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? "")) : []));
}

export function readCsvBytes(bytes: Uint8Array): Table {
  return readCsv(new TextDecoder("utf-8").decode(bytes));
}

export interface Sheet {
  name: string;
  table: Table;
}

/**
 * Excel keeps a date as a day number. It stays a number here (cellDates off) and becomes yyyy-mm-dd by plain
 * arithmetic, so the date in the file is the date you get: no timezone, and any time of day is dropped.
 */
function excelCellText(cell: XLSX.CellObject | undefined, date1904: boolean): string {
  if (!cell || cell.v === undefined || cell.v === null) return "";
  if (cell.t === "n" && typeof cell.v === "number") {
    if (cell.z !== undefined && XLSX.SSF.is_date(cell.z)) {
      return excelSerialToIso(cell.v + (date1904 ? 1462 : 0)) ?? String(cell.v);
    }
    return String(cell.v);
  }
  return cell.w ?? String(cell.v);
}

export function readExcel(bytes: Uint8Array): Sheet[] {
  const workbook = XLSX.read(bytes, { type: "array", cellDates: false, cellNF: true });
  const date1904 = Boolean(workbook.Workbook?.WBProps?.date1904);
  return workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name];
    if (!sheet["!ref"]) return { name, table: [] };
    const range = XLSX.utils.decode_range(sheet["!ref"]);
    const table: Table = [];
    // Start at row 1 so a row number in the app is the row number the user sees in Excel
    for (let r = 0; r <= range.e.r; r++) {
      const row: string[] = [];
      for (let c = 0; c <= range.e.c; c++) row.push(excelCellText(sheet[XLSX.utils.encode_cell({ r, c })], date1904));
      table.push(row);
    }
    return { name, table };
  });
}
