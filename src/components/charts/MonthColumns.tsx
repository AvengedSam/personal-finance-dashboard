"use client";

// Monthly columns in SVG: one series, several stacked with a 2px gap, or several side by side (grouped).
// An optional budget line runs across;
// with one series, months over it turn red and the tooltip says by how much. A table view sits below.
import { useEffect, useRef, useState } from "react";
import { formatInr, formatInrCompact } from "@/lib/format";
import { monthLabel } from "@/lib/insights/insights";

export interface ColumnSeries {
  key: string;
  label: string;
  color: string; // a CSS colour, normally one of the --viz-* variables
}

export interface ColumnDatum {
  month: string;
  values: Record<string, number>;
}

const HEIGHT = 240;
const PAD = { top: 16, right: 64, bottom: 28, left: 52 };
const GAP = 2;

function niceMax(value: number): number {
  if (value <= 0) return 100;
  const raw = value / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  return step * 4;
}

/** Top-rounded column (4px), square at the baseline. */
function columnPath(x: number, y: number, width: number, height: number, rounded: boolean): string {
  const r = rounded ? Math.min(4, width / 2, height) : 0;
  return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + width - r}Q${x + width},${y} ${x + width},${y + r}V${y + height}Z`;
}

export default function MonthColumns({
  data,
  series,
  budget = null,
  label,
  mode = "stacked",
  note,
  previous,
}: {
  data: ColumnDatum[];
  series: ColumnSeries[];
  budget?: number | null;
  label: string;
  mode?: "stacked" | "grouped";
  /** An extra line for the tooltip, worked out from that month's values. */
  note?: (values: Record<string, number>) => string | null;
  /** The same months a year earlier, drawn as faded bars behind this year's. Null where there's no data. */
  previous?: { label: string; values: (number | null)[]; color?: string };
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const single = series.length === 1;
  const grouped = mode === "grouped" && !single;
  const totals = data.map((d) => series.reduce((s, ser) => s + Math.max(0, d.values[ser.key] ?? 0), 0));
  const tallest = grouped ? Math.max(...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0))) : Math.max(...totals);
  const previousMax = Math.max(0, ...(previous?.values ?? []).map((v) => v ?? 0));
  const yMax = niceMax(Math.max(tallest, budget ?? 0, previousMax) * 1.05);
  const ghostColor = previous?.color ?? series[0]?.color;
  const change = (i: number) => {
    const before = previous?.values[i];
    return before ? (totals[i] - before) / before : null;
  };
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const slot = innerW / Math.max(1, data.length);
  const barW = grouped ? Math.max(3, Math.min(16, (slot * 0.72 - GAP * (series.length - 1)) / series.length)) : Math.max(4, Math.min(24, slot * 0.62));
  const groupW = grouped ? barW * series.length + GAP * (series.length - 1) : barW;
  const y = (v: number) => PAD.top + innerH - (v / yMax) * innerH;
  const ticks = [0, 1, 2, 3, 4].map((i) => (yMax / 4) * i);
  const labelEvery = Math.max(1, Math.ceil(44 / slot));
  const isOver = (i: number) => single && budget !== null && totals[i] > budget;
  const anyOver = data.some((_, i) => isOver(i));

  const tip = hovered !== null ? data[hovered] : null;
  const tipLeft = hovered !== null ? Math.min(Math.max(PAD.left + slot * hovered + slot / 2, 124), width - 124) : 0;

  return (
    <figure aria-label={label}>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden>
        {single ? (
          <>
            <span className="flex items-center gap-1.5"><span className="h-3 w-2.5 rounded-t-[3px]" style={{ background: series[0].color }} />{budget !== null ? "Within budget" : series[0].label}</span>
            {anyOver && <span className="flex items-center gap-1.5"><span className="h-3 w-2.5 rounded-t-[3px]" style={{ background: "var(--viz-critical)" }} />Over budget</span>}
          </>
        ) : (
          series.map((s) => <span key={s.key} className="flex items-center gap-1.5"><span className="h-3 w-2.5 rounded-t-[3px]" style={{ background: s.color }} />{s.label}</span>)
        )}
        {previous && <span className="flex items-center gap-1.5"><span className="h-3 w-3.5 rounded-t-[3px] opacity-50" style={{ background: ghostColor }} />{previous.label}</span>}
        {budget !== null && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: "var(--viz-ink)" }} />Monthly budget</span>}
      </div>

      <div ref={wrapRef} className="relative min-w-0" onMouseLeave={() => setHovered(null)}>
        <svg width={width} height={HEIGHT} role="img" aria-label={label} className="block max-w-full">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--viz-baseline)" : "var(--viz-grid)"} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--viz-ink-muted)" style={{ fontVariantNumeric: "tabular-nums" }}>{formatInrCompact(t)}</text>
            </g>
          ))}

          {previous && data.map((d, i) => {
            const value = previous.values[i];
            if (!value || value <= 0) return null;
            const ghostW = Math.min(slot * 0.92, groupW + 10);
            const top = y(value);
            // Last year's month sits behind this year's, a little wider and half see-through
            return <path key={`ghost-${d.month}`} d={columnPath(PAD.left + slot * i + (slot - ghostW) / 2, top, ghostW, Math.max(0, y(0) - top), true)} fill={ghostColor} opacity={0.5} />;
          })}

          {data.map((d, i) => {
            const x = PAD.left + slot * i + (slot - groupW) / 2;
            if (grouped) {
              return (
                <g key={d.month} opacity={hovered !== null && hovered !== i ? 0.75 : 1}>
                  {series.map((s, k) => {
                    const value = Math.max(0, d.values[s.key] ?? 0);
                    const top = y(value);
                    return <path key={s.key} d={columnPath(x + k * (barW + GAP), top, barW, Math.max(0, y(0) - top), true)} fill={s.color} className="anim-grow" style={{ animationDelay: `${i * 25}ms` }} />;
                  })}
                  {i % labelEvery === 0 && (
                    <text x={x + groupW / 2} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--viz-ink-muted)">{monthLabel(d.month, false)}</text>
                  )}
                </g>
              );
            }
            let base = 0;
            const visible = series.filter((s) => (d.values[s.key] ?? 0) > 0);
            return (
              <g key={d.month} opacity={hovered !== null && hovered !== i ? 0.75 : 1}>
                {visible.map((s, k) => {
                  const value = d.values[s.key] ?? 0;
                  const top = y(base + value);
                  const bottom = y(base) - (k > 0 ? GAP : 0);
                  base += value;
                  const h = Math.max(0, bottom - top);
                  const color = isOver(i) ? "var(--viz-critical)" : s.color;
                  return <path key={s.key} d={columnPath(x, top, barW, h, k === visible.length - 1)} fill={color} className="anim-grow" style={{ animationDelay: `${i * 25}ms` }} />;
                })}
                {i % labelEvery === 0 && (
                  <text x={x + groupW / 2} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--viz-ink-muted)">{monthLabel(d.month, false)}</text>
                )}
              </g>
            );
          })}

          {budget !== null && (
            <g>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(budget)} y2={y(budget)} stroke="var(--viz-ink)" strokeWidth={2} strokeLinecap="round" />
              <text x={width - PAD.right + 6} y={y(budget)} dy="-0.2em" fontSize={11} fill="var(--viz-ink-2)">Budget</text>
              <text x={width - PAD.right + 6} y={y(budget)} dy="1em" fontSize={11} fill="var(--viz-ink-2)" style={{ fontVariantNumeric: "tabular-nums" }}>{formatInrCompact(budget)}</text>
            </g>
          )}

          {data.map((d, i) => (
            <rect
              key={d.month}
              x={PAD.left + slot * i}
              y={PAD.top}
              width={slot}
              height={innerH}
              fill="transparent"
              tabIndex={0}
              aria-label={grouped
                ? `${monthLabel(d.month)}: ${series.map((s) => `${s.label} ${formatInr(d.values[s.key] ?? 0, true)}`).join(", ")}`
                : `${monthLabel(d.month)}: ${formatInr(totals[i], true)}`}
              onMouseEnter={() => setHovered(i)}
              onFocus={() => setHovered(i)}
              onBlur={() => setHovered(null)}
              style={{ outline: "none" }}
            />
          ))}
        </svg>

        {tip && hovered !== null && (
          <div className="pointer-events-none absolute top-0 z-10 w-60 -translate-x-1/2 rounded-xl border border-separator bg-surface/85 px-3 py-2 text-xs text-slate-600 shadow-[0_8px_30px_rgb(0_0_0/0.12)] backdrop-blur-xl" style={{ left: tipLeft }}>
            <p className="text-slate-500">{monthLabel(tip.month)}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-2">
                {!single && <span className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: s.color }} />{s.label}</span>}
                <span className={`font-semibold text-slate-900 ${single ? "text-sm" : ""}`}>{formatInr(tip.values[s.key] ?? 0, true)}</span>
              </p>
            ))}
            {!single && !grouped && <p className="mt-1 flex justify-between border-t border-slate-100 pt-1"><span>Total</span><span className="font-semibold text-slate-900">{formatInr(totals[hovered], true)}</span></p>}
            {note && note(tip.values) && <p className="mt-1 border-t border-slate-100 pt-1">{note(tip.values)}</p>}
            {previous && (
              <p className="mt-1 border-t border-slate-100 pt-1">
                {previous.values[hovered] ? (
                  <>
                    {previous.label}: <span className="font-semibold text-slate-900">{formatInr(previous.values[hovered] ?? 0, true)}</span>
                    {change(hovered) !== null && !grouped && (
                      <span className="block">{(change(hovered) ?? 0) > 0 ? "▲" : "▼"} {Math.abs(Math.round((change(hovered) ?? 0) * 100))}% {(change(hovered) ?? 0) > 0 ? "more" : "less"} than a year before</span>
                    )}
                  </>
                ) : (
                  <span>No data for a year before</span>
                )}
              </p>
            )}
            {budget !== null && (
              <p className={totals[hovered] > budget ? "font-medium text-red-700" : ""}>
                {totals[hovered] > budget ? `▲ Over budget by ${formatInr(totals[hovered] - budget, true)}` : `${formatInr(budget - totals[hovered], true)} under budget`}
              </p>
            )}
          </div>
        )}
      </div>

      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-slate-500 hover:text-slate-700">Show the numbers</summary>
        <div className="mt-2 max-h-72 overflow-auto rounded-lg border border-slate-200">
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-1.5 font-medium">Month</th>
                {!single && series.map((s) => <th key={s.key} className="px-3 py-1.5 text-right font-medium">{s.label}</th>)}
                {!grouped && <th className="px-3 py-1.5 text-right font-medium">{single ? series[0].label : "Total"}</th>}
                {previous && <th className="px-3 py-1.5 text-right font-medium">{previous.label}</th>}
                {budget !== null && <th className="px-3 py-1.5 text-right font-medium">Against budget</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {data.map((d, i) => (
                <tr key={d.month}>
                  <td className="px-3 py-1.5">{monthLabel(d.month)}</td>
                  {!single && series.map((s) => <td key={s.key} className="px-3 py-1.5 text-right">{formatInr(d.values[s.key] ?? 0, true)}</td>)}
                  {!grouped && <td className="px-3 py-1.5 text-right">{formatInr(totals[i], true)}</td>}
                  {previous && <td className="px-3 py-1.5 text-right text-slate-500">{previous.values[i] ? formatInr(previous.values[i] ?? 0, true) : "-"}</td>}
                  {budget !== null && <td className={`px-3 py-1.5 text-right ${totals[i] > budget ? "text-red-700" : "text-slate-500"}`}>{totals[i] > budget ? `over by ${formatInr(totals[i] - budget, true)}` : "within"}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
