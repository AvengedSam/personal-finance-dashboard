// A PDF statement has no rows or columns, only pieces of text drawn at x,y positions.
// This turns them back into the table the bank printed, so the CSV/Excel parser can read it.
import { isUsableMapping, layoutFingerprint, mappingFromCells } from "./header";
import type { Table } from "./types";

export interface PdfTextItem {
  str: string;
  x: number; // left edge
  y: number; // baseline, measured up from the bottom of the page
  width: number;
  height: number; // roughly the font size
}

/**
 * Put at the start of a wrapped description line that carries on mid-word (the bank cut it at the column
 * edge), so the parser joins it without a space. Invisible and never left in the final text.
 */
export const GLUE = "⁠";

interface Line {
  y: number;
  items: PdfTextItem[];
  height: number;
}

interface Span {
  text: string;
  x0: number;
  x1: number;
}

interface HeaderLayout {
  cells: string[];
  spans: Span[];
  fingerprint: string;
  lineIndex: number;
  lineCount: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const right = (item: PdfTextItem) => item.x + item.width;

/** Groups text pieces that sit on the same baseline into lines, top of the page first. */
export function groupLines(items: PdfTextItem[]): Line[] {
  const visible = items.filter((item) => item.str.trim() !== "");
  if (visible.length === 0) return [];
  const tolerance = Math.max(1.5, median(visible.map((i) => i.height)) * 0.4);
  const sorted = [...visible].sort((a, b) => b.y - a.y || a.x - b.x);
  const lines: Line[] = [];
  for (const item of sorted) {
    const line = lines[lines.length - 1];
    if (line && Math.abs(line.y - item.y) <= tolerance) line.items.push(item);
    else lines.push({ y: item.y, items: [item], height: item.height });
  }
  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
    line.height = median(line.items.map((i) => i.height)) || line.height;
  }
  return lines;
}

/** Joins pieces of text left to right, adding a space only where the PDF left a gap. */
function joinItems(items: PdfTextItem[]): string {
  let text = "";
  let end = -Infinity;
  for (const item of items) {
    const gap = item.x - end;
    if (text && gap > (item.height || 8) * 0.15 && !text.endsWith(" ") && !item.str.startsWith(" ")) text += " ";
    text += item.str;
    end = right(item);
  }
  return text.replace(/\s+/g, " ").trim();
}

/** Blocks of text on one line, split wherever the gap is wider than about a character. */
function spansOf(line: Line): Span[] {
  const groups: { items: PdfTextItem[]; x0: number; x1: number }[] = [];
  for (const item of line.items) {
    const last = groups[groups.length - 1];
    if (last && item.x - last.x1 < (item.height || line.height) * 0.8) {
      last.items.push(item);
      last.x1 = Math.max(last.x1, right(item));
    } else {
      groups.push({ items: [item], x0: item.x, x1: right(item) });
    }
  }
  return groups.map((g) => ({ text: joinItems(g.items), x0: g.x0, x1: g.x1 }));
}

/** Header labels split over two lines ("Withdrawal" above "Amount") are joined where they overlap. */
function mergeHeaderLines(top: Span[], bottom: Span[]): Span[] {
  const merged = top.map((s) => ({ ...s }));
  for (const span of bottom) {
    const above = merged.find((s) => Math.min(s.x1, span.x1) - Math.max(s.x0, span.x0) > 0);
    if (above) {
      above.text = `${above.text} ${span.text}`;
      above.x0 = Math.min(above.x0, span.x0);
      above.x1 = Math.max(above.x1, span.x1);
    } else {
      merged.push({ ...span });
    }
  }
  return merged.sort((a, b) => a.x0 - b.x0);
}

function findHeader(lines: Line[], scanLines = 40): HeaderLayout | null {
  let best: HeaderLayout | null = null;
  let bestScore = 0;
  for (let i = 0; i < Math.min(scanLines, lines.length); i++) {
    const single = spansOf(lines[i]);
    const options: [Span[], number][] = [[single, 1]];
    if (i + 1 < lines.length) options.push([mergeHeaderLines(single, spansOf(lines[i + 1])), 2]);
    for (const [spans, lineCount] of options) {
      const cells = spans.map((s) => s.text);
      const mapping = mappingFromCells(cells);
      if (!isUsableMapping(mapping)) continue;
      const score = Object.keys(mapping).length * 10 - lineCount; // a one-line header wins a tie
      if (score > bestScore) {
        bestScore = score;
        best = { cells, spans, fingerprint: layoutFingerprint(cells), lineIndex: i, lineCount };
      }
    }
  }
  return best;
}

/**
 * Where one column ends and the next begins. Header labels alone aren't enough (a short "Debit" label
 * over wide right-aligned amounts), so it looks for the vertical strip of empty space that runs down
 * the page between the two columns of figures.
 */
