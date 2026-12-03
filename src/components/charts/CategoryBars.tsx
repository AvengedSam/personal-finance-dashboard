"use client";

// Spending by category as horizontal bars, with each category's budget as a tick across its bar.
// A bar over budget turns coral and says so in words beside it.
import Link from "next/link";
import { formatInr, formatPercent } from "@/lib/format";

export interface CategoryBarRow {
  category: string;
  spent: number;
  budget: number | null;
  over: number;
}

export default function CategoryBars({ rows, total, label, hrefFor }: { rows: CategoryBarRow[]; total: number; label: string; hrefFor?: (category: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.spent, r.budget ?? 0)));
  const hasBudgets = rows.some((r) => r.budget !== null);
  const hasOver = rows.some((r) => r.over > 0);

  return (
    <figure aria-label={label}>
      {hasBudgets && (
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-r-[3px]" style={{ background: "var(--viz-series-1)" }} />Spent</span>
          {hasOver && <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-r-[3px]" style={{ background: "var(--viz-critical)" }} />Over budget</span>}
          <span className="flex items-center gap-1.5"><span className="h-3.5 w-0.5" style={{ background: "var(--viz-ink-2)" }} />Budget</span>
        </div>
      )}
      <ul className="space-y-2.5">
        {rows.map((row) => {
          const share = total > 0 ? row.spent / total : 0;
          const summary = `${row.category}: ${formatInr(row.spent, true)} spent${row.budget !== null ? ` of a ${formatInr(row.budget, true)} budget` : ""}${row.over > 0 ? `, over by ${formatInr(row.over, true)}` : ""}. ${formatPercent(share)} of spending.`;
          return (
            <li key={row.category} tabIndex={0} aria-label={summary} className="group relative grid grid-cols-[7.5rem_1fr] items-center gap-x-3 gap-y-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-teal-500 sm:grid-cols-[11rem_1fr_9.5rem]">
              {hrefFor ? (
                <Link href={hrefFor(row.category)} className="truncate text-sm text-slate-700 hover:text-teal-700 hover:underline" title={`Open ${row.category}`}>{row.category}</Link>
              ) : (
                <span className="truncate text-sm text-slate-700" title={row.category}>{row.category}</span>
              )}
              <div className="relative h-6">
                <div className="anim-grow-x absolute inset-y-0 left-0 my-auto h-3.5 rounded-r-[4px] transition-opacity group-hover:opacity-80" style={{ width: `${(row.spent / max) * 100}%`, background: row.over > 0 ? "var(--viz-critical)" : "var(--viz-series-1)" }} />
                {row.budget !== null && (
                  <div className="absolute inset-y-0 w-0.5" style={{ left: `calc(${(row.budget / max) * 100}% - 1px)`, background: "var(--viz-ink-2)" }} />
                )}
              </div>
              <span className="col-start-2 text-sm tabular-nums text-slate-900 sm:col-start-auto sm:text-right">
                {formatInr(row.spent, true)}
                {row.over > 0 && <span className="ml-1.5 whitespace-nowrap text-xs font-medium text-red-700">▲ over {formatInr(row.over, true)}</span>}
              </span>
              <span role="tooltip" className="pointer-events-none absolute left-[11rem] top-full z-10 mt-1 hidden w-max max-w-xs rounded-xl border border-separator bg-surface/85 px-3 py-2 text-xs text-slate-600 shadow-[0_8px_30px_rgb(0_0_0/0.12)] backdrop-blur-xl group-hover:block group-focus:block">
                <span className="block text-sm font-semibold text-slate-900">{formatInr(row.spent, true)}</span>
                {row.category} · {formatPercent(share)} of spending
                {row.budget !== null && <span className="block">Budget {formatInr(row.budget, true)}{row.over > 0 ? `, over by ${formatInr(row.over, true)}` : `, ${formatInr(row.budget - row.spent, true)} left`}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
