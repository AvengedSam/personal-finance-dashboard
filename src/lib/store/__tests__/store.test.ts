import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { categoriseAll } from "@/lib/categorise/categorise";
import { SAMPLE_LAYOUTS, renderSample } from "@/lib/samples/layouts";
import { parseStatement, type ParseResult } from "@/lib/statements";
import type { PdfjsLike } from "@/lib/statements/pdf";
import { SpendDb } from "../db";
import { deleteAllData, importStatement, loadSnapshot, rowKeys, saveLabel } from "../store";

const loadPdfjs = async () => pdfjs as unknown as PdfjsLike;
const saffron = SAMPLE_LAYOUTS.find((l) => l.id === "saffron")!;

let db: SpendDb;
let bytes: Uint8Array;
let parsed: ParseResult;

beforeEach(async () => {
  db = new SpendDb(`test-${Math.random()}`);
  bytes = await renderSample(saffron);
  parsed = await parseStatement(saffron.fileName, bytes, { loadPdfjs });
});

afterEach(async () => {
  await db.delete();
});

function categorised(snapshot: Awaited<ReturnType<typeof loadSnapshot>>) {
  const holders = snapshot.imports.map((i) => i.holderName).filter((n): n is string => Boolean(n));
  return categoriseAll(snapshot.transactions, snapshot.rules, snapshot.histories, { holderNames: holders });
}

describe("rowKeys", () => {
  it("gives every row of a statement its own key", () => {
    expect(new Set(rowKeys(parsed.rows)).size).toBe(parsed.rows.length);
  });

  it("keeps genuinely repeated rows apart when there is no balance or reference", () => {
    const tea = { date: "2026-11-05", valueDate: null, description: "UPI CHAI POINT", debit: 2000, credit: 0, balance: null, reference: null, sourceRow: 1 };
    expect(rowKeys([tea, { ...tea, sourceRow: 2 }])).toEqual(["row|2026-11-05|2000|0||UPICHAIPOINT", "row|2026-11-05|2000|0||UPICHAIPOINT#2"]);
  });
});

describe("importStatement", () => {
  it("saves every transaction and reads the account holder", async () => {
    const outcome = await importStatement(db, saffron.fileName, bytes, parsed);
    expect(outcome).toMatchObject({ added: parsed.rows.length, duplicates: 0, alreadyImported: null });
    const snapshot = await loadSnapshot(db);
    expect(snapshot.transactions).toHaveLength(parsed.rows.length);
    expect(snapshot.imports[0].holderName).toBe("DEMO USER");
  });

  it("recognises the same file uploaded twice", async () => {
    await importStatement(db, saffron.fileName, bytes, parsed);
    const again = await importStatement(db, "renamed.csv", bytes, parsed);
    expect(again.alreadyImported?.fileName).toBe(saffron.fileName);
    expect((await loadSnapshot(db)).transactions).toHaveLength(parsed.rows.length);
  });

  it("adds only the new rows from an overlapping statement", async () => {
    const half = Math.floor(parsed.rows.length / 2);
    const firstPart: ParseResult = { ...parsed, rows: parsed.rows.slice(0, half + 50) };
    const secondPart: ParseResult = { ...parsed, rows: parsed.rows.slice(half - 50) };
    await importStatement(db, "a.csv", new Uint8Array([1]), firstPart);
    const outcome = await importStatement(db, "b.csv", new Uint8Array([2]), secondPart);
    expect(outcome.duplicates).toBe(100);
    expect((await loadSnapshot(db)).transactions).toHaveLength(parsed.rows.length);
  });
});

describe("labels", () => {
  it("stick when the statement is uploaded again", async () => {
    await importStatement(db, saffron.fileName, bytes, parsed);
    let items = categorised(await loadSnapshot(db));
    const sunita = items.filter((i) => i.payeeKey === "SUNITA VERMA");
    expect(sunita[0]).toMatchObject({ category: "Sent to People", review: "new-person" });

    await saveLabel(db, { ids: sunita.map((i) => i.id), payeeKey: "SUNITA VERMA", vpa: sunita[0].details.vpa, category: "Rent & Home", remember: true });
    // Start again from nothing but the rules, as after deleting and re-uploading the statement
    await db.transactions.clear();
    await db.imports.clear();
    await importStatement(db, saffron.fileName, bytes, parsed);

    items = categorised(await loadSnapshot(db));
    const after = items.filter((i) => i.payeeKey === "SUNITA VERMA");
    expect(after.every((i) => i.category === "Rent & Home" && i.source === "rule" && i.review === null)).toBe(true);
  });

  it("change only the chosen rows when not remembered", async () => {
    await importStatement(db, saffron.fileName, bytes, parsed);
    const items = categorised(await loadSnapshot(db));
    const swiggy = items.filter((i) => i.payeeKey === "SWIGGY");
    await saveLabel(db, { ids: [swiggy[0].id], payeeKey: "SWIGGY", vpa: null, category: "Groceries", remember: false });
    const after = categorised(await loadSnapshot(db)).filter((i) => i.payeeKey === "SWIGGY");
    expect(after.filter((i) => i.category === "Groceries")).toHaveLength(1);
    expect(after.filter((i) => i.category === "Food & Dining")).toHaveLength(swiggy.length - 1);
  });

  it("are all removed by Delete all my data", async () => {
    await importStatement(db, saffron.fileName, bytes, parsed);
    await saveLabel(db, { ids: [], payeeKey: "SWIGGY", vpa: null, category: "Groceries", remember: true });
    await deleteAllData(db);
    const snapshot = await loadSnapshot(db);
    expect([snapshot.transactions.length, snapshot.imports.length, snapshot.rules.length, snapshot.histories.length]).toEqual([0, 0, 0, 0]);
  });
});
