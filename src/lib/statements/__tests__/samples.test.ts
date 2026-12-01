// The end-to-end check: each made-up bank's statement, read back by the universal reader,
// must give exactly the transactions the generator wrote.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { beforeAll, describe, expect, it } from "vitest";
import { SAMPLE_LAYOUTS, narrationFor, renderSample, transactionsFor, type NarrationStyle } from "@/lib/samples/layouts";
import { parseStatement, type ParseResult } from "../index";
import type { PdfjsLike } from "../pdf";

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const loadPdfjs = async () => pdfjs as unknown as PdfjsLike;

describe.each(SAMPLE_LAYOUTS)("$bank sample", (layout) => {
  const truth = transactionsFor(layout);
  const options = { loadPdfjs, password: layout.password };
  let result: ParseResult;

  beforeAll(async () => {
    result = await parseStatement(layout.fileName, await renderSample(layout), options);
  }, 60_000);

  it("reads every transaction", () => {
    expect(result.rows).toHaveLength(truth.length);
  });

  it("matches dates, amounts and descriptions row by row", () => {
    result.rows.forEach((row, i) => {
      const t = truth[i];
      expect(row.date).toBe(t.date);
      expect(row.debit).toBe(t.direction === "debit" ? t.paise : 0);
      expect(row.credit).toBe(t.direction === "credit" ? t.paise : 0);
      expect(row.description).toBe(tidy(narrationFor(layout.id as NarrationStyle, t)));
    });
  });

  it("totals money in and out", () => {
    const debit = truth.filter((t) => t.direction === "debit").reduce((s, t) => s + t.paise, 0);
    const credit = truth.filter((t) => t.direction === "credit").reduce((s, t) => s + t.paise, 0);
    expect(result.totals).toEqual({ debit, credit });
  });

  it("passes the running-balance check", () => {
    expect(result.check.status).toBe("ok");
    expect(result.check.matched).toBe(result.check.checked);
    expect(result.check.order).toBe(layout.id === "monsoon" ? "newest-first" : "oldest-first");
  });

  it("gets the period right", () => {
    expect(result.period).toEqual({ from: truth[0].date, to: truth[truth.length - 1].date });
  });

  it("matches the committed file in public/samples", async () => {
    const file = new Uint8Array(readFileSync(join(process.cwd(), "public", "samples", layout.fileName)));
    const committed = await parseStatement(layout.fileName, file, options);
    const pick = (r: ParseResult["rows"][number]) => [r.date, r.debit, r.credit, r.balance, r.description];
    expect(committed.rows.map(pick)).toEqual(result.rows.map(pick));
  }, 60_000);
});

it("reads the opening balance rows", async () => {
  for (const id of ["peacock", "lotus"]) {
    const layout = SAMPLE_LAYOUTS.find((l) => l.id === id)!;
    const result = await parseStatement(layout.fileName, await renderSample(layout), { loadPdfjs, password: layout.password });
    expect(result.openingBalance).toBe(layout.openingRupees * 100);
  }
}, 60_000);
