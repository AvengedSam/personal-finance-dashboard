"use client";

import { useMemo, useState } from "react";
import { FIXED_CATEGORIES, fixedAndDiscretionary, monthLabel, monthRange, shiftMonth, yearOnYear } from "@/lib/insights/insights";
import MonthColumns from "./charts/MonthColumns";
import YearBars from "./charts/YearBars";
import { useSpendData } from "./SpendData";
import { Card, NeedsData, ReviewNote } from "./ui";

export default function Trends() {
  return (
    <NeedsData>
      <TrendsView />
    </NeedsData>
  );
}

function TrendsView() {
  const { summaries, months, budgets } = useSpendData();
  const [category, setCategory] = useState("all");
  const first = months[0];
  const last = months[months.length - 1];
  const range = useMemo(() => monthRange(first, last), [first, last]);

  const categories = useMemo(() => {
    const totals = new Map<string, number>();
    for (const s of summaries.values()) for (const [c, v] of s.byCategory) totals.set(c, (totals.get(c) ?? 0) + v);
    return [...totals.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  }, [summaries]);

  const spendData = range.map((month) => {
    const s = summaries.get(month);
    const value = category === "all" ? (s?.spend ?? 0) : (s?.byCategory.get(category) ?? 0);
    return { month, values: { spend: Math.max(0, value) } };
  });
  const totalBudget = [...budgets.values()].reduce((a, b) => a + b, 0);
  const budget = category === "all" ? (totalBudget > 0 ? totalBudget : null) : (budgets.get(category) ?? null);
  const splitData = range.map((month) => {
    const split = fixedAndDiscretionary(summaries.get(month));
    return { month, values: { fixed: split.fixed, discretionary: split.discretionary } };
  });

  const yoy = yearOnYear(summaries, last).filter((r) => category === "all" || r.category === category);
  const hasTwoYears = range.length >= 13;
  const recentLabel = `${monthLabel(shiftMonth(last, -11), false)} to ${monthLabel(last, false)}`;
  const beforeLabel = `${monthLabel(shiftMonth(last, -23), false)} to ${monthLabel(shiftMonth(last, -12), false)}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)} className="rounded-lg border border-slate-300 bg-surface px-2 py-1.5 text-sm">
          <option value="all">All spending</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="text-sm text-slate-500">{monthLabel(first)} to {monthLabel(last)}</span>
      </div>

      <ReviewNote />

      <Card title={category === "all" ? "Spending each month" : `${category} each month`}>
        <MonthColumns
          data={spendData}
          series={[{ key: "spend", label: category === "all" ? "Spending" : category, color: "var(--viz-series-1)" }]}
          previous={{
            label: "Same month last year",
            values: range.map((m) => {
              const s = summaries.get(shiftMonth(m, -12));
              if (!s) return null;
              return category === "all" ? s.spend : (s.byCategory.get(category) ?? null);
            }),
          }}
          budget={budget}
          label={`${category === "all" ? "Spending" : category} each month${budget !== null ? ", against the monthly budget" : ""}`}
        />
        {budget === null && <p className="mt-2 text-sm text-slate-500">Set a budget on the Budgets page to draw the budget line and mark the months that went over.</p>}
      </Card>

      {category === "all" && (
        <Card title="Fixed and discretionary spending">
          <p className="-mt-2 mb-4 text-sm text-slate-500">Fixed is {[...FIXED_CATEGORIES].join(", ")}. Everything else is discretionary.</p>
          <MonthColumns
            data={splitData}
            series={[
              { key: "fixed", label: "Fixed", color: "var(--viz-series-1)" },
              { key: "discretionary", label: "Discretionary", color: "var(--viz-series-2)" },
            ]}
            label="Fixed and discretionary spending each month"
          />
        </Card>
      )}

      <Card title="Year on year, by category">
        {hasTwoYears ? (
          <>
            <p className="-mt-2 mb-4 text-sm text-slate-500">The latest 12 months against the 12 before them.</p>
            <YearBars rows={yoy} recentLabel={recentLabel} beforeLabel={beforeLabel} />
          </>
        ) : (
          <p className="text-sm text-slate-500">Needs more than 12 months of statements. You have {range.length}.</p>
        )}
      </Card>
    </div>
  );
}
