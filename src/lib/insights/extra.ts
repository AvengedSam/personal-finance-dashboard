// The numbers behind the newer dashboard pieces: spending pace, what's coming up, SIP nudges,
// plain-English insights, bank balance over time, savings goals and the year in review.
// All money is in paise; dates are yyyy-mm-dd text, never converted through a timezone.
import type { Categorised } from "@/lib/categorise/categorise";
import type { StoredGoal, StoredImport, StoredTxn } from "@/lib/store/db";
import { NOT_CATEGORISED, monthLabel, recurringPayments, shiftMonth, type MonthSummary, type RecurringPayment } from "./insights";

const money = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
const daysIn = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();

/** Signed spending of one transaction: a debit adds, money back in a spending category takes away. */
function spendOf(item: Categorised): number {
  const type = item.type ?? (item.direction === "debit" ? "expense" : "income");
  if (type !== "expense") return 0;
  return item.direction === "debit" ? item.amount : -item.amount;
}

export interface Pace {
  days: number; // days shown on the axis
  current: (number | null)[]; // running total for this month, null after its last transaction day
  previous: number[]; // running total for the month before
  lastDay: number; // last day of this month with data
}

/** Running total of spending day by day, this month against the month before. */
export function spendingPace(items: Categorised[], month: string): Pace {
  const before = shiftMonth(month, -1);
  const daily = (m: string) => {
    const out = new Array(daysIn(m)).fill(0) as number[];
    for (const item of items) if (item.date.startsWith(m)) out[+item.date.slice(8, 10) - 1] += spendOf(item);
    return out;
  };
  const running = (values: number[]) => values.reduce<number[]>((acc, v) => [...acc, (acc[acc.length - 1] ?? 0) + v], []);
  const thisMonth = items.filter((i) => i.date.startsWith(month));
  const lastDay = thisMonth.length ? Math.max(...thisMonth.map((i) => +i.date.slice(8, 10))) : 0;
  const days = Math.max(daysIn(month), daysIn(before));
  const current = running(daily(month)).map((v, i) => (i < lastDay ? v : null));
  const previous = running(daily(before));
  return { days, current: [...current, ...new Array(days - current.length).fill(null)], previous, lastDay };
}

export interface Upcoming extends RecurringPayment {
  due: string; // yyyy-mm-dd
  inDays: number;
}

