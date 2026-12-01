/** A raw grid of cells read from a CSV file or a spreadsheet sheet. */
export type Table = string[][];

/** The standard columns a bank statement can have. */
export type FieldKey =
  | "date"
  | "valueDate"
  | "description"
  | "debit"
  | "credit"
  | "amount"
  | "drcr"
  | "balance"
  | "reference";

/** Which column (0-based) holds each field. A missing key means the file doesn't have that column. */
export type ColumnMapping = Partial<Record<FieldKey, number>>;

export const FIELD_LABELS: Record<FieldKey, string> = {
  date: "Transaction date",
  valueDate: "Value date (kept, not used)",
  description: "Description",
  debit: "Debit (money out)",
  credit: "Credit (money in)",
  amount: "Amount (single column)",
  drcr: "Dr/Cr marker",
  balance: "Balance",
  reference: "Reference",
};

/** One transaction as read from the statement. Money is held in paise to avoid rounding errors. */
export interface StatementRow {
  date: string; // ISO yyyy-mm-dd
  valueDate: string | null;
  description: string;
  debit: number; // paise, 0 when the row is a credit
  credit: number; // paise, 0 when the row is a debit
  balance: number | null; // paise, negative when overdrawn
  reference: string | null;
  sourceRow: number; // 1-based row number in the file, for pointing at problems
}

export interface HeaderMatch {
  rowIndex: number; // 0-based index of the header row in the table
  cells: string[];
  mapping: ColumnMapping;
  score: number;
}

export interface BalanceMismatch {
  sourceRow: number;
  expected: number;
  actual: number;
}

export interface BalanceCheck {
  status: "ok" | "warning" | "no-balance";
  order: "oldest-first" | "newest-first";
  checked: number;
  matched: number;
  mismatches: BalanceMismatch[];
}

export interface ParseResult {
  kind: "csv" | "excel" | "pdf";
  sheetName: string | null;
  table: Table;
  header: HeaderMatch;
  fingerprint: string;
  rows: StatementRow[]; // always oldest first
  openingBalance: number | null;
  check: BalanceCheck;
  warnings: string[];
  period: { from: string; to: string } | null;
  totals: { debit: number; credit: number };
}