function columnBoundaries(spans: Span[], lines: Line[]): number[] | null {
  const rows = lines.map(spansOf).filter((s) => s.length >= 3); // table rows, not titles, footers or wrapped lines
  if (rows.length === 0) return null;
  const width = Math.ceil(Math.max(...rows.flat().map((s) => s.x1), ...spans.map((s) => s.x1))) + 2;
  const used = new Uint16Array(width);
  for (const row of rows) {
    for (const s of row) for (let x = Math.max(0, Math.floor(s.x0)); x < Math.min(width, Math.ceil(s.x1)); x++) used[x]++;
  }
  const allowed = Math.floor(rows.length * 0.02); // a stray line or two can't close a gap
  const hasText = (from: number, to: number) => {
    for (let x = Math.max(0, from); x <= Math.min(width - 1, to); x++) if (used[x] > allowed) return true;
    return false;
  };

  const boundaries: number[] = [];
  for (let k = 0; k < spans.length - 1; k++) {
    const target = (spans[k].x1 + spans[k + 1].x0) / 2; // halfway between the two labels
    const lo = k > 0 ? Math.ceil(boundaries[k - 1]) : 0;
    const hi = k + 2 < spans.length ? Math.floor(spans[k + 2].x0) : width - 1;
    // An empty strip only counts if it has this column's text to its left and the next column's to its
    // right. That rules out the blank space in front of right-aligned amounts.
    let best: number | null = null;
    let start = -1;
    for (let x = lo; x <= hi + 1; x++) {
      const empty = x <= hi && used[x] <= allowed;
      if (empty && start < 0) start = x;
      else if (!empty && start >= 0) {
        const end = x - 1;
        if (hasText(lo, start - 1) && hasText(end + 1, hi)) {
          const centre = (start + end) / 2;
          if (best === null || Math.abs(centre - target) < Math.abs(best - target)) best = centre;
        }
        start = -1;
      }
    }
    let boundary = best ?? target;
    if (k > 0 && boundary <= boundaries[k - 1]) boundary = target;
    boundaries.push(boundary);
  }
  return boundaries;
}

function columnOf(item: PdfTextItem, boundaries: number[]): number {
  const centre = item.x + item.width / 2;
  const index = boundaries.findIndex((b) => centre < b);
  return index < 0 ? boundaries.length : index;
}

// Helvetica/Arial advance widths per 1000 units of font size, for judging whether a wrapped line was cut
// mid-word. Characters not listed are treated as average width.
const NARROW = new Set("ijlI.,:;'|!/\\()[]{} ftr-*");
const WIDE = new Set("mwMW@%&OQGD");
function charWidth(ch: string, fontSize: number): number {
  if (WIDE.has(ch)) return fontSize * (ch === "@" ? 1.02 : 0.85);
  if (NARROW.has(ch)) return fontSize * 0.33;
  if (/[A-Z]/.test(ch)) return fontSize * 0.7;
  return fontSize * 0.56;
}

/** Turns the text of every page into one table: title lines, the header row, then the transactions. */
export function pdfPagesToTable(pages: PdfTextItem[][]): Table {
  const pageLines = pages.map((items) => groupLines(items));

  let headerPage = -1;
  let header: HeaderLayout | null = null;
  for (let p = 0; p < pageLines.length && !header; p++) {
    header = findHeader(pageLines[p]);
    if (header) headerPage = p;
  }
  if (!header) {
    // No header we recognise: hand back each line's blocks of text so the columns can be picked by hand
    return pageLines.flatMap((lines, p) => [...(p > 0 ? [[]] : []), ...lines.map((line) => spansOf(line).map((s) => s.text))]);
  }

  const table: Table = [];
  const description = mappingFromCells(header.cells).description ?? -1;
  let spans = header.spans;
  let boundaries: number[] | null = null;

  pageLines.forEach((lines, p) => {
    if (p < headerPage) {
      lines.forEach((line) => table.push([joinItems(line.items)]));
      return;
    }
    let body = lines;
    if (p === headerPage) {
      lines.slice(0, header.lineIndex).forEach((line) => table.push([joinItems(line.items)]));
      table.push(header.cells);
      body = lines.slice(header.lineIndex + header.lineCount);
    } else {
      table.push([]); // a page break ends any wrapped description
      const repeated = findHeader(lines);
      if (repeated && repeated.fingerprint === header.fingerprint) {
        spans = repeated.spans;
        body = lines.slice(repeated.lineIndex + repeated.lineCount); // also drops the page's own heading
      }
    }
    boundaries = columnBoundaries(spans, body) ?? boundaries ?? spans.slice(1).map((s, k) => (spans[k].x1 + s.x0) / 2);

    const columns = body.map((line) => {
      const cols: PdfTextItem[][] = spans.map(() => []);
      for (const item of line.items) cols[columnOf(item, boundaries as number[])].push(item);
      return cols;
    });
    const gaps = body.slice(1).map((line, i) => body[i].y - line.y);
    const typicalGap = median(gaps);
    const descriptionEdges = columns.flatMap((cols) => (description >= 0 ? cols[description].map(right) : []));
    const columnEdge = descriptionEdges.length ? Math.max(...descriptionEdges) : 0;

    let previous: { cells: string[]; edge: number } | null = null;
    columns.forEach((cols, i) => {
      if (i > 0 && typicalGap > 0 && gaps[i - 1] > typicalGap * 1.8) {
        table.push([]); // a large vertical gap (before a footer or summary) ends the table block
        previous = null;
      }
      const cells = cols.map(joinItems);
      const descriptionItems = description >= 0 ? cols[description] : [];
      const onlyDescription = description >= 0 && cells[description] !== "" && cells.every((c, k) => k === description || c === "");
      if (previous && onlyDescription && previous.cells[description]) {
        const first = cells[description][0];
        const room = columnEdge - previous.edge; // space left on the line above
        if (room < charWidth(first, descriptionItems[0].height) + 0.5) cells[description] = GLUE + cells[description];
      }
      table.push(cells);
      previous = { cells, edge: descriptionItems.length ? Math.max(...descriptionItems.map(right)) : -Infinity };
    });
  });
  return table;
}
