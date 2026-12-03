"use client";

// The dashboard: the month at a glance. Six figure cards, insights and what's coming up, spending pace,
// where the money went and how it flowed, income against spending, bank balance, the category split,
// latest transactions, budget against actual and savings goals.
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { CHANNEL_LABELS } from "@/lib/categorise/clean";
import { formatDate, formatInr, formatPercent } from "@/lib/format";
import { budgetStatus, compare, monthLabel, monthRange, savingsRate, shiftMonth } from "@/lib/insights/insights";
import CategoryBars from "./charts/CategoryBars";
import Donut from "./charts/Donut";
import { BalanceCard, ComingUpCard, GoalsCard, InsightsCard, PaceCard } from "./DashboardWidgets";
import { CountUp, DashboardSkeleton } from "./Motion";
import MonthColumns from "./charts/MonthColumns";
import Ring from "./charts/Ring";
import { useSpendData } from "./SpendData";
import { Card, Delta, MonthStepper, NeedsData, ReviewNote, ShowAll, categoryHref, useIsPhone } from "./ui";

export default function ThisMonth() {
  return (
    <NeedsData loading={<DashboardSkeleton />}>
      <Dashboard />
    </NeedsData>
  );
}

const shortMonth = (m: string) => monthLabel(m, false);

function Dashboard() {
  const { summaries, months, budgets, items } = useSpendData();
  const [picked, setPicked] = useState<string | null>(null);
  const [allBudgetRows, setAllBudgetRows] = useState(false);
  // A phone gets six months in the bar charts, which is all that reads well at that width
  const phone = useIsPhone();
  const span = phone ? 6 : 12;
  const month = picked ?? months[months.length - 1];
  const summary = summaries.get(month);
  const lastMonth = monthLabel(shiftMonth(month, -1));
  const spendVsLastMonth = compare(summaries, month, (s) => s.spend, 1);
  const spendVsLastYear = compare(summaries, month, (s) => s.spend, 12);
  const income = compare(summaries, month, (s) => s.income, 1);
  const invested = compare(summaries, month, (s) => s.invested, 1);
  const rate = summary ? savingsRate(summary) : null;
  const status = budgetStatus(summary, budgets);
  const spend = summary?.spend ?? 0;

  const last12 = useMemo(() => monthRange(shiftMonth(month, -11), month), [month]);
  const chartMonths = useMemo(() => monthRange(shiftMonth(month, -(span - 1)), month), [month, span]);
  const incomeVsSpend = chartMonths.map((m) => ({ month: m, values: { income: Math.max(0, summaries.get(m)?.income ?? 0), spend: Math.max(0, summaries.get(m)?.spend ?? 0) } }));

  // The six biggest spending categories over the months shown, each its own colour; the rest are "Other"
  const byCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of chartMonths) for (const [c, v] of summaries.get(m)?.byCategory ?? []) totals.set(c, (totals.get(c) ?? 0) + v);
    const top = [...totals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
    const series = [
      ...top.map((c, i) => ({ key: c, label: c, color: `var(--viz-cat-${i + 1})` })),
      { key: "Other", label: "Other", color: "var(--viz-other)" },
    ];
    const data = chartMonths.map((m) => {
      const values: Record<string, number> = { Other: 0 };
      for (const [c, v] of summaries.get(m)?.byCategory ?? []) {
        if (top.includes(c)) values[c] = Math.max(0, v);
        else values.Other += Math.max(0, v);
      }
      return { month: m, values };
    });
    return { series: data.some((d) => d.values.Other > 0) ? series : series.slice(0, -1), data };
  }, [chartMonths, summaries]);
  const slices = [...(summary?.byCategory ?? [])].map(([label, value]) => ({ label, value }));
  const recent = items.filter((i) => i.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);

  return (
    <div className="space-y-5">
      {/* Title on the left, month stepper on the right, on one row even on a phone */}
      <div className="flex items-center justify-between gap-2 sm:items-end sm:gap-3">
        <div className="min-w-0">
          <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Dashboard</h1>
          <p className="truncate text-sm text-slate-500">{monthLabel(month)} at a glance</p>
          {picked && picked !== months[months.length - 1] && (
            <button onClick={() => setPicked(null)} className="text-sm font-medium text-teal-700 hover:underline sm:hidden">Latest month</button>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {picked && picked !== months[months.length - 1] && (
            <button onClick={() => setPicked(null)} className="hidden text-sm font-medium text-teal-700 hover:underline sm:inline">Latest month</button>
          )}
          <MonthStepper value={month} onChange={setPicked} />
        </div>
      </div>

      {/* Six equal cards: two to a row on a phone, all six in one row on a wide screen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Tile
          hero
          color="#ffffff"
          label={`Spent in ${shortMonth(month)}`}
          value={<CountUp value={spend} format={(v) => formatInr(v, true)} />}
          sub={
            <span className="flex flex-wrap gap-1">
              <HeroChip value={spendVsLastMonth.value} previous={spendVsLastMonth.previous} against={shortMonth(shiftMonth(month, -1))} />
              <HeroChip value={spendVsLastYear.value} previous={spendVsLastYear.previous} against={shortMonth(shiftMonth(month, -12))} />
            </span>
          }
        />
        <Tile color="var(--accent-teal)" label="Income" value={<CountUp value={income.value} format={(v) => formatInr(v, true)} />} sub={<Delta value={income.value} previous={income.previous} against={lastMonth} upIsGood />} />
        <Tile color="var(--accent-blue)" label="Invested" value={<CountUp value={invested.value} format={(v) => formatInr(v, true)} />} sub={<Delta value={invested.value} previous={invested.previous} against={lastMonth} upIsGood />} />
        <Tile
          color="var(--accent-green)"
          label="Savings rate"
          value={rate === null ? "--" : formatPercent(rate)}
          sub={<span className="text-slate-500">{rate === null ? "No income" : "of income kept"}</span>}
          ring={rate !== null ? <Ring fraction={Math.max(0, rate)} size={40} label={`Savings rate ${formatPercent(rate)}`} /> : undefined}
        />
        {budgets.size === 0 && (
          <Tile
            className="col-span-2 sm:hidden"
            color="var(--accent-orange)"
            label="Budgets"
            value="Not set yet"
            sub={<Link href="/budgets/" className="font-medium text-teal-700 hover:underline">Set a monthly budget for each category</Link>}
          />
        )}
        <Tile
          className={budgets.size === 0 ? "hidden sm:flex" : ""}
          color="var(--accent-orange)"
          label="Budget used"
          value={status.budgetTotal > 0 ? formatPercent(spend / status.budgetTotal) : "--"}
          sub={status.budgetTotal > 0 ? <span className="text-slate-500">of {formatInr(status.budgetTotal, true)}</span> : <Link href="/budgets/" className="font-medium text-teal-700 hover:underline">Set budgets</Link>}
          ring={status.budgetTotal > 0 ? <Ring fraction={spend / status.budgetTotal} size={40} label={`${formatPercent(spend / status.budgetTotal)} of budget used`} /> : undefined}
        />
        <Tile
          className={budgets.size === 0 ? "hidden sm:flex" : ""}
          color="var(--accent-red)"
          label="Over budget"
          value={budgets.size === 0 ? "--" : formatInr(status.overTotal, true)}
          warn={status.overTotal > 0}
          sub={
            budgets.size === 0 ? <Link href="/budgets/" className="font-medium text-teal-700 hover:underline">Set budgets</Link>
              : status.overCategories > 0 ? <span className="text-slate-500" title={status.lines.filter((l) => l.over > 0).map((l) => l.category).join(", ")}>in {status.overCategories} {status.overCategories === 1 ? "category" : "categories"}</span>
              : <span className="text-emerald-700">✓ within budget</span>
          }
        />
      </div>

      <ReviewNote />

      <div className="grid gap-5 lg:grid-cols-3">
        <InsightsCard month={month} className="lg:col-span-2" />
        <ComingUpCard />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <PaceCard month={month} budget={status.budgetTotal > 0 ? status.budgetTotal : null} className="lg:col-span-2" />
        <Card title="Where it went">
          {slices.length ? <Donut key={month} slices={slices} label={`Spending by category in ${monthLabel(month)}`} centreCaption="Spent" hrefFor={categoryHref} /> : <p className="text-sm text-slate-500">No spending this month.</p>}
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={`Income and spending, last ${span} months`} className="lg:col-span-2">
          <MonthColumns
            data={incomeVsSpend}
            mode="grouped"
            series={[
              { key: "income", label: "Income", color: "var(--viz-income)" },
              { key: "spend", label: "Spending", color: "var(--viz-spend)" },
            ]}
            note={(v) => ((v.income ?? 0) >= (v.spend ?? 0) ? `Kept ${formatInr((v.income ?? 0) - (v.spend ?? 0), true)}` : `Spent ${formatInr((v.spend ?? 0) - (v.income ?? 0), true)} more than came in`)}
            label={`Income against spending in each of the last ${span} months`}
          />
        </Card>
        <BalanceCard month={month} months={last12} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={`Spending by category, last ${span} months`} action={<ShowAll href="/trends/" />} className="lg:col-span-2">
          <MonthColumns
            data={byCategory.data}
            series={byCategory.series}
            previous={{
              label: "Same month last year",
              values: chartMonths.map((m) => summaries.get(shiftMonth(m, -12))?.spend ?? null),
              color: "var(--viz-ink-muted)",
            }}
            budget={status.budgetTotal > 0 ? status.budgetTotal : null}
            label={`Spending in each of the last ${span} months, split by category`}
          />
        </Card>
        <Card title="Latest" action={<ShowAll href="/transactions/" />}>
          <ul className="-my-1">
            {recent.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600" aria-hidden>
                  {(t.details.payee || t.details.vpa || "B").charAt(0).toUpperCase()}
                </span>
                <div className={`flex min-w-0 flex-1 items-center gap-3 py-2.5 ${i > 0 ? "border-t border-separator" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{t.details.payee || t.details.vpa || "Bank entry"}</p>
                  <p className="truncate text-xs text-slate-500">{formatDate(t.date)} · {t.category ?? "Needs a category"} · {CHANNEL_LABELS[t.details.channel]}</p>
                </div>
                <span className={`shrink-0 text-sm font-medium tabular-nums ${t.direction === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
                  {t.direction === "credit" ? "+" : "-"}{formatInr(t.amount, true)}
                </span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={`Budget against actual, ${monthLabel(month)}`} className="lg:col-span-2">
          {status.lines.length ? (
            <>
              <CategoryBars
                key={month}
                rows={phone && !allBudgetRows ? status.lines.slice(0, 6) : status.lines}
                total={spend}
                label={`Spending against budget by category in ${monthLabel(month)}`}
                hrefFor={categoryHref}
              />
              {phone && status.lines.length > 6 && (
                <button type="button" onClick={() => setAllBudgetRows(!allBudgetRows)} className="mt-2 text-sm font-medium text-teal-700 hover:underline">
                  {allBudgetRows ? "Show fewer" : `Show all ${status.lines.length}`}
                </button>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-500">No spending this month.</p>
          )}
        </Card>
        <GoalsCard month={month} />
      </div>
    </div>
  );
}

/** "▼ 10% vs Oct 26" as a small frosted chip on the brand card, where red and green text would not read. */
function HeroChip({ value, previous, against }: { value: number; previous: number | null; against: string }) {
  const chip = "rounded-full bg-white/15 px-1.5 py-0.5 text-[11px] font-medium text-white";
  if (previous === null || previous === 0) return <span className={chip}>no data for {against}</span>;
  const change = (value - previous) / previous;
  if (Math.abs(change) < 0.005) return <span className={chip}>same as {against}</span>;
  return <span className={chip}>{change > 0 ? "▲" : "▼"} {formatPercent(Math.abs(change))} vs {against}</span>;
}

/**
 * One of the six figure cards at the top: a coloured label, then the figure large in rounded numerals.
 * The month's spending sits on the brand gradient, like the balance card in a banking app. Compact
 * enough for two to a row on a phone.
 */
function Tile({ label, color, value, sub, ring, hero = false, warn = false, className = "" }: { label: string; color: string; value: ReactNode; sub: ReactNode; ring?: ReactNode; hero?: boolean; warn?: boolean; className?: string }) {
  return (
    <div
      className={`relative flex h-full flex-col gap-1.5 overflow-hidden rounded-2xl p-3.5 shadow-card ${
        hero ? "bg-gradient-to-br from-[#0a8a7f] via-[#08796f] to-[#065f55] text-white" : "bg-surface"
      } ${className}`}
    >
      {hero && <span className="pointer-events-none absolute -top-10 -right-8 h-28 w-28 rounded-full bg-white/10 blur-xl" aria-hidden />}
      <p className={`relative truncate text-[13px] font-semibold ${hero ? "text-white/90" : ""}`} style={hero ? undefined : { color }}>{label}</p>
      <div className="relative flex items-center gap-2.5">
        {ring}
        <div className="min-w-0">
          <p className={`truncate font-rounded text-[22px] font-semibold leading-tight tracking-tight tabular-nums ${hero ? "text-white" : warn ? "text-rose-600" : "text-slate-900"}`}>{value}</p>
          <div className={`mt-0.5 text-[11px] leading-tight [&_p]:text-[11px] ${hero ? "" : "text-slate-500"}`}>{sub}</div>
        </div>
      </div>
    </div>
  );
}
