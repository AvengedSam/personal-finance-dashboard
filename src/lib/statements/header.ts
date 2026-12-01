// Finding the header row of a statement and working out which column is which.
import { normaliseLabel } from "./normalize";
import type { ColumnMapping, FieldKey, HeaderMatch, Table } from "./types";

/**
 * Maps one header cell to a standard field. Order matters: "Withdrawal Amt." must land on debit
 * before the generic "amount" check, and "Dr/Cr" must be caught before "debit" or "credit".
 */
export function classifyHeaderCell(cell: string): FieldKey | null {
  const c = normaliseLabel(cell);
  if (!c || c.length > 40) return null;
  if (/^(dr\/cr|cr\/dr|debit\/credit|credit\/debit|txn type|transaction type|type)$/.test(c)) return "drcr";
  if (/value (date|dt)/.test(c)) return "valueDate";
  if (/(^| )(date|dt)( |$)|txn date|tran date|transaction date|posting date/.test(c)) return "date";
  if (/narration|particular|description|remark|transaction details|^details$/.test(c)) return "description";
  if (/withdraw|debit|(^| )dr( |$)/.test(c)) return "debit";
  if (/deposit|credit|(^| )cr( |$)/.test(c)) return "credit";
  if (/balance|(^| )bal( |$)/.test(c)) return "balance";
  if (/chq|cheque|(^| )ref|utr|transaction id|txn id|tran id/.test(c)) return "reference";
  if (/amount|(^| )amt( |$)/.test(c)) return "amount";
  return null;
}

const TRANSACTION_DATE = /(txn|tran|trans|transaction) (date|dt)/;

/**
 * The first cell for each field wins, except the date: the transaction date is always used, even when a
 * posting or plain "Date" column comes before it. The value date is kept separately and never used as the date.
 */
export function mappingFromCells(cells: string[]): ColumnMapping {
  const mapping: ColumnMapping = {};
  const isTransactionDate = (index: number) => TRANSACTION_DATE.test(normaliseLabel(cells[index]));
  cells.forEach((cell, index) => {
    const field = classifyHeaderCell(cell);
    if (!field) return;
    if (mapping[field] === undefined) mapping[field] = index;
    else if (field === "date" && isTransactionDate(index) && !isTransactionDate(mapping.date as number)) mapping.date = index;
  });
  return mapping;
}

/** A mapping can be read when it has a date, a description and some way to get the amount. */
export function isUsableMapping(m: ColumnMapping): boolean {
  const hasAmount = m.debit !== undefined || m.credit !== undefined || m.amount !== undefined;
  return m.date !== undefined && m.description !== undefined && hasAmount;
}

/** Scans the first rows for the one that looks most like a header. Returns null when nothing fits. */
export function detectHeader(table: Table, scanRows = 60): HeaderMatch | null {
  let best: HeaderMatch | null = null;
  const limit = Math.min(scanRows, table.length);
  for (let i = 0; i < limit; i++) {
    const cells = table[i] ?? [];
    const mapping = mappingFromCells(cells);
    if (!isUsableMapping(mapping)) continue;
    const score = Object.keys(mapping).length;
    if (!best || score > best.score) best = { rowIndex: i, cells, mapping, score };
  }
  return best;
}

/** A stable id for a header layout, so a mapping the user fixes once is reused for that bank. */
export function layoutFingerprint(cells: string[]): string {
  const text = cells.map(normaliseLabel).filter(Boolean).join("|");
  let hash = 0x811c9dc5; // FNV-1a
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
