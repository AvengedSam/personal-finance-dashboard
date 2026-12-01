// Turning categorised transactions into the numbers the dashboard shows. All money is in paise.
import { recurring, type Categorised } from "@/lib/categorise/categorise";
import { CATEGORIES } from "@/lib/categorise/categories";

/** Debits with no category yet still count as spending, under this name, until they're reviewed. */
export const NOT_CATEGORISED = "Not categorised yet";

/** Spending that comes round every month whatever you do. Everything else counts as discretionary. */
export const FIXED_CATEGORIES = new Set(["Rent & Home", "Bills & Utilities", "EMI & Loans", "Insurance"]);

export interface MonthSummary {
  month: string; // yyyy-mm
  spend: number;
  income: number;
  invested: number;
  count: number;
  byCategory: Map<string, number>; // spending only
}

const empty = (month: string): MonthSummary => ({ month, spend: 0, income: 0, invested: 0, count: 0, byCategory: new Map() });

/**
 * Spending, income and investing per month. Money back in a spending category (an item you returned and
 * put under Shopping) reduces that category; transfers between your own accounts count for nothing.
 */
export function summariseMonths(items: Categorised[]): Map<string, MonthSummary> {
  const months = new Map<string, MonthSummary>();
  for (const item of items) {
    const month = item.date.slice(0, 7);
    const summary = months.get(month) ?? empty(month);
    months.set(month, summary);
    summary.count++;
    const signed = item.direction === "debit" ? item.amount : -item.amount;
    const type = item.type ?? (item.direction === "debit" ? "expense" : "income");
    if (type === "expense") {
      const category = item.category ?? NOT_CATEGORISED;
      summary.spend += signed;
      summary.byCategory.set(category, (summary.byCategory.get(category) ?? 0) + signed);
    } else if (type === "investment") {
      summary.invested += signed;
    } else if (type === "income") {
      summary.income -= signed;
    }
  }
  return months;
}

export function shiftMonth(month: string, by: number): string {
  const index = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** Every month from first to last, including months with no transactions. */
export function monthRange(first: string, last: string): string[] {
  const out: string[] = [];
  for (let m = first; m <= last; m = shiftMonth(m, 1)) out.push(m);
  return out;
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function monthLabel(month: string, long = true): string {
  return long ? `${MONTH_NAMES[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}` : `${MONTH_NAMES[+month.slice(5, 7) - 1]} ${month.slice(2, 4)}`;
}

/** Share of income not spent. Money invested counts as saved. Null when there was no income. */
export function savingsRate(summary: MonthSummary): number | null {
  return summary.income > 0 ? (summary.income - summary.spend) / summary.income : null;
}

export interface BudgetLine {
  category: string;
  spent: number;
  budget: number | null;
  over: number; // 0 when within budget or there is no budget
}

export interface BudgetStatus {
  lines: BudgetLine[]; // biggest spend first
  budgetTotal: number;
  overTotal: number; // the overspend added up across only the categories that went over
  overCategories: number;
}

export function budgetStatus(summary: MonthSummary | undefined, budgets: Map<string, number>): BudgetStatus {
  const categories = new Set([...(summary?.byCategory.keys() ?? []), ...budgets.keys()]);
  const lines = [...categories]
    .map((category) => {
      const spent = Math.max(0, summary?.byCategory.get(category) ?? 0);
      const budget = budgets.get(category) ?? null;
      return { category, spent, budget, over: budget !== null ? Math.max(0, spent - budget) : 0 };
    })
    .filter((line) => line.spent > 0 || line.budget !== null)
    .sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0));
  const overLines = lines.filter((l) => l.over > 0);
  return {
    lines,
    budgetTotal: [...budgets.values()].reduce((s, b) => s + b, 0),
    overTotal: overLines.reduce((s, l) => s + l.over, 0),
    overCategories: overLines.length,
  };
}

export interface Comparison {
  value: number;
  previous: number | null; // null when there's no data for that month
}

