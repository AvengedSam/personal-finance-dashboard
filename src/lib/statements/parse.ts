// Turning the rows under the header into transactions.
import { detectDateOrder, normaliseLabel, parseAmount, parseDate } from "./normalize";
import { GLUE } from "./pdfLayout";
import type { ColumnMapping, FieldKey, StatementRow, Table } from "./types";

const OPENING = /opening balance|balance b\/?f|brought forward|balance forward/i;
const FOOTER = /computer generated|end of statement|statement summary|generated on|disclaimer|abbreviation|page \d+ of \d+|^total/i;

export interface RowParseOutput {
  rows: StatementRow[]; // in file order
  openingBalance: number | null;
  ambiguous: number; // single-amount rows whose direction had to come from the balance
  warnings: string[];
}

function cellText(row: string[] | undefined, index: number | undefined): string {
  if (!row || index === undefined) return "";
  return String(row[index] ?? "").replaceAll(GLUE, "").replace(/\s+/g, " ").trim();
}

function isOnlyPunctuation(text: string): boolean {
  return /^[\s*_=\-.]+$/.test(text);
}

function directionFromMarker(text: string): "debit" | "credit" | null {
  const t = normaliseLabel(text);
  if (/^(d|dr|db|debit|withdrawal|w)$/.test(t)) return "debit";
  if (/^(c|cr|credit|deposit)$/.test(t)) return "credit";
  return null;
}

export function parseRows(table: Table, headerIndex: number, mapping: ColumnMapping): RowParseOutput {
  const get = (row: string[], field: FieldKey) => cellText(row, mapping[field]);
  const dateValues = table.slice(headerIndex + 1, headerIndex + 300).map((r) => get(r, "date"));
  const order = detectDateOrder(dateValues);

  const rows: StatementRow[] = [];
  const pendingDirection: (number | null)[] = []; // abs amount, for rows whose direction is unknown
  let openingBalance: number | null = null;
  let lastWasTransaction = false;
  const lines: DescriptionLine[][] = []; // each row's description lines, joined once the wrap width is known
  const warnings: string[] = [];

  for (let r = headerIndex + 1; r < table.length; r++) {
    const row = table[r] ?? [];
    const allText = row.map((c) => String(c ?? "").trim()).filter(Boolean);
    if (allText.length === 0) {
      lastWasTransaction = false; // a blank row ends any wrapped description
      continue;
    }

    const date = parseDate(get(row, "date"), order);
    const description = get(row, "description");
    const balanceParsed = parseAmount(get(row, "balance"));
    let balance: number | null = null;
    if (balanceParsed) {
      balance = balanceParsed.marker === "DR" ? -Math.abs(balanceParsed.paise) : balanceParsed.paise;
    }

    let debit = 0;
    let credit = 0;
    let unknownAmount: number | null = null;
    if (mapping.debit !== undefined || mapping.credit !== undefined) {
      debit = Math.abs(parseAmount(get(row, "debit"))?.paise ?? 0);
      credit = Math.abs(parseAmount(get(row, "credit"))?.paise ?? 0);
    } else if (mapping.amount !== undefined) {
      const amount = parseAmount(get(row, "amount"));
      if (amount && amount.paise !== 0) {
        const marked = mapping.drcr !== undefined ? directionFromMarker(get(row, "drcr")) : null;
        const fromMarker = amount.marker === "DR" ? "debit" : amount.marker === "CR" ? "credit" : null;
        const direction = marked ?? fromMarker ?? (amount.paise < 0 ? "debit" : null);
        if (direction === "debit") debit = Math.abs(amount.paise);
        else if (direction === "credit") credit = Math.abs(amount.paise);
        else unknownAmount = Math.abs(amount.paise);
      }
    }
    const hasMoney = debit > 0 || credit > 0 || unknownAmount !== null;

    if (!date) {
      if (OPENING.test(allText.join(" ")) && balance !== null) {
        openingBalance = balance;
      } else if (
        lastWasTransaction && !hasMoney && description && !isOnlyPunctuation(description) &&
        !FOOTER.test(description) && rows.length > 0
      ) {
        // A description that wrapped onto the next line
        const raw = String(row[mapping.description as number] ?? "");
        lines[lines.length - 1].push({ text: description, leadingSpace: /^\s/.test(raw), glue: raw.startsWith(GLUE) });
        continue;
      }
      lastWasTransaction = false;
      continue;
    }

    if (!hasMoney) {
      if (OPENING.test(description) && balance !== null) openingBalance = balance;
      lastWasTransaction = false;
      continue;
    }

    rows.push({
      date,
      valueDate: mapping.valueDate !== undefined ? parseDate(get(row, "valueDate"), order) : null,
      description,
      debit,
      credit,
      balance,
      reference: get(row, "reference") || null,
      sourceRow: r + 1,
    });
    pendingDirection.push(unknownAmount);
    lines.push([{ text: description, leadingSpace: false, glue: false }]);
    lastWasTransaction = true;
  }

  const width = fixedWrapWidth(lines);
  rows.forEach((row, i) => {
    row.description = joinLines(lines[i], width);
  });

  const ambiguous = resolveDirections(rows, pendingDirection, openingBalance);
  if (ambiguous.unresolved > 0) {
    warnings.push(`${ambiguous.unresolved} rows have an amount but no sign or Dr/Cr marker, and the balance couldn't settle which way the money went. They were left out.`);
  }
  const kept = rows.filter((_, i) => !(pendingDirection[i] !== null && rows[i].debit === 0 && rows[i].credit === 0));
  return { rows: kept, openingBalance, ambiguous: ambiguous.resolved, warnings };
}

