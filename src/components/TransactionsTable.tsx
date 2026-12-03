"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CATEGORIES, type Category } from "@/lib/categorise/categories";
import { CHANNEL_LABELS, type Channel } from "@/lib/categorise/clean";
import { formatDate, formatInr } from "@/lib/format";
import { getDb } from "@/lib/store/db";
import { saveLabel } from "@/lib/store/store";
import CategorySelect from "./CategorySelect";
import { EmptyState, Skeleton } from "./Motion";
import { useSpendData } from "./SpendData";

const PAGE = 200;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym: string) => `${MONTHS[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;
const payeeOf = (item: { details: { payee: string; vpa: string | null } }) => item.details.payee || item.details.vpa || "Bank entry";

export default function TransactionsTable() {
  const { loading, items } = useSpendData();
  const [month, setMonth] = useState("all");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);

  const months = useMemo(() => [...new Set(items.map((i) => i.date.slice(0, 7)))].sort().reverse(), [items]);
  const methods = useMemo(() => [...new Set(items.map((i) => i.details.channel))].sort((a, b) => CHANNEL_LABELS[a].localeCompare(CHANNEL_LABELS[b])), [items]);
  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return items
      .filter((i) => month === "all" || i.date.startsWith(month))
      .filter((i) => category === "all" || (category === "review" ? i.review !== null : i.category === category))
      .filter((i) => method === "all" || i.details.channel === method)
      .filter((i) => !q || i.description.toUpperCase().includes(q) || i.details.payee.includes(q))
      .slice()
      .reverse();
  }, [items, month, category, method, search]);
  const totals = filtered.reduce((t, i) => (i.direction === "debit" ? { ...t, out: t.out + i.amount } : { ...t, in: t.in + i.amount }), { out: 0, in: 0 });

  if (loading) return <div className="space-y-3" role="status" aria-label="Loading your data"><Skeleton className="h-10" /><Skeleton className="h-96" /></div>;
  if (!items.length) {
    return (
      <EmptyState art="statement" title="No transactions yet" action={<Link href="/import/" className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Import statements</Link>}>
        Import a statement, or load the demo statements, and every transaction shows up here.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <select aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setShown(PAGE); }} className="w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-2 py-2 text-sm sm:w-auto sm:py-1.5">
          <option value="all">All months</option>
          {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
        <select aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setShown(PAGE); }} className="w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-2 py-2 text-sm sm:w-auto sm:py-1.5">
          <option value="all">All categories</option>
          <option value="review">Needs review</option>
          {Object.values(CATEGORIES).flat().map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select aria-label="Payment method" value={method} onChange={(e) => { setMethod(e.target.value); setShown(PAGE); }} className="w-full min-w-0 rounded-lg border border-slate-300 bg-surface px-2 py-2 text-sm sm:w-auto sm:py-1.5">
          <option value="all">All methods</option>
          {methods.map((m) => <option key={m} value={m}>{CHANNEL_LABELS[m as Channel]}</option>)}
        </select>
        <input
          type="search"
          aria-label="Search"
          placeholder="Search payee"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setShown(PAGE); }}
          className="w-full min-w-0 rounded-full px-3 py-2 text-sm sm:max-w-xs sm:flex-1 sm:py-1.5 bg-slate-900/[0.06] font-medium text-teal-700"
        />
      </div>
      <p className="mt-3 text-sm text-slate-600">
        {filtered.length.toLocaleString("en-IN")} transactions · out {formatInr(totals.out, true)} · in {formatInr(totals.in, true)}
      </p>

      {filtered.length === 0 && (
        <div className="mt-3">
          <EmptyState
            art="search"
            title="Nothing matches"
            action={<button onClick={() => { setMonth("all"); setCategory("all"); setMethod("all"); setSearch(""); }} className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Clear filters</button>}
          >
            No transactions fit these filters. Try another month, category or payment method.
          </EmptyState>
        </div>
      )}

      {/* Phones: one card per transaction, payee and amount first */}
      <ul className={`mt-3 space-y-2 sm:hidden ${filtered.length === 0 ? "hidden" : ""}`}>
        {filtered.slice(0, shown).map((item) => (
          <li key={item.id} className="rounded-2xl bg-surface p-3 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 truncate font-medium text-slate-900">{payeeOf(item)}</p>
              <p className={`shrink-0 font-semibold tabular-nums ${item.direction === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
                {item.direction === "credit" ? "+" : "-"}{formatInr(item.amount)}
              </p>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
              <span>{formatDate(item.date)}</span>
              <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">{CHANNEL_LABELS[item.details.channel]}</span>
            </p>
            <CategorySelect
              label={`Category for ${item.details.payee || item.description}`}
              value={item.category ?? ""}
              placeholder="Needs a category"
              direction={item.direction}
              onChange={(c: Category) => void saveLabel(getDb(), { ids: [item.id], payeeKey: item.payeeKey, vpa: item.details.vpa, category: c, remember: false })}
              className={`mt-2 w-full ${item.review ? "border-amber-400" : ""}`}
            />
            <p className="mt-1.5 truncate font-mono text-[11px] text-slate-400">{item.description}</p>
          </li>
        ))}
      </ul>

      <div className={`mt-3 hidden overflow-x-auto rounded-2xl bg-surface shadow-card ${filtered.length === 0 ? "" : "sm:block"}`}>
        <table className="w-full min-w-[560px] text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="whitespace-nowrap px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Payee</th>
              <th className="px-3 py-2 font-medium">Category</th>
              <th className="px-3 py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {filtered.slice(0, shown).map((item) => (
              <tr key={item.id} className="align-top">
                <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatDate(item.date)}</td>
                <td className="px-3 py-2">
                  <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                    {payeeOf(item)}
                    <span className="rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-700">{CHANNEL_LABELS[item.details.channel]}</span>
                  </p>
                  <p className="break-all font-mono text-xs text-slate-500">{item.description}</p>
                </td>
                <td className="px-3 py-2">
                  <CategorySelect
                    label={`Category for ${item.details.payee || item.description}`}
                    value={item.category ?? ""}
                    placeholder="Needs a category"
                    direction={item.direction}
                    onChange={(c: Category) => void saveLabel(getDb(), { ids: [item.id], payeeKey: item.payeeKey, vpa: item.details.vpa, category: c, remember: false })}
                    className={`w-full max-w-52 ${item.review ? "border-amber-400" : ""}`}
                  />
                  <p className="mt-0.5 text-xs text-slate-400">{item.reason}</p>
                </td>
                <td className={`whitespace-nowrap px-3 py-2 text-right ${item.direction === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
                  {item.direction === "credit" ? "+" : ""}{formatInr(item.amount)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {shown < filtered.length && (
        <button onClick={() => setShown(shown + PAGE)} className="mt-3 rounded-full px-4 py-2 text-sm hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700">Show more</button>
      )}

      <p className="mt-8 text-sm text-slate-500">To back up or delete your data, go to <Link href="/settings/" className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700">Settings</Link>.</p>
    </div>
  );
}
