"use client";

import { useState } from "react";
import { formatDate, formatInr } from "@/lib/format";
import { monthLabel, monthRange, recurringPayments, shiftMonth, topPayees } from "@/lib/insights/insights";
import CategoryBars from "./charts/CategoryBars";
import { useSpendData } from "./SpendData";
import { Card, NeedsData } from "./ui";

const PERIODS = [
  { key: "1", label: "Latest month", months: 1 },
  { key: "3", label: "Last 3 months", months: 3 },
  { key: "12", label: "Last 12 months", months: 12 },
  { key: "all", label: "Everything", months: Infinity },
];

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

export default function Payees() {
  return (
    <NeedsData>
      <PayeesView />
    </NeedsData>
  );
}

function PayeesView() {
  const { items, months: allMonths } = useSpendData();
  const [period, setPeriod] = useState("3");
  const last = allMonths[allMonths.length - 1];
  const count = PERIODS.find((p) => p.key === period)!.months;
  const first = count === Infinity ? allMonths[0] : [allMonths[0], shiftMonth(last, -(count - 1))].sort()[1];
  const months = new Set(monthRange(first, last));

  const places = topPayees(items, months, (c) => c !== "Sent to People");
  const people = topPayees(items, months, (c) => c === "Sent to People", 10);
  const peopleTotal = items
    .filter((i) => i.category === "Sent to People" && months.has(i.date.slice(0, 7)))
    .reduce((s, i) => s + (i.direction === "debit" ? i.amount : -i.amount), 0);
  const placesTotal = places.reduce((s, p) => s + p.total, 0);
  const repeats = recurringPayments(items);
  const toRows = (list: typeof places) => list.map((p) => ({ category: p.name, spent: p.total, budget: null, over: 0 }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} className="rounded-lg border border-slate-300 bg-surface px-2 py-1.5 text-sm">
          {PERIODS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
        </select>
        <span className="text-sm text-slate-500">{first === last ? monthLabel(last) : `${monthLabel(first)} to ${monthLabel(last)}`}</span>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Where you spend most">
          {places.length ? <CategoryBars rows={toRows(places)} total={placesTotal} label="Top places you spent money" /> : <p className="text-sm text-slate-500">No spending in this period.</p>}
        </Card>
        <Card title="Sent to people">
          <p className="-mt-2 mb-4 text-sm text-slate-600">
            <span className="text-2xl font-semibold text-slate-900">{formatInr(peopleTotal, true)}</span> in total
          </p>
          {people.length ? <CategoryBars rows={toRows(people)} total={peopleTotal} label="People you sent the most money to" /> : <p className="text-sm text-slate-500">No money sent to people in this period.</p>}
        </Card>
      </div>

      <Card title="Every month">
        <p className="-mt-2 mb-4 text-sm text-slate-500">Payments that come round each month at about the same amount: rent, EMIs, subscriptions and bills. Found across all your statements.</p>
        {repeats.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-slate-600">
                <tr className="border-b border-slate-200">
                  <th className="py-2 pr-3 font-medium">Payee</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 text-right font-medium">Usually</th>
                  <th className="py-2 pr-3 font-medium">Around the</th>
                  <th className="py-2 font-medium">Last paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {repeats.map((r) => (
                  <tr key={r.key}>
                    <td className="py-2 pr-3 font-medium text-slate-900">{r.name}</td>
                    <td className="py-2 pr-3 text-slate-600">{r.category}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-slate-900">{formatInr(r.amount, true)}</td>
                    <td className="py-2 pr-3 text-slate-600">{ordinal(r.day)}</td>
                    <td className="py-2 text-slate-600">{formatDate(r.lastPaid)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-slate-500">Nothing regular yet. It needs at least three months of statements.</p>
        )}
      </Card>
    </div>
  );
}
