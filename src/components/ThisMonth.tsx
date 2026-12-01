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
import { Card, Delta, MonthStepper, NeedsData, ReviewNote, categoryHref } from "./ui";

export default function ThisMonth() {
  return (
    <NeedsData loading={<DashboardSkeleton />}>
      <Dashboard />
    </NeedsData>
  );
}

/** "▲ 15% vs Nov 2025", short enough for two to share a line on the spent tile. */
function HeroDelta({ value, previous, against }: { value: number; previous: number | null; against: string }) {
  if (previous === null || previous === 0) return <span className="text-white/75">no data for {against}</span>;
  const change = (value - previous) / previous;
  if (Math.abs(change) < 0.005) return <span>same as {against}</span>;
  return <span>{change > 0 ? "▲" : "▼"} {formatPercent(Math.abs(change))} vs {against}</span>;
}

const shortMonth = (m: string) => monthLabel(m, false);

function Dashboard() {
  const { summaries, months, budgets, items } = useSpendData();
  const [picked, setPicked] = useState<string | null>(null);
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
  const incomeVsSpend = last12.map((m) => ({ month: m, values: { income: Math.max(0, summaries.get(m)?.income ?? 0), spend: Math.max(0, summaries.get(m)?.spend ?? 0) } }));

  // The six biggest spending categories over these 12 months, each its own colour; the rest are "Other"
  const byCategory = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of last12) for (const [c, v] of summaries.get(m)?.byCategory ?? []) totals.set(c, (totals.get(c) ?? 0) + v);
    const top = [...totals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => c);
    const series = [
      ...top.map((c, i) => ({ key: c, label: c, color: `var(--viz-cat-${i + 1})` })),
      { key: "Other", label: "Other", color: "var(--viz-other)" },
    ];
    const data = last12.map((m) => {
      const values: Record<string, number> = { Other: 0 };
      for (const [c, v] of summaries.get(m)?.byCategory ?? []) {
        if (top.includes(c)) values[c] = Math.max(0, v);
        else values.Other += Math.max(0, v);
      }
      return { month: m, values };
    });
    return { series: data.some((d) => d.values.Other > 0) ? series : series.slice(0, -1), data };
  }, [last12, summaries]);
  const slices = [...(summary?.byCategory ?? [])].map(([label, value]) => ({ label, value }));
  const recent = items.filter((i) => i.date.startsWith(month)).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 8);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-500">{monthLabel(month)} at a glance</p>
        </div>
        <div className="flex items-center gap-2">
          {picked && picked !== months[months.length - 1] && (
            <button onClick={() => setPicked(null)} className="text-sm text-teal-700 underline">Latest month</button>
          )}
          <MonthStepper value={month} onChange={setPicked} />
        </div>
      </div>

      {/* Six equal cards: two to a row on a phone, all six in one row on a wide screen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        <Tile
          accent
          label={`Spent in ${shortMonth(month)}`}
          value={<CountUp value={spend} format={(v) => formatInr(v, true)} />}
          sub={
            <>
              <span className="block"><HeroDelta value={spendVsLastMonth.value} previous={spendVsLastMonth.previous} against={shortMonth(shiftMonth(month, -1))} /></span>
              <span className="block"><HeroDelta value={spendVsLastYear.value} previous={spendVsLastYear.previous} against={shortMonth(shiftMonth(month, -12))} /></span>
            </>
          }
        />
        <Tile label="Income" value={<CountUp value={income.value} format={(v) => formatInr(v, true)} />} sub={<Delta value={income.value} previous={income.previous} against={lastMonth} upIsGood />} />
        <Tile label="Invested" value={<CountUp value={invested.value} format={(v) => formatInr(v, true)} />} sub={<Delta value={invested.value} previous={invested.previous} against={lastMonth} upIsGood />} />
        <Tile
          label="Savings rate"
          value={rate === null ? "--" : formatPercent(rate)}
          sub={<span className="text-slate-500">{rate === null ? "No income" : "of income kept"}</span>}
          ring={rate !== null ? <Ring fraction={Math.max(0, rate)} size={40} label={`Savings rate ${formatPercent(rate)}`} /> : undefined}
        />
        <Tile
          label="Budget used"
          value={status.budgetTotal > 0 ? formatPercent(spend / status.budgetTotal) : "--"}
          sub={status.budgetTotal > 0 ? <span className="text-slate-500">of {formatInr(status.budgetTotal, true)}</span> : <Link href="/budgets/" className="text-teal-700 underline">Set budgets</Link>}
          ring={status.budgetTotal > 0 ? <Ring fraction={spend / status.budgetTotal} size={40} label={`${formatPercent(spend / status.budgetTotal)} of budget used`} /> : undefined}
        />
        <Tile
          label="Over budget"
          value={budgets.size === 0 ? "--" : formatInr(status.overTotal, true)}
          warn={status.overTotal > 0}
          sub={
            budgets.size === 0 ? <Link href="/budgets/" className="text-teal-700 underline">Set budgets</Link>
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
        <Card title="Income and spending, last 12 months" className="lg:col-span-2">
          <MonthColumns
            data={incomeVsSpend}
            mode="grouped"
            series={[
              { key: "income", label: "Income", color: "var(--viz-income)" },
              { key: "spend", label: "Spending", color: "var(--viz-spend)" },
            ]}
            note={(v) => ((v.income ?? 0) >= (v.spend ?? 0) ? `Kept ${formatInr((v.income ?? 0) - (v.spend ?? 0), true)}` : `Spent ${formatInr((v.spend ?? 0) - (v.income ?? 0), true)} more than came in`)}
            label="Income against spending in each of the last 12 months"
          />
        </Card>
        <BalanceCard month={month} months={last12} />
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title="Spending by category, last 12 months" className="lg:col-span-2">
          <MonthColumns
            data={byCategory.data}
            series={byCategory.series}
            previous={{
              label: "Same month last year",
              values: last12.map((m) => summaries.get(shiftMonth(m, -12))?.spend ?? null),
              color: "var(--viz-ink-muted)",
            }}
            budget={status.budgetTotal > 0 ? status.budgetTotal : null}
            label="Spending in each of the last 12 months, split by category"
          />
          <Link href="/trends/" className="mt-1 inline-block text-sm text-teal-700 underline">See all trends</Link>
        </Card>
        <Card title="Latest transactions">
          <ul className="divide-y divide-slate-100">
            {recent.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{t.details.payee || t.details.vpa || "Bank entry"}</p>
                  <p className="truncate text-xs text-slate-500">{formatDate(t.date)} · {t.category ?? "Needs a category"} · {CHANNEL_LABELS[t.details.channel]}</p>
                </div>
                <span className={`shrink-0 text-sm tabular-nums ${t.direction === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
                  {t.direction === "credit" ? "+" : "-"}{formatInr(t.amount, true)}
                </span>
              </li>
            ))}
          </ul>
          <Link href="/transactions/" className="mt-2 inline-block text-sm text-teal-700 underline">All transactions</Link>
        </Card>
      </div>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card title={`Budget against actual, ${monthLabel(month)}`} className="lg:col-span-2">
          {status.lines.length ? (
            <CategoryBars key={month} rows={status.lines} total={spend} label={`Spending against budget by category in ${monthLabel(month)}`} hrefFor={categoryHref} />
          ) : (
            <p className="text-sm text-slate-500">No spending this month.</p>
          )}
        </Card>
        <GoalsCard month={month} />
      </div>
    </div>
  );
}

/** One of the six figure cards at the top: compact enough for two to a row on a phone. */
function Tile({ label, value, sub, ring, accent = false, warn = false }: { label: string; value: ReactNode; sub: ReactNode; ring?: ReactNode; accent?: boolean; warn?: boolean }) {
  return (
    <div className={`flex h-full items-center gap-2.5 rounded-2xl p-3 shadow-card sm:p-3.5 ${accent ? "bg-teal-600 text-white" : "bg-surface ring-1 ring-slate-200/70"}`}>
      {ring}
      <div className="min-w-0">
        <p className={`truncate text-xs ${accent ? "text-white/85" : "text-slate-500"}`}>{label}</p>
        <p className={`truncate text-lg font-semibold ${accent ? "text-white" : warn ? "text-rose-600" : "text-slate-900"}`}>{value}</p>
        <div className={`text-[11px] leading-tight [&_p]:text-[11px] ${accent ? "text-white/90" : ""}`}>{sub}</div>
      </div>
    </div>
  );
}
