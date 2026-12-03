import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseStatement } from "@/lib/statements";
import { SpendDb } from "@/lib/store/db";
import { importStatement, saveBudgets } from "@/lib/store/store";
import { clearDemoData, isDemoFileName } from "../demo";
import { SAMPLE_LAYOUTS, renderSample } from "../layouts";

const saffron = SAMPLE_LAYOUTS.find((l) => l.id === "saffron")!;
const monsoon = SAMPLE_LAYOUTS.find((l) => l.id === "monsoon")!;

let db: SpendDb;
beforeEach(() => {
  db = new SpendDb(`demo-test-${Math.random()}`);
});
afterEach(async () => {
  await db.delete();
});

describe("demo data", () => {
  it("knows the demo file names", () => {
    expect(isDemoFileName(saffron.fileName)).toBe(true);
    expect(isDemoFileName("my-hdfc-statement.csv")).toBe(false);
  });

  it("clears only the demo statements and leaves your own data", async () => {
    const demoBytes = await renderSample(saffron);
    await importStatement(db, saffron.fileName, demoBytes, await parseStatement(saffron.fileName, demoBytes));

    // A statement of "your own": different rows, under a name that isn't a demo file
    const ownName = "my-own-statement.xlsx";
    const ownBytes = await renderSample(monsoon);
    const own = await importStatement(db, ownName, ownBytes, await parseStatement(ownName, ownBytes));
    await saveBudgets(db, [{ category: "Groceries", amount: 800000 }]);

    expect(await clearDemoData(db)).toBe(1);
    const imports = await db.imports.toArray();
    expect(imports.map((i) => i.fileName)).toEqual([ownName]);
    expect(await db.transactions.count()).toBe(own.added);
    expect(await db.budgets.count()).toBe(1);
    expect(await clearDemoData(db)).toBe(0);
  });
});
