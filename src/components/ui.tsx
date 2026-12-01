"use client";

// Small pieces shared by the dashboard pages.
import Link from "next/link";
import type { ReactNode } from "react";
import { formatPercent } from "@/lib/format";
import { monthLabel } from "@/lib/insights/insights";
import { EmptyState, Skeleton } from "./Motion";
import { useSpendData } from "./SpendData";

/** The page for one category: its trend, top payees and biggest payments. */
export const categoryHref = (category: string) => `/category/?name=${encodeURIComponent(category)}`;

export function Card({ title, children, className = "" }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl bg-surface shadow-card ring-1 ring-slate-200/70 p-5 ${className}`}>
      {title && <h2 className="mb-4 text-base font-semibold text-slate-900">{title}</h2>}
      {children}
    </section>
  );
}

/** "▲ 12% vs Oct 2026", green or red depending on whether going up is good for this figure. */
export function Delta({ value, previous, against, upIsGood }: { value: number; previous: number | null; against: string; upIsGood: boolean }) {
  if (previous === null) return <p className="text-xs text-slate-400">No data for {against}</p>;
  if (previous === 0) return <p className="text-xs text-slate-500">vs nothing in {against}</p>;
  const change = (value - previous) / Math.abs(previous);
  if (Math.abs(change) < 0.005) return <p className="text-xs text-slate-500">Same as {against}</p>;
  const good = change > 0 === upIsGood;
  return (
    <p className={`text-xs ${good ? "text-emerald-800" : "text-red-700"}`}>
      {change > 0 ? "▲" : "▼"} {formatPercent(Math.abs(change))} vs {against}
    </p>
  );
}

const Chevron = ({ flip = false }: { flip?: boolean }) => (
  <svg viewBox="0 0 24 24" className={`h-5 w-5 ${flip ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="m15 6-6 6 6 6" />
  </svg>
);

/**
 * Previous and next month buttons around the month's name (the Material 3 date picker pattern), with
 * touch-sized targets. Tapping the name opens the full list to jump straight to any month.
 */
export function MonthStepper({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const { months } = useSpendData();
  const index = months.indexOf(value);
  const step = "grid h-11 w-11 place-items-center rounded-full text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <div className="inline-flex items-center rounded-full bg-surface p-0.5 shadow-card ring-1 ring-slate-200/70">
      <button type="button" aria-label="Previous month" disabled={index <= 0} onClick={() => onChange(months[index - 1])} className={step}>
        <Chevron />
      </button>
      <label className="relative min-w-[6.5rem] cursor-pointer px-1 text-center text-sm font-semibold text-slate-900">
        {monthLabel(value)}
        <select aria-label="Jump to a month" value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0">
          {[...months].reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>
      </label>
      <button type="button" aria-label="Next month" disabled={index < 0 || index >= months.length - 1} onClick={() => onChange(months[index + 1])} className={step}>
        <Chevron flip />
      </button>
    </div>
  );
}

/** Shown instead of a page's content until there's data to show. */
export function NeedsData({ children, loading: placeholder }: { children: ReactNode; loading?: ReactNode }) {
  const { loading, items } = useSpendData();
  if (loading) return <>{placeholder ?? <PageSkeleton />}</>;
  if (!items.length) {
    return (
      <EmptyState
        art="statement"
        title="Start with a bank statement"
        action={<Link href="/import/" className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500">Import statements</Link>}
      >
        Import PDF, CSV or Excel statements from any bank, or load the made-up demo statements to look around. Everything stays in this browser.
      </EmptyState>
    );
  }
  return <>{children}</>;
}

function PageSkeleton() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading your data">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-64" />
      <Skeleton className="h-40" />
    </div>
  );
}

/** A gentle note when some payments still need a category, since totals can shift once they're sorted. */
export function ReviewNote() {
  const { groups, items } = useSpendData();
  if (!groups.length) return null;
  const rows = items.filter((i) => i.review).length;
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
      {groups.length} {groups.length === 1 ? "payee needs" : "payees need"} a quick look ({rows} payments), so category totals may shift a little.{" "}
      <Link href="/review/" className="font-medium underline">Review them</Link>
    </p>
  );
}
