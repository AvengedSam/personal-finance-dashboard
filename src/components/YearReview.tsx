"use client";

// A year in money, told as a set of big-number cards: what came in and went out, the biggest and
// quietest months, top categories and places, habits, and a summary you can copy.
import { useState } from "react";
import { formatDate, formatInr, formatPercent } from "@/lib/format";
import { yearInReview } from "@/lib/insights/extra";
import { monthLabel } from "@/lib/insights/insights";
import { CountUp } from "./Motion";
import { useSpendData } from "./SpendData";
import { NeedsData } from "./ui";

export default function YearReview() {
  return (
    <NeedsData>
      <View />
    </NeedsData>
  );
}

function View() {
  const { items, summaries, months } = useSpendData();
  const years = [...new Set(months.map((m) => m.slice(0, 4)))].sort();
  // Default to the latest year with most of its months in the statements
  const full = years.filter((y) => months.filter((m) => m.startsWith(y)).length >= 6);
  const [year, setYear] = useState(full[full.length - 1] ?? years[years.length - 1]);
  const [copied, setCopied] = useState(false);
  const r = yearInReview(items, summaries, year);
  const rate = r.income > 0 ? r.kept / r.income : null;

  const summaryText = [
    `My ${year} in money`,
    `Spent ${formatInr(r.spent, true)}, earned ${formatInr(r.income, true)}, kept ${formatInr(r.kept, true)}${rate !== null ? ` (${formatPercent(rate)})` : ""}.`,
    r.topCategories[0] ? `Top category: ${r.topCategories[0].category}, ${formatPercent(r.topCategories[0].share)} of spending.` : "",
    r.mostVisited ? `Most visited: ${r.mostVisited.name}, ${r.mostVisited.count} times.` : "",
    r.biggestMonth ? `Biggest month: ${monthLabel(r.biggestMonth.month)}.` : "",
  ].filter(Boolean).join("\n");

  async function copy() {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        {years.map((y) => (
          <button key={y} onClick={() => { setYear(y); setCopied(false); }} aria-pressed={y === year} className={`rounded-full px-4 py-1.5 text-sm ${y === year ? "bg-teal-600 font-medium text-white" : "bg-surface text-slate-700 shadow-card ring-1 ring-slate-200/70 hover:bg-slate-50"}`}>
            {y}
          </button>
        ))}
        <span className="text-sm text-slate-500">Based on {r.months} {r.months === 1 ? "month" : "months"} of statements</span>
      </div>

      <section key={year} className="anim-fade relative overflow-hidden rounded-3xl bg-gradient-to-br from-teal-600 via-teal-500 to-emerald-400 p-6 text-white shadow-card sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full bg-white/10" aria-hidden />
        <p className="relative text-sm font-medium uppercase tracking-widest text-white/80">Your {year} in money</p>
        <p className="relative mt-2 text-4xl font-semibold tracking-tight sm:text-5xl"><CountUp value={r.spent} format={(v) => formatInr(v, true)} /></p>
        <p className="relative text-white/90">spent across {r.payments.toLocaleString("en-IN")} payments</p>
        <div className="relative mt-5 grid grid-cols-3 gap-3 text-sm">
          <div><p className="text-white/75">Earned</p><p className="text-lg font-semibold">{formatInr(r.income, true)}</p></div>
          <div><p className="text-white/75">Kept</p><p className="text-lg font-semibold">{formatInr(r.kept, true)}</p></div>
          <div><p className="text-white/75">Savings rate</p><p className="text-lg font-semibold">{rate === null ? "--" : formatPercent(rate)}</p></div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {r.topCategories[0] && <Story kicker="Where most of it went" big={r.topCategories[0].category} small={`${formatPercent(r.topCategories[0].share)} of your spending, ${formatInr(r.topCategories[0].spent, true)}`} tone="indigo" />}
        {r.biggestMonth && <Story kicker="Biggest month" big={monthLabel(r.biggestMonth.month)} small={`${formatInr(r.biggestMonth.spent, true)} spent`} tone="rose" />}
        {r.quietestMonth && <Story kicker="Quietest month" big={monthLabel(r.quietestMonth.month)} small={`only ${formatInr(r.quietestMonth.spent, true)} spent`} tone="emerald" />}
        {r.mostVisited && <Story kicker="Your regular" big={r.mostVisited.name} small={`${r.mostVisited.count} payments this year`} tone="amber" />}
        {r.biggestPayment && <Story kicker="Biggest single payment" big={formatInr(r.biggestPayment.amount, true)} small={`to ${r.biggestPayment.name} on ${formatDate(r.biggestPayment.date)}`} tone="sky" />}
        {r.busiestWeekday && <Story kicker="Spendiest day of the week" big={`${r.busiestWeekday.day}s`} small={`${formatInr(r.busiestWeekday.spent, true)} over the year`} tone="violet" />}
        <Story kicker="Paid by UPI" big={r.payments ? formatPercent(r.upiPayments / r.payments) : "--"} small={`${r.upiPayments.toLocaleString("en-IN")} of ${r.payments.toLocaleString("en-IN")} payments`} tone="teal" />
        <Story kicker="People you paid" big={String(r.peoplePaid)} small="friends and family, by UPI or transfer" tone="pink" />
        <Story kicker="Invested" big={formatInr(r.invested, true)} small="in SIPs, stocks and deposits" tone="emerald" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl bg-surface p-5 shadow-card ring-1 ring-slate-200/70">
          <h2 className="mb-3 font-semibold text-slate-900">Top categories</h2>
          <ol className="space-y-2.5">
            {r.topCategories.map((c, i) => (
              <li key={c.category} className="text-sm">
                <div className="flex justify-between"><span className="text-slate-700">{i + 1}. {c.category}</span><span className="tabular-nums text-slate-900">{formatInr(c.spent, true)}</span></div>
                <div className="mt-1 h-2 rounded-full bg-[var(--viz-ring-track)]"><div className="anim-grow-x h-full rounded-full" style={{ width: `${(c.spent / (r.topCategories[0]?.spent || 1)) * 100}%`, background: `var(--viz-cat-${i + 1})` }} /></div>
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-2xl bg-surface p-5 shadow-card ring-1 ring-slate-200/70">
          <h2 className="mb-3 font-semibold text-slate-900">Top places</h2>
          <ol className="divide-y divide-slate-100">
            {r.topPlaces.map((p, i) => (
              <li key={p.name} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="min-w-0 truncate text-slate-700">{i + 1}. {p.name}</span>
                <span className="shrink-0 tabular-nums text-slate-500">{p.count}× · <span className="text-slate-900">{formatInr(p.spent, true)}</span></span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button onClick={() => void copy()} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">Copy my summary</button>
        {copied && <span className="text-sm text-emerald-700">✓ Copied. Paste it anywhere.</span>}
      </div>
    </div>
  );
}

const TONES: Record<string, string> = {
  indigo: "from-indigo-500 to-violet-500",
  rose: "from-rose-500 to-orange-400",
  emerald: "from-emerald-500 to-teal-500",
  amber: "from-amber-400 to-orange-500",
  sky: "from-sky-500 to-indigo-500",
  violet: "from-violet-500 to-fuchsia-500",
  teal: "from-teal-500 to-cyan-500",
  pink: "from-pink-500 to-rose-500",
};

function Story({ kicker, big, small, tone }: { kicker: string; big: string; small: string; tone: keyof typeof TONES | string }) {
  return (
    <div className={`anim-fade rounded-2xl bg-gradient-to-br ${TONES[tone] ?? TONES.teal} p-5 text-white shadow-card`}>
      <p className="text-xs font-medium uppercase tracking-wider text-white/80">{kicker}</p>
      <p className="mt-2 truncate text-2xl font-semibold">{big}</p>
      <p className="mt-1 text-sm text-white/90">{small}</p>
    </div>
  );
}