/** Today's date as yyyy-mm-dd from the device's calendar, without any timezone arithmetic. */
export function todayIso(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

const dayNumber = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;

/** Regular payments still going: paid in the last two months of the statements (an EMI that ended drops out). */
export function activeRegularPayments(items: Categorised[]): RecurringPayment[] {
  const latest = items.reduce((a, b) => (b.date > a ? b.date : a), "").slice(0, 7);
  if (!latest) return [];
  return recurringPayments(items).filter((r) => r.lastPaid.slice(0, 7) >= shiftMonth(latest, -1));
}

/** Regular payments due in the next `window` days, soonest first, from the monthly pattern of each one. */
export function upcomingPayments(items: Categorised[], today: string, window = 30): Upcoming[] {
  const out: Upcoming[] = [];
  for (const r of activeRegularPayments(items)) {
    for (const month of [today.slice(0, 7), shiftMonth(today.slice(0, 7), 1)]) {
      const due = `${month}-${String(Math.min(r.day, daysIn(month))).padStart(2, "0")}`;
      const inDays = dayNumber(due) - dayNumber(today);
      if (inDays >= 0 && inDays <= window && due > r.lastPaid) {
        out.push({ ...r, due, inDays });
        break;
      }
    }
  }
  return out.sort((a, b) => a.inDays - b.inDays || b.amount - a.amount);
}

/** What all the regular payments add up to in a month, and the part that is subscriptions. */
export function regularTotals(items: Categorised[]): { all: number; subscriptions: number } {
  const regular = activeRegularPayments(items);
  return {
    all: regular.reduce((s, r) => s + r.amount, 0),
    subscriptions: regular.filter((r) => r.category === "Entertainment & Subscriptions").reduce((s, r) => s + r.amount, 0),
  };
}

export const SIP_CATEGORY = "SIP & Mutual Funds";

export interface SipNudge {
  name: string;
  amount: number; // monthly amount of each SIP
  count: number; // SIPs of this amount to this payee (one per mandate, say from two bank accounts)
  months: number; // monthly payments in a row at this amount
}

/**
 * SIPs that have stayed at the same monthly amount for 12 payments in a row or more, as of `month`.
 * A SIP is a payee and an amount paid every month; after a step-up the new amount starts a new run, and
 * the old one stops. A SIP not paid this month or last month has stopped and is left out.
 */
export function sipsDueForStepUp(items: Categorised[], month: string): SipNudge[] {
  const index = (m: string) => +m.slice(0, 4) * 12 + +m.slice(5, 7);
  // payee|amount -> month -> how many payments of that amount
  const series = new Map<string, { name: string; amount: number; months: Map<string, number> }>();
  for (const item of items) {
    const m = item.date.slice(0, 7);
    if (item.category !== SIP_CATEGORY || item.direction !== "debit" || m > month) continue;
    const key = `${item.payeeKey}|${item.amount}`;
    const entry = series.get(key) ?? { name: "", amount: item.amount, months: new Map<string, number>() };
    entry.name = item.details.payee || item.details.vpa || item.payeeKey;
    entry.months.set(m, (entry.months.get(m) ?? 0) + 1);
    series.set(key, entry);
  }
  const out: SipNudge[] = [];
  for (const { name, amount, months } of series.values()) {
    const latest = [...months.keys()].sort().pop()!;
    if (index(month) - index(latest) > 1) continue;
    let run = 0;
    let count = Infinity;
    for (let m = latest; months.has(m); m = shiftMonth(m, -1)) {
      run++;
      count = Math.min(count, months.get(m)!);
    }
    if (run >= 12) out.push({ name, amount, count, months: run });
  }
  return out.sort((x, y) => y.amount * y.count - x.amount * x.count);
}

export interface Insight {
  tone: "good" | "bad" | "info" | "nudge";
  text: string;
  category?: string; // for a link to that category's page
}

/** A handful of plain-English observations about the month, most useful first. */
export function buildInsights(items: Categorised[], summaries: Map<string, MonthSummary>, month: string, budgets: Map<string, number>): Insight[] {
  const out: (Insight & { weight: number })[] = [];
  const summary = summaries.get(month);
  if (!summary) return [];

  // Categories well above or below their usual level
  const history = [1, 2, 3, 4, 5, 6].map((back) => summaries.get(shiftMonth(month, -back))).filter((s): s is MonthSummary => Boolean(s));
  if (history.length >= 3) {
    for (const [category, spent] of summary.byCategory) {
      if (category === NOT_CATEGORISED) continue;
      const average = history.reduce((s, h) => s + Math.max(0, h.byCategory.get(category) ?? 0), 0) / history.length;
      if (average < 100000 && spent < 100000) continue; // ignore categories under ₹1,000
      const change = average > 0 ? (spent - average) / average : null;
      if (change !== null && change >= 0.3) {
        out.push({ tone: "bad", weight: spent - average, category, text: `${category} is ${Math.round(change * 100)}% above your 6-month average (${money(spent)} against ${money(average)}).` });
      } else if (change !== null && change <= -0.3) {
        out.push({ tone: "good", weight: (average - spent) * 0.8, category, text: `${category} is ${Math.round(-change * 100)}% below your 6-month average (${money(spent)} against ${money(average)}).` });
      }
    }
  }

  // New regular payments, first seen in the last two months
  for (const r of recurringPayments(items)) {
    const first = items.filter((i) => i.payeeKey === r.key && i.direction === "debit").reduce((a, b) => (b.date < a ? b.date : a), "9999");
    if (first.slice(0, 7) >= shiftMonth(month, -2) && first.slice(0, 7) <= month) {
      out.push({ tone: "info", weight: r.amount * 3, text: `New regular payment: ${r.name}, about ${money(r.amount)} a month.` });
    }
  }

  // The biggest single payment
  const monthItems = items.filter((i) => i.date.startsWith(month));
  const biggest = monthItems.filter((i) => i.direction === "debit" && i.type === "expense").sort((a, b) => b.amount - a.amount)[0];
  if (biggest) {
    out.push({ tone: "info", weight: biggest.amount * 0.5, category: biggest.category ?? undefined, text: `Your biggest payment was ${money(biggest.amount)} to ${biggest.details.payee || "a payee"} on ${+biggest.date.slice(8, 10)} ${monthLabel(month).slice(0, 3)}.` });
  }

  // Money sent to people
  const toPeople = monthItems.filter((i) => i.category === "Sent to People" && i.direction === "debit");
  if (toPeople.length >= 3) {
    const people = new Set(toPeople.map((i) => i.payeeKey)).size;
    out.push({ tone: "info", weight: toPeople.reduce((s, i) => s + i.amount, 0) * 0.3, category: "Sent to People", text: `You sent ${money(toPeople.reduce((s, i) => s + i.amount, 0))} to ${people} ${people === 1 ? "person" : "people"} in ${toPeople.length} payments.` });
  }

  // Savings rate against last month
  const previous = summaries.get(shiftMonth(month, -1));
  if (summary.income > 0 && previous && previous.income > 0) {
    const rate = (summary.income - summary.spend) / summary.income;
    const before = (previous.income - previous.spend) / previous.income;
    const points = Math.round((rate - before) * 100);
    if (Math.abs(points) >= 5) {
      out.push({ tone: points > 0 ? "good" : "bad", weight: Math.abs(points) * 100000, text: `You kept ${Math.round(rate * 100)}% of your income, ${Math.abs(points)} points ${points > 0 ? "more" : "less"} than last month.` });
    }
  }

  // Budgets
  const over = [...budgets.entries()].filter(([c, b]) => (summary.byCategory.get(c) ?? 0) > b);
  if (over.length) {
    const total = over.reduce((s, [c, b]) => s + (summary.byCategory.get(c) ?? 0) - b, 0);
    out.push({ tone: "bad", weight: total * 2, text: `Over budget by ${money(total)} in ${over.length} ${over.length === 1 ? "category" : "categories"}: ${over.map(([c]) => c).join(", ")}.` });
  }

  // A nudge to step up SIPs that haven't gone up in a year. It always shows, at the top.
  const nudges: Insight[] = [];
  const sips = sipsDueForStepUp(items, month);
  const sipCount = sips.reduce((n, x) => n + x.count, 0);
  if (sipCount === 1) {
    nudges.push({ tone: "nudge", text: `Your ${money(sips[0].amount)} SIP to ${sips[0].name} hasn't gone up in ${sips[0].months} months. Time to step it up?` });
  } else if (sips.length === 1) {
    nudges.push({ tone: "nudge", text: `Your ${sipCount} SIPs of ${money(sips[0].amount)} to ${sips[0].name} haven't gone up in ${sips[0].months} months. Time to step them up?` });
  } else if (sips.length > 1) {
    const total = sips.reduce((s, x) => s + x.amount * x.count, 0);
    nudges.push({ tone: "nudge", text: `${sipCount} of your SIPs (${money(total)} a month together) haven't gone up in ${Math.min(...sips.map((x) => x.months))} months or more. Time to step them up?` });
  }

  const rest = out.sort((a, b) => b.weight - a.weight).slice(0, 5 - nudges.length).map((n) => ({ tone: n.tone, text: n.text, category: n.category }));
  return [...nudges, ...rest];
}

/**
 * Money in the bank at the end of each month: each account's closing balance (the last row of the month,
 * in statement order), carried forward through months with no transactions, added across accounts.
 * Statements with the same bank layout and account holder count as one account.
 */
export function monthlyBalances(transactions: StoredTxn[], imports: StoredImport[], months: string[]): (number | null)[] {
  const accountOf = new Map(imports.map((i) => [i.id, i.accountKey ?? `import-${i.id}`]));
  const order = new Map(imports.map((i, index) => [i.id, index]));
  const closing = new Map<string, Map<string, { rank: [string, number, number]; balance: number }>>();
  for (const t of transactions) {
    if (t.balance === null) continue;
    const account = accountOf.get(t.importId) ?? `import-${t.importId}`;
    const month = t.date.slice(0, 7);
    const rank: [string, number, number] = [t.date, order.get(t.importId) ?? 0, t.seq ?? 0];
    if (!closing.has(account)) closing.set(account, new Map());
    const byMonth = closing.get(account)!;
    const current = byMonth.get(month);
    const later = !current || rank[0] > current.rank[0] || (rank[0] === current.rank[0] && (rank[1] > current.rank[1] || (rank[1] === current.rank[1] && rank[2] > current.rank[2])));
    if (later) byMonth.set(month, { rank, balance: t.balance });
  }
  return months.map((month) => {
    let total = 0;
    let any = false;
    for (const byMonth of closing.values()) {
      const known = [...byMonth.keys()].filter((m) => m <= month).sort();
      if (!known.length) continue;
      total += byMonth.get(known[known.length - 1])!.balance;
      any = true;
    }
    return any ? total : null;
  });
}

export interface GoalProgress {
  saved: number; // money kept since the start month, never below zero
  fraction: number;
  monthsLeft: number;
  neededPerMonth: number;
  averageKept: number; // per month so far
  onTrack: boolean;
}

/** Progress uses everything kept (income minus spending, investing counts as kept) since the goal started. */
export function goalProgress(goal: StoredGoal, summaries: Map<string, MonthSummary>, latestMonth: string): GoalProgress {
  const months = [...summaries.keys()].filter((m) => m >= goal.startMonth && m <= latestMonth);
  const kept = months.reduce((s, m) => s + ((summaries.get(m)?.income ?? 0) - (summaries.get(m)?.spend ?? 0)), 0);
  const saved = Math.max(0, kept);
  const monthsLeft = Math.max(0, (+goal.targetMonth.slice(0, 4) - +latestMonth.slice(0, 4)) * 12 + (+goal.targetMonth.slice(5, 7) - +latestMonth.slice(5, 7)));
  const remaining = Math.max(0, goal.target - saved);
  const neededPerMonth = monthsLeft > 0 ? remaining / monthsLeft : remaining;
  const averageKept = months.length ? kept / months.length : 0;
  return { saved, fraction: goal.target > 0 ? saved / goal.target : 0, monthsLeft, neededPerMonth, averageKept, onTrack: remaining === 0 || averageKept >= neededPerMonth };
}

export interface YearReview {
  year: string;
  months: number;
  spent: number;
  income: number;
  kept: number;
  invested: number;
  biggestMonth: { month: string; spent: number } | null;
  quietestMonth: { month: string; spent: number } | null;
  topCategories: { category: string; spent: number; share: number }[];
  topPlaces: { name: string; spent: number; count: number }[];
  mostVisited: { name: string; count: number } | null;
  biggestPayment: { name: string; amount: number; date: string } | null;
  payments: number;
  upiPayments: number;
  busiestWeekday: { day: string; spent: number } | null;
  peoplePaid: number;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function yearInReview(items: Categorised[], summaries: Map<string, MonthSummary>, year: string): YearReview {
  const months = [...summaries.keys()].filter((m) => m.startsWith(year)).sort();
  const sum = (pick: (s: MonthSummary) => number) => months.reduce((s, m) => s + pick(summaries.get(m)!), 0);
  const spent = sum((s) => s.spend);
  const income = sum((s) => s.income);
  const byMonth = months.map((m) => ({ month: m, spent: summaries.get(m)!.spend })).sort((a, b) => b.spent - a.spent);

  const categories = new Map<string, number>();
  for (const m of months) for (const [c, v] of summaries.get(m)!.byCategory) categories.set(c, (categories.get(c) ?? 0) + v);
  const topCategories = [...categories.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([category, value]) => ({ category, spent: value, share: spent > 0 ? value / spent : 0 }));

  const yearItems = items.filter((i) => i.date.startsWith(year));
  const spends = yearItems.filter((i) => i.direction === "debit" && i.type === "expense");
  const places = new Map<string, { name: string; spent: number; count: number }>();
  for (const i of spends) {
    if (i.category === "Sent to People" || i.category === "Rent & Home" || i.category === "Cash Withdrawal") continue;
    const p = places.get(i.payeeKey) ?? { name: i.details.payee || i.payeeKey, spent: 0, count: 0 };
    p.spent += i.amount;
    p.count++;
    places.set(i.payeeKey, p);
  }
  const placeList = [...places.values()];
  const weekday = new Array(7).fill(0) as number[];
  for (const i of spends) weekday[new Date(Date.UTC(+i.date.slice(0, 4), +i.date.slice(5, 7) - 1, +i.date.slice(8, 10))).getUTCDay()] += i.amount;
  const busiest = weekday.indexOf(Math.max(...weekday));
  const biggest = spends.slice().sort((a, b) => b.amount - a.amount)[0];

  return {
    year,
    months: months.length,
    spent,
    income,
    kept: income - spent,
    invested: sum((s) => s.invested),
    biggestMonth: byMonth[0] ?? null,
    quietestMonth: byMonth[byMonth.length - 1] ?? null,
    topCategories,
    topPlaces: placeList.sort((a, b) => b.spent - a.spent).slice(0, 5),
    mostVisited: placeList.length ? placeList.slice().sort((a, b) => b.count - a.count).map(({ name, count }) => ({ name, count }))[0] : null,
    biggestPayment: biggest ? { name: biggest.details.payee || biggest.payeeKey, amount: biggest.amount, date: biggest.date } : null,
    payments: spends.length,
    upiPayments: spends.filter((i) => i.details.channel === "UPI").length,
    busiestWeekday: spends.length ? { day: WEEKDAYS[busiest], spent: weekday[busiest] } : null,
    peoplePaid: new Set(yearItems.filter((i) => i.category === "Sent to People" && i.direction === "debit").map((i) => i.payeeKey)).size,
  };
}
