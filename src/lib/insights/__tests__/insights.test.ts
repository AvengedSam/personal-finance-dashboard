import { describe, expect, it } from "vitest";
import { categoriseAll } from "@/lib/categorise/categorise";
import { SAMPLE_LAYOUTS, narrationFor, transactionsFor } from "@/lib/samples/layouts";
import {
  NOT_CATEGORISED,
  budgetStatus,
  compare,
  monthRange,
  recurringPayments,
  savingsRate,
  shiftMonth,
  summariseMonths,
  topPayees,
  yearOnYear,
  type MonthSummary,
} from "../insights";

const saffron = SAMPLE_LAYOUTS.find((l) => l.id === "saffron")!;
const truth = transactionsFor(saffron);
const items = categoriseAll(
  truth.map((t, i) => ({
    id: String(i),
    date: t.date,
    description: narrationFor("saffron", t).replace(/\s+/g, " ").trim(),
    debit: t.direction === "debit" ? t.paise : 0,
    credit: t.direction === "credit" ? t.paise : 0,
  })),
  [],
  [],
  { holderNames: ["DEMO USER"] },
);
const summaries = summariseMonths(items);

const summary = (byCategory: Record<string, number>, extra: Partial<MonthSummary> = {}): MonthSummary => ({
  month: "2026-11",
  spend: Object.values(byCategory).reduce((s, v) => s + v, 0),
  income: 0,
  invested: 0,
  count: 1,
  byCategory: new Map(Object.entries(byCategory)),
  ...extra,
});

describe("summariseMonths", () => {
  it("matches the generator's spending, income and investing for every month", () => {
    const expected = new Map<string, { spend: number; income: number; invested: number }>();
    for (const t of truth) {
      const m = expected.get(t.date.slice(0, 7)) ?? { spend: 0, income: 0, invested: 0 };
      if (t.expected.type === "expense") m.spend += t.paise;
      if (t.expected.type === "income") m.income += t.paise;
      if (t.expected.type === "investment") m.invested += t.paise;
      expected.set(t.date.slice(0, 7), m);
    }
    expect(summaries.size).toBe(24);
    for (const [month, want] of expected) {
      const got = summaries.get(month)!;
      expect({ spend: got.spend, income: got.income, invested: got.invested }).toEqual(want);
    }
  });

  it("counts an uncategorised payment as spending until it's reviewed", () => {
    const [unknown] = categoriseAll([{ id: "x", date: "2026-11-05", description: "UPI/DR/412345678901/SRI LAKSHMI ENTERPRISES/YESB/q987654321@ybl/UPI", debit: 34000, credit: 0 }], [], [], { holderNames: [] });
    const result = summariseMonths([unknown]).get("2026-11")!;
    expect(result.spend).toBe(34000);
    expect(result.byCategory.get(NOT_CATEGORISED)).toBe(34000);
  });

  it("leaves transfers to yourself out of everything", () => {
    const [own] = categoriseAll([{ id: "x", date: "2026-11-05", description: "IMPS/P2A/412345678901/DEMO USER/self", debit: 500000, credit: 0 }], [], [], { holderNames: ["DEMO USER"] });
    expect(summariseMonths([own]).get("2026-11")).toMatchObject({ spend: 0, income: 0, invested: 0 });
  });
});

describe("months", () => {
  it("steps across year ends", () => {
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2025-12", 13)).toBe("2027-01");
    expect(monthRange("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  });

  it("compares with last month and the same month last year", () => {
    const nov = compare(summaries, "2026-11", (s) => s.spend, 1);
    expect(nov.previous).toBe(summaries.get("2026-10")!.spend);
    expect(compare(summaries, "2024-12", (s) => s.spend, 12).previous).toBeNull();
  });
});

describe("budgetStatus", () => {
  it("adds up only the overspend in categories that went over", () => {
    const status = budgetStatus(summary({ "Food & Dining": 1200000, Groceries: 500000, Shopping: 300000 }), new Map([
      ["Food & Dining", 1000000], // over by 2,000
      ["Groceries", 600000], // under by 1,000, which doesn't offset anything
      ["Travel", 400000], // budgeted, nothing spent
    ]));
    expect(status).toMatchObject({ overTotal: 200000, overCategories: 1, budgetTotal: 2000000 });
    expect(status.lines.map((l) => l.category)).toEqual(["Food & Dining", "Groceries", "Shopping", "Travel"]);
    expect(status.lines.find((l) => l.category === "Shopping")).toMatchObject({ budget: null, over: 0 });
  });
});

describe("savingsRate", () => {
  it("is the share of income not spent", () => {
    expect(savingsRate(summary({ Groceries: 6000000 }, { income: 10000000 }))).toBeCloseTo(0.4);
    expect(savingsRate(summary({ Groceries: 100 }))).toBeNull();
  });
});

describe("yearOnYear", () => {
  it("splits two years into the latest 12 months and the 12 before", () => {
    const rows = yearOnYear(summaries, "2026-11");
    const rent = rows.find((r) => r.category === "Rent & Home")!;
    const rentIn = (from: string, to: string) =>
      truth.filter((t) => t.expected.category === "Rent & Home" && t.date.slice(0, 7) >= from && t.date.slice(0, 7) <= to).reduce((s, t) => s + t.paise, 0);
    expect(rent).toEqual({ category: "Rent & Home", recent: rentIn("2025-12", "2026-11"), before: rentIn("2024-12", "2025-11") });
  });
});

describe("payees", () => {
  it("ranks who got the most money", () => {
    const months = new Set(monthRange("2025-12", "2026-11"));
    const include = (c: string) => c !== "Sent to People" && c !== "Rent & Home";
    const [top] = topPayees(items, months, include);
    const totals = new Map<string, number>();
    for (const t of truth) {
      if (t.direction === "debit" && t.expected.type === "expense" && include(t.expected.category) && months.has(t.date.slice(0, 7))) {
        totals.set(t.payee, (totals.get(t.payee) ?? 0) + t.paise);
      }
    }
    const [expectedName] = [...totals.entries()].sort((a, b) => b[1] - a[1])[0];
    expect(top.name).toBe(expectedName);
  });

  it("finds payments that come round every month", () => {
    const names = recurringPayments(items).map((r) => r.name);
    expect(names).toEqual(expect.arrayContaining(["VIKRAM DESAI", "SUNITA VERMA", "NETFLIX", "SPOTIFY", "ACT FIBERNET", "AIRTEL"]));
    expect(names).not.toContain("SWIGGY");
  });
});
