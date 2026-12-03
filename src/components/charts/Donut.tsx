"use client";

// Part of a whole as a donut: the six biggest slices in a fixed colour order, the rest folded into
// "Other". A 2px gap separates slices and the legend names every slice with its amount.
// Hovering or focusing a slice shows it in the middle.
import Link from "next/link";
import { useState } from "react";
import { formatInr, formatPercent } from "@/lib/format";

export interface Slice {
  label: string;
  value: number;
}

const MAX_SLICES = 6;

function arcPath(cx: number, cy: number, inner: number, outer: number, start: number, end: number): string {
  const sweep = Math.min(end - start, Math.PI * 2 - 0.0001);
  const finish = start + sweep;
  const large = sweep > Math.PI ? 1 : 0;
  const point = (r: number, a: number) => `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
  return `M${point(outer, start)} A${outer},${outer} 0 ${large} 1 ${point(outer, finish)} L${point(inner, finish)} A${inner},${inner} 0 ${large} 0 ${point(inner, start)} Z`;
}

export default function Donut({ slices, label, centreCaption, hrefFor }: { slices: Slice[]; label: string; centreCaption: string; hrefFor?: (label: string) => string }) {
  const [active, setActive] = useState<number | null>(null);
  const positive = slices.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  const shown = positive.slice(0, MAX_SLICES);
  const rest = positive.slice(MAX_SLICES).reduce((s, x) => s + x.value, 0);
  const parts = rest > 0 ? [...shown, { label: "Other", value: rest }] : shown;
  const total = parts.reduce((s, p) => s + p.value, 0);
  const colour = (i: number) => (parts[i].label === "Other" && rest > 0 ? "var(--viz-other)" : `var(--viz-cat-${i + 1})`);

  const arcs = parts.reduce<{ start: number; end: number }[]>((acc, p) => {
    const start = acc.length ? acc[acc.length - 1].end : -Math.PI / 2;
    return [...acc, { start, end: start + (total > 0 ? (p.value / total) * Math.PI * 2 : 0) }];
  }, []);
  const focus = active !== null ? parts[active] : null;

  return (
    <figure aria-label={label} className="flex flex-col items-center gap-5">
      <div className="relative h-44 w-44 shrink-0">
        <svg viewBox="0 0 200 200" className="h-full w-full" role="img" aria-label={label}>
          {parts.map((p, i) => (
            <path
              key={p.label}
              d={arcPath(100, 100, 64, 92, arcs[i].start, arcs[i].end)}
              fill={colour(i)}
              stroke="var(--surface)"
              strokeWidth={2}
              opacity={active !== null && active !== i ? 0.45 : 1}
              tabIndex={0}
              aria-label={`${p.label}: ${formatInr(p.value, true)}, ${formatPercent(p.value / total)}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
              className="anim-fade"
              style={{ outline: "none", transition: "opacity 120ms", animationDelay: `${i * 50}ms` }}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="max-w-[7rem] truncate text-xs text-slate-500">{focus ? focus.label : centreCaption}</p>
            <p className="font-rounded text-xl font-semibold tracking-tight tabular-nums text-slate-900">{formatInr(focus ? focus.value : total, true)}</p>
            {focus && <p className="text-xs text-slate-500">{formatPercent(focus.value / total)}</p>}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {parts.map((p, i) => (
          <li key={p.label} className={`flex items-center gap-2 rounded-md px-1 ${active === i ? "bg-slate-50" : ""}`} onMouseEnter={() => setActive(i)} onMouseLeave={() => setActive(null)}>
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: colour(i) }} />
            {hrefFor && p.label !== "Other" ? (
              <Link href={hrefFor(p.label)} className="min-w-0 flex-1 truncate text-slate-700 hover:text-teal-700 hover:underline" title={`Open ${p.label}`}>{p.label}</Link>
            ) : (
              <span className="min-w-0 flex-1 truncate text-slate-700" title={p.label}>{p.label}</span>
            )}
            <span className="tabular-nums text-slate-900">{formatInr(p.value, true)}</span>
            <span className="w-10 text-right tabular-nums text-xs text-slate-500">{formatPercent(p.value / total)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
