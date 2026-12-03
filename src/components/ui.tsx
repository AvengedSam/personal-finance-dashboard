"use client";

// Small pieces shared by the dashboard pages.
import Link from "next/link";
import { useSyncExternalStore, type ReactNode } from "react";
import { formatPercent } from "@/lib/format";
import { monthLabel } from "@/lib/insights/insights";
import { EmptyState, Skeleton } from "./Motion";
import { useSpendData } from "./SpendData";
import { ensureDemo } from "./demoLoader";
import { getDb } from "@/lib/store/db";

/** The page for one category: its trend, top payees and biggest payments. */
export const categoryHref = (category: string) => `/category/?name=${encodeURIComponent(category)}`;

/** A white card on the grey page: a headline title, and an optional link at its top right. */
export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl bg-surface p-4 shadow-card sm:p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          {title && <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-slate-900">{title}</h2>}
          {action && <div className="shrink-0 text-[15px]">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** A "See All ›" link, for a card's top right. */
export function ShowAll({ href, children = "See All" }: { href: string; children?: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-0.5 font-medium text-teal-700 hover:opacity-75">
      {children}
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
    </Link>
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
const PHONE = "(max-width: 639px)";
function subscribePhone(onChange: () => void) {
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True on a phone-width screen, so a page can show less on it (fewer months, shorter lists). */
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
}

export function MonthStepper({ value, onChange }: { value: string; onChange: (month: string) => void }) {
  const { months } = useSpendData();
  const index = months.indexOf(value);
  const step = "grid h-10 w-10 place-items-center rounded-full text-teal-700 hover:bg-slate-900/[0.05] disabled:text-slate-300 disabled:hover:bg-transparent sm:h-11 sm:w-11";
  return (
    <div className="inline-flex items-center rounded-full bg-surface p-0.5 shadow-card">
      <button type="button" aria-label="Previous month" disabled={index <= 0} onClick={() => onChange(months[index - 1])} className={step}>
        <Chevron />
      </button>
      <label className="relative min-w-[5.5rem] cursor-pointer px-1 text-center text-sm font-semibold text-slate-900 sm:min-w-[6.5rem]">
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
  const { loading, items, preparingDemo } = useSpendData();
  if (loading) {
    return (
      <>
        {preparingDemo && <p className="mb-3 text-sm text-slate-500" role="status">Loading the demo statements…</p>}
        {placeholder ?? <PageSkeleton />}
      </>
    );
  }
  if (!items.length) {
    return (
      <EmptyState
        art="statement"
        title="Start with a bank statement"
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Link href="/import/" className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Import statements</Link>
            <button onClick={() => void ensureDemo(getDb(), true)} className="rounded-full px-4 py-2 text-sm hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700">Show the demo</button>
          </div>
        }
      >
        Import PDF, CSV or Excel statements from any bank, or look around with two years of made-up demo data. Everything stays in this browser.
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
    <div className="flex items-center gap-3 rounded-2xl bg-surface px-4 py-3 shadow-card">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#fbbf24] text-[#422006]" aria-hidden>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round"><path d="M12 6v7M12 17.5v.01" /></svg>
      </span>
      <p className="min-w-0 flex-1 text-sm text-slate-700">
        {groups.length} {groups.length === 1 ? "payee needs" : "payees need"} a quick look ({rows} payments), so category totals may shift a little.
      </p>
      <Link href="/review/" className="shrink-0 rounded-full bg-teal-600 px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-teal-500">Review</Link>
    </div>
  );
}
