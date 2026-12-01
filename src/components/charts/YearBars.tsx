"use client";

// Each category's spending over the latest 12 months against the 12 before, as a pair of thin bars.
// The earlier year is the lighter blue, so the order reads at a glance; the change is written beside it.
import { formatInr, formatPercent } from "@/lib/format";
import type { YearOnYearRow } from "@/lib/insights/insights";

export default function YearBars({ rows, recentLabel, beforeLabel }: { rows: YearOnYearRow[]; recentLabel: string; beforeLabel: string }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.recent, r.before]));
  return (
    <figure aria-label={`Spending by category, ${beforeLabel} against ${recentLabel}`}>
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-r-[3px]" style={{ background: "var(--viz-earlier)" }} />{beforeLabel}</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-r-[3px]" style={{ background: "var(--viz-recent)" }} />{recentLabel}</span>
      </div>
      <ul className="space-y-3">
        {rows.map((row) => {
          const change = row.before > 0 ? (row.recent - row.before) / row.before : null;
          return (
            <li key={row.category} className="grid grid-cols-[7.5rem_1fr] items-center gap-x-3 sm:grid-cols-[11rem_1fr_7rem]">
              <span className="truncate text-sm text-slate-700" title={row.category}>{row.category}</span>
              <div className="space-y-1" title={`${row.category}: ${formatInr(row.before, true)} then ${formatInr(row.recent, true)}`}>
                {[["before", row.before, "var(--viz-earlier)"], ["recent", row.recent, "var(--viz-recent)"]].map(([key, value, color]) => (
                  <div key={key as string} className="flex items-center gap-2">
                    <div className="anim-grow-x h-2.5 rounded-r-[4px]" style={{ width: `${(Math.max(0, value as number) / max) * 85}%`, background: color as string }} />
                    <span className="text-xs tabular-nums text-slate-500">{formatInr(value as number, true)}</span>
                  </div>
                ))}
              </div>
              <span className={`col-start-2 text-sm tabular-nums sm:col-start-auto sm:text-right ${change === null ? "text-slate-500" : change > 0 ? "text-red-700" : "text-emerald-800"}`}>
                {change === null ? "new" : `${change > 0 ? "▲" : "▼"} ${formatPercent(Math.abs(change))}`}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
