"use client";

// One category, opened up: its month-by-month trend against the year before, where the money went,
// the biggest payments, and how it compares with your average.
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { formatDate, formatInr, formatPercent } from "@/lib/format";
import { CHANNEL_LABELS } from "@/lib/categorise/clean";
import { NOT_CATEGORISED, monthLabel, monthRange, shiftMonth, topPayees } from "@/lib/insights/insights";
import CategoryBars from "./charts/CategoryBars";
import MonthColumns from "./charts/MonthColumns";
import { CountUp, EmptyState } from "./Motion";
import { useSpendData } from "./SpendData";
import { Card, NeedsData, categoryHref } from "./ui";

export default function CategoryView() {
  return (
    <NeedsData>
      <View />
    </NeedsData>
  );
}

function View() {
  const params = useSearchParams();
  const router = useRouter();
  const name = params.get("name") ?? "";
  const { items, summaries, months, budgets } = useSpendData();
  const last = months[months.length - 1];
  const range = monthRange(months[0], last);
  const last12 = new Set(monthRange(shiftMonth(last, -11), last));

  const allCategories = [...new Set([...summaries.values()].flatMap((s) => [...s.byCategory.keys()]))].sort();
  if (!allCategories.includes(name)) {
    return (
      <EmptyState art="search" title="No spending in that category" action={<Link href="/" className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Back to the dashboard</Link>}>
        {name ? `There's nothing under "${name}" in your statements yet.` : "Pick a category from the dashboard to see its details."}
      </EmptyState>
    );
  }

  const monthly = range.map((m) => Math.max(0, summaries.get(m)?.byCategory.get(name) ?? 0));
  const yearTotal = range.filter((m) => last12.has(m)).reduce((s, m) => s + Math.max(0, summaries.get(m)?.byCategory.get(name) ?? 0), 0);
  const allSpend = range.filter((m) => last12.has(m)).reduce((s, m) => s + (summaries.get(m)?.spend ?? 0), 0);
  const thisMonth = monthly[monthly.length - 1];
  const average = yearTotal / Math.max(1, last12.size);
  const payees = topPayees(items, last12, (c) => c === name, 8);
  const biggest = items
    .filter((i) => (i.category ?? NOT_CATEGORISED) === name && i.direction === "debit" && last12.has(i.date.slice(0, 7)))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 8);
  const budget = budgets.get(name) ?? null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/" className="-ml-1 inline-flex items-center text-[17px] text-teal-700 hover:opacity-75">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m15 6-6 6 6 6" /></svg>
            Dashboard
          </Link>
          <h1 className="mt-1 text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">{name}</h1>
        </div>
        <select aria-label="Another category" value={name} onChange={(e) => router.push(categoryHref(e.target.value))} className="rounded-full bg-surface px-4 py-2 text-sm shadow-card">
          {allCategories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={monthLabel(last)} value={<CountUp value={thisMonth} format={(v) => formatInr(v, true)} />} note={budget ? `budget ${formatInr(budget, true)}` : undefined} accent />
        <Stat label="Monthly average" value={formatInr(average, true)} note="over the last 12 months" />
        <Stat label="Last 12 months" value={formatInr(yearTotal, true)} note={allSpend > 0 ? `${formatPercent(yearTotal / allSpend)} of all spending` : undefined} />
        <Stat label="Against average" value={average > 0 ? `${thisMonth >= average ? "▲" : "▼"} ${formatPercent(Math.abs(thisMonth - average) / average)}` : "--"} note={thisMonth >= average ? "above the 12-month average" : "below the 12-month average"} />
      </div>

      <Card title="Month by month">
        <MonthColumns
          key={name}
          data={range.map((m, i) => ({ month: m, values: { spend: monthly[i] } }))}
          series={[{ key: "spend", label: name, color: "var(--viz-series-1)" }]}
          previous={{ label: "Same month last year", values: range.map((m) => summaries.get(shiftMonth(m, -12))?.byCategory.get(name) ?? null) }}
          budget={budget}
          label={`${name} spending in each month`}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Where it went, last 12 months">
          {payees.length ? (
            <CategoryBars key={name} rows={payees.map((p) => ({ category: p.name, spent: p.total, budget: null, over: 0 }))} total={yearTotal} label={`Top payees in ${name}`} />
          ) : (
            <p className="text-sm text-slate-500">No payees in the last 12 months.</p>
          )}
        </Card>
        <Card title="Biggest payments">
          <ul className="divide-y divide-separator">
            {biggest.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{t.details.payee || t.details.vpa || "Bank entry"}</p>
                  <p className="truncate text-xs text-slate-500">{formatDate(t.date)} · {CHANNEL_LABELS[t.details.channel]}</p>
                </div>
                <span className="shrink-0 text-sm tabular-nums text-slate-900">{formatInr(t.amount, true)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, note, accent = false }: { label: string; value: React.ReactNode; note?: string; accent?: boolean }) {
  return (
    <div className="rounded-2xl bg-surface p-3.5 shadow-card">
      <p className={`text-[13px] font-semibold ${accent ? "text-tint" : "text-slate-500"}`}>{label}</p>
      <p className="mt-1 truncate font-rounded text-[22px] font-semibold leading-tight tracking-tight tabular-nums text-slate-900">{value}</p>
      {note && <p className="text-[11px] text-slate-500">{note}</p>}
    </div>
  );
}
