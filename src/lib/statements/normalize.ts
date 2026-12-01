// Turning the many ways banks write dates and amounts into one shape.

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8,
  sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

/** Day-first is the norm in India, so it is the default when a date could be read either way. */
export type DateOrder = "dmy" | "mdy";

export function toIsoDate(y: number, m: number, d: number): string | null {
  if (y < 100) y += y < 70 ? 2000 : 1900;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null; // e.g. 31/02
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

function monthFromName(name: string): number | null {
  return MONTHS[name.toLowerCase().slice(0, 4)] ?? MONTHS[name.toLowerCase().slice(0, 3)] ?? null;
}

const NUMERIC_DATE = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/;

/** Reads a date written in any of the formats Indian banks use. Returns ISO yyyy-mm-dd, or null. */
export function parseDate(raw: unknown, order: DateOrder = "dmy"): string | null {
  if (raw === null || raw === undefined) return null;
  // Drop a time part ("01/12/2026 10:22:31", "2026-12-01T00:00:00")
  const s = String(raw).trim().replace(/[T\s]+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?.*$/i, "").trim();
  if (!s) return null;

  let m = s.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return toIsoDate(+m[1], +m[2], +m[3]);

  m = s.match(NUMERIC_DATE);
  if (m) {
    const [a, b, y] = [+m[1], +m[2], +m[3]];
    return order === "dmy" ? toIsoDate(y, b, a) : toIsoDate(y, a, b);
  }

  // 05-Dec-2024, 05 Dec 24, 5 December 2024
  m = s.match(/^(\d{1,2})[\s\-/.]+([A-Za-z]{3,9})[\s\-/.,]+(\d{2,4})$/);
  if (m) {
    const mon = monthFromName(m[2]);
    return mon ? toIsoDate(+m[3], mon, +m[1]) : null;
  }

  // Dec 05, 2024
  m = s.match(/^([A-Za-z]{3,9})[\s\-/.]+(\d{1,2})[\s\-/.,]+(\d{2,4})$/);
  if (m) {
    const mon = monthFromName(m[1]);
    return mon ? toIsoDate(+m[3], mon, +m[2]) : null;
  }

  // An Excel serial number that slipped through as text (whole numbers only, 2000 to 2050),
  // so amounts like "65000.00" in a summary row are never read as dates
  m = s.match(/^(\d{5})$/);
  if (m) {
    const serial = +m[1];
    if (serial >= 36526 && serial <= 54789) return excelSerialToIso(serial);
  }
  return null;
}

/**
 * Excel's day number (days since 30 Dec 1899) to yyyy-mm-dd. Calendar arithmetic only, in UTC, so the
 * reader's timezone never shifts the day. A fraction (the time of day) is dropped, not converted.
 */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 1) return null;
  const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(serial) * 86400000);
  return toIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Looks at a column of dates and decides whether they are day-first or month-first. */
export function detectDateOrder(values: string[]): DateOrder {
  let dayFirst = false;
  let monthFirst = false;
  for (const v of values) {
    const m = String(v).trim().match(NUMERIC_DATE);
    if (!m) continue;
    if (+m[1] > 12) dayFirst = true;
    if (+m[2] > 12) monthFirst = true;
  }
  return monthFirst && !dayFirst ? "mdy" : "dmy";
}

export interface ParsedAmount {
  paise: number; // signed
  marker: "CR" | "DR" | null; // a trailing "Cr"/"Dr", when the bank writes one
}

/** Reads "1,23,456.00", "₹ 450", "(120.50)", "2,000.00 Cr", "-75" and similar. */
export function parseAmount(raw: unknown): ParsedAmount | null {
  if (raw === null || raw === undefined) return null;
  let s = String(raw).trim();
  if (!s || /^[-–—.\s]+$/.test(s)) return null;

  let marker: ParsedAmount["marker"] = null;
  const tail = s.match(/\s*\(?\b(cr|dr)\b\.?\)?\s*$/i);
  if (tail && tail.index !== undefined) {
    marker = tail[1].toUpperCase() as "CR" | "DR";
    s = s.slice(0, tail.index).trim();
  }

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/₹|rs\.?|inr/gi, "").replace(/[,\s]/g, "");
  if (s.startsWith("-")) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith("+")) {
    s = s.slice(1);
  }
  if (s.endsWith("-")) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (!/^\d+(\.\d+)?$/.test(s) && !/^\.\d+$/.test(s)) return null;

  const paise = Math.round(parseFloat(s) * 100);
  return { paise: negative ? -paise : paise, marker };
}

/** Lower-case, punctuation-free text, used to compare header cells. */
export function normaliseLabel(cell: string): string {
  return String(cell ?? "")
    .toLowerCase()
    .replace(/[\r\n]+/g, " ")
    .replace(/[^a-z0-9/ ]+/g, " ")
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s+/g, " ")
    .trim();
}
