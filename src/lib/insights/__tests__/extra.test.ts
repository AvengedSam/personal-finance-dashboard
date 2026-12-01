import { describe, expect, it } from "vitest";
import { categoriseAll } from "@/lib/categorise/categorise";
import { SAMPLE_LAYOUTS, narrationFor, transactionsFor } from "@/lib/samples/layouts";
import type { StoredImport, StoredTxn } from "@/lib/store/db";
import { buildInsights, goalProgress, monthlyBalances, regularTotals, sipsDueForStepUp, spendingPace, upcomingPayments, yearInReview } from "../extra";
import { summariseMonths } from "../insights";

const saffron = SAMPLE_LAYOUTS.find((l) => l.id === "saffron")!;
const truth = transactionsFor(saffron);
const inputs = truth.map((t, i) => ({
  id: String(i),
  date: t.date,
  description: narrationFor("saffron", t).replace(/\s+/g, " ").trim(),
  debit: t.direction === "debit" ? t.paise : 0,
  credit: t.direction === "credit" ? t.paise : 0,
}));
const items = categoriseAll(inputs, [], [], { holderNames: ["DEMO USER"] });
const summaries = summariseMonths(items);

describe("spendingPace", () => {
  it("runs up to the month's total spending on its last day", () => {
    const pace = spendingPace(items, "2026-10");
    const last = pace.current.filter((v): v is number => v !== null);
    expect(last[last.length - 1]).toBe(summaries.get("2026-10")!.spend);
    expect(pace.previous[pace.previous.length - 1]).toBe(summaries.get("2026-09")!.spend);
  });
});

describe("upcomingPayments", () => {
  it("lists rent and subscriptions due in the next 30 days", () => {
    const due = upcomingPayments(items, "2026-12-01");
    const names = due.map((d) => d.name);
    expect(names).toEqual(expect.arrayContaining(["VIKRAM DESAI", "NETFLIX"]));
    expect(due.every((d) => d.inDays >= 0 && d.inDays <= 30)).toBe(true);
    expect(due.find((d) => d.name === "VIKRAM DESAI")?.due).toBe("2026-12-05");
  });

  it("adds up subscriptions", () => {
    expect(regularTotals(items).subscriptions).toBe((649 + 119) * 100);
  });
});

describe("buildInsights", () => {
  it("gives a few plain-English notes for the month", () => {
    const notes = buildInsights(items, summaries, "2026-11", new Map());
    expect(notes.length).toBeGreaterThan(0);
    expect(notes.length).toBeLessThanOrEqual(5);
    expect(notes.some((n) => n.text.startsWith("Your biggest payment"))).toBe(true);
  });
});

describe("monthlyBalances", () => {
  it("ends each month on the statement's closing balance", () => {
    let balance = saffron.openingRupees * 100;
    const txns: StoredTxn[] = truth.map((t, i) => {
      balance += t.direction === "credit" ? t.paise : -t.paise;
      return { id: String(i), date: t.date, valueDate: null, description: "", debit: 0, credit: 0, balance, reference: null, importId: 1, seq: i };
    });
    const imports: StoredImport[] = [{ id: 1, fileHash: "x", fileName: "x", importedAt: "", holderName: null, rows: 0, added: 0, duplicates: 0, from: null, to: null, accountKey: "a" }];
    const [nov] = monthlyBalances(txns, imports, ["2026-11"]);
    expect(nov).toBe(balance);
  });
});

describe("goalProgress", () => {
  it("counts what was kept since the goal started", () => {
    const progress = goalProgress({ name: "Trip", target: 100000_00, startMonth: "2026-06", targetMonth: "2027-05", createdAt: "" }, summaries, "2026-11");
    const kept = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"].reduce((s, m) => s + summaries.get(m)!.income - summaries.get(m)!.spend, 0);
    expect(progress.saved).toBe(Math.max(0, kept));
    expect(progress.monthsLeft).toBe(6);
  });
});

describe("yearInReview", () => {
  it("adds up the calendar year", () => {
    const review = yearInReview(items, summaries, "2025");
    const spent = [...summaries.entries()].filter(([m]) => m.startsWith("2025")).reduce((s, [, v]) => s + v.spend, 0);
    expect(review.spent).toBe(spent);
    expect(review.months).toBe(12);
    expect(review.topCategories[0].category).toBe("Rent & Home");
    expect(review.payments).toBeGreaterThan(300);
  });
});

describe("regular payments", () => {
  it("leave out an EMI that ended and a payment made only every quarter", () => {
    const due = upcomingPayments(items, "2026-12-01").map((d) => d.name);
    expect(due).not.toContain("BAJAJ FINANCE LTD");
    expect(due).not.toContain("GREEN VALLEY APARTMENTS");
  });
});

describe("regular payments after a step-up", () => {
  it("still count a SIP that went from 5,000 to 7,500 a year ago, at its new amount", () => {
    const sip = upcomingPayments(items, "2026-12-01").find((d) => d.name === "BSE STAR MF");
    expect(sip?.amount).toBe(7500_00);
    expect(sip?.due).toBe("2026-12-10");
  });
});

describe("sipsDueForStepUp", () => {
  it("nudges once a SIP has stayed the same for 12 payments in a row", () => {
    expect(sipsDueForStepUp(items, "2026-11")).toEqual([{ name: "BSE STAR MF", amount: 7500_00, count: 1, months: 12 }]);
  });

  it("stays quiet before the 12th payment at the same amount", () => {
    expect(sipsDueForStepUp(items, "2026-10")).toEqual([]);
  });

  it("puts the nudge first in the insights", () => {
    const [first] = buildInsights(items, summaries, "2026-11", new Map());
    expect(first).toEqual({ tone: "nudge", text: "Your ₹7,500 SIP to BSE STAR MF hasn't gone up in 12 months. Time to step it up?" });
  });

  it("counts the same SIP from two bank accounts as two SIPs, not one bigger one", () => {
    const twice = [...items, ...items.filter((i) => i.category === "SIP & Mutual Funds").map((i) => ({ ...i, id: `b${i.id}` }))];
    expect(sipsDueForStepUp(twice, "2026-11")).toEqual([{ name: "BSE STAR MF", amount: 7500_00, count: 2, months: 12 }]);
    expect(buildInsights(twice, summaries, "2026-11", new Map())[0].text).toBe("Your 2 SIPs of ₹7,500 to BSE STAR MF haven't gone up in 12 months. Time to step them up?");
  });
});