export function compare(summaries: Map<string, MonthSummary>, month: string, pick: (s: MonthSummary) => number, back: number): Comparison {
  const current = summaries.get(month);
  const earlier = summaries.get(shiftMonth(month, -back));
  return { value: current ? pick(current) : 0, previous: earlier && earlier.count > 0 ? pick(earlier) : null };
}

export interface YearOnYearRow {
  category: string;
  recent: number; // the 12 months up to and including the end month
  before: number; // the 12 months before that
}

/** Spending by category over the latest 12 months against the 12 before them, biggest first. */
export function yearOnYear(summaries: Map<string, MonthSummary>, endMonth: string): YearOnYearRow[] {
  const totals = new Map<string, YearOnYearRow>();
  for (let back = 0; back < 24; back++) {
    const summary = summaries.get(shiftMonth(endMonth, -back));
    if (!summary) continue;
    for (const [category, amount] of summary.byCategory) {
      const row = totals.get(category) ?? { category, recent: 0, before: 0 };
      if (back < 12) row.recent += amount;
      else row.before += amount;
      totals.set(category, row);
    }
  }
  return [...totals.values()].filter((r) => r.recent > 0 || r.before > 0).sort((a, b) => b.recent - a.recent);
}

export function fixedAndDiscretionary(summary: MonthSummary | undefined): { fixed: number; discretionary: number } {
  let fixed = 0;
  let discretionary = 0;
  for (const [category, amount] of summary?.byCategory ?? []) {
    if (FIXED_CATEGORIES.has(category)) fixed += amount;
    else discretionary += amount;
  }
  return { fixed: Math.max(0, fixed), discretionary: Math.max(0, discretionary) };
}

export interface PayeeTotal {
  key: string;
  name: string;
  category: string;
  total: number;
  count: number;
}

/** Where your spending went in the chosen months (investments and transfers left out), for the categories that pass the filter. */
export function topPayees(items: Categorised[], months: Set<string>, include: (category: string) => boolean, limit = 10): PayeeTotal[] {
  const totals = new Map<string, PayeeTotal>();
  for (const item of items) {
    if (item.direction !== "debit" || (item.type !== null && item.type !== "expense") || !months.has(item.date.slice(0, 7))) continue;
    const category = item.category ?? NOT_CATEGORISED;
    if (!include(category)) continue;
    const entry = totals.get(item.payeeKey) ?? { key: item.payeeKey, name: item.details.payee || item.details.vpa || item.payeeKey, category, total: 0, count: 0 };
    entry.total += item.amount;
    entry.count++;
    totals.set(item.payeeKey, entry);
  }
  return [...totals.values()].sort((a, b) => b.total - a.total).slice(0, limit);
}

export interface RecurringPayment {
  key: string;
  name: string;
  category: string;
  amount: number; // typical amount
  day: number; // typical day of the month
  lastPaid: string;
}

/** Payments that come round every month: rent, EMIs, SIPs, subscriptions, bills. */
export function recurringPayments(items: Categorised[]): RecurringPayment[] {
  const byPayee = new Map<string, Categorised[]>();
  for (const item of items) {
    if (item.direction !== "debit" || item.type === "transfer") continue;
    const rows = byPayee.get(item.payeeKey) ?? [];
    rows.push(item);
    byPayee.set(item.payeeKey, rows);
  }
  const out: RecurringPayment[] = [];
  for (const [key, rows] of byPayee) {
    const repeat = recurring(rows);
    if (!repeat) continue;
    const last = rows.reduce((a, b) => (b.date > a.date ? b : a));
    out.push({ key, name: last.details.payee || last.details.vpa || key, category: last.category ?? NOT_CATEGORISED, amount: repeat.amount, day: repeat.day, lastPaid: last.date });
  }
  return out.sort((a, b) => b.amount - a.amount);
}

/** The spending categories, in the order the Budgets page lists them. */
export const SPENDING_CATEGORIES: readonly string[] = CATEGORIES.expense;