interface DescriptionLine {
  text: string;
  leadingSpace: boolean; // the cell started with a space, so a word break sits right at the wrap
  glue: boolean; // the PDF reader saw the line above cut mid-word at the column edge
}

/**
 * Some banks cut long descriptions at a fixed number of characters, often mid-word or mid-UPI-id.
 * When most of the lines that wrapped share the same longest length, that length is the cut width.
 * Returns null for files that wrap at word breaks, or have too few wrapped lines to tell.
 */
function fixedWrapWidth(lines: DescriptionLine[][]): number | null {
  const wrapped = lines.flatMap((row) => row.slice(0, -1).map((line) => line.text.length));
  if (wrapped.length < 3) return null;
  const longest = Math.max(...wrapped);
  const atLongest = wrapped.filter((length) => length === longest).length;
  return longest >= 20 && atLongest / wrapped.length >= 0.6 ? longest : null;
}

/** A full-width line was cut, so the next line carries on without a space. A shorter line ended at a space. */
function joinLines(lines: DescriptionLine[], width: number | null): string {
  return lines.reduce((joined, line, i) => {
    if (i === 0) return line.text;
    const cut = line.glue || (width !== null && lines[i - 1].text.length === width && !line.leadingSpace);
    return joined + (cut ? "" : " ") + line.text;
  }, "");
}

/** For single-amount columns with no sign, the running balance tells us whether money came in or went out. */
function resolveDirections(rows: StatementRow[], pending: (number | null)[], opening: number | null) {
  let resolved = 0;
  let unresolved = 0;
  for (let i = 0; i < rows.length; i++) {
    const amount = pending[i];
    if (amount === null) continue;
    const current = rows[i].balance;
    const candidates = [i > 0 ? rows[i - 1].balance : opening, i + 1 < rows.length ? rows[i + 1].balance : null];
    let done = false;
    if (current !== null) {
      const prev = candidates[0];
      if (prev !== null && prev !== undefined) {
        if (current - prev === amount) { rows[i].credit = amount; done = true; }
        else if (prev - current === amount) { rows[i].debit = amount; done = true; }
      }
    }
    if (done) resolved++;
    else unresolved++;
  }
  return { resolved, unresolved };
}
