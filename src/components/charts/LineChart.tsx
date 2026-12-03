"use client";

// A line chart in SVG with a hover crosshair that snaps to the nearest point and lists every line's
// value there. Lines draw themselves in on first show. Used for spending pace and bank balance.
import { useEffect, useRef, useState } from "react";
import { formatInr, formatInrCompact } from "@/lib/format";

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  values: (number | null)[];
  dashed?: boolean;
  fill?: boolean; // a soft wash under the line
}

const HEIGHT = 220;
const PAD = { top: 14, right: 16, bottom: 26, left: 52 };

function niceRange(min: number, max: number): [number, number] {
  const span = Math.max(1, max - min);
  const raw = span / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 7.5, 8, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  const low = Math.floor(min / step) * step;
  return [low, low + step * 4];
}

export default function LineChart({
  labels,
  series,
  label,
  reference,
  tooltipTitle,
  startAtZero = true,
}: {
  labels: string[]; // one per x position
  series: LineSeries[];
  label: string;
  reference?: { value: number; label: string } | null;
  tooltipTitle?: (index: number) => string;
  startAtZero?: boolean;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.floor(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  if (reference) all.push(reference.value);
  const [lo, hi] = niceRange(startAtZero ? Math.min(0, ...all) : Math.min(...all), Math.max(1, ...all) * 1.04);
  const innerW = width - PAD.left - PAD.right;
  const innerH = HEIGHT - PAD.top - PAD.bottom;
  const n = Math.max(1, labels.length - 1);
  const x = (i: number) => PAD.left + (i / n) * innerW;
  const y = (v: number) => PAD.top + innerH - ((v - lo) / (hi - lo)) * innerH;
  const ticks = [0, 1, 2, 3, 4].map((i) => lo + ((hi - lo) / 4) * i);
  const labelEvery = Math.max(1, Math.ceil(labels.length / Math.max(2, Math.floor(innerW / 56))));

  const pathOf = (values: (number | null)[]) => {
    let d = "";
    values.forEach((v, i) => {
      if (v === null) return;
      d += `${d && values[i - 1] !== null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `;
    });
    return d.trim();
  };
  const areaOf = (values: (number | null)[]) => {
    const points = values.map((v, i) => (v === null ? null : [x(i), y(v)])).filter((p): p is number[] => p !== null);
    if (points.length < 2) return "";
    return `M${points[0][0]},${y(Math.max(lo, 0))} ${points.map((p) => `L${p[0]},${p[1]}`).join(" ")} L${points[points.length - 1][0]},${y(Math.max(lo, 0))} Z`;
  };

  function onMove(clientX: number) {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const i = Math.round(((clientX - rect.left - PAD.left) / innerW) * n);
    setHovered(Math.max(0, Math.min(labels.length - 1, i)));
  }

  return (
    <figure aria-label={label}>
      <div className="mb-2 flex flex-wrap gap-4 text-xs text-slate-600" aria-hidden>
        {series.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <svg width="16" height="4"><line x1="0" y1="2" x2="16" y2="2" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dashed ? "4 3" : undefined} /></svg>
            {s.label}
          </span>
        ))}
        {reference && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: "var(--viz-ink-muted)" }} />{reference.label}</span>}
      </div>
      <div
        ref={wrapRef}
        className="relative min-w-0 touch-pan-y"
        onMouseMove={(e) => onMove(e.clientX)}
        onMouseLeave={() => setHovered(null)}
        onTouchStart={(e) => onMove(e.touches[0].clientX)}
        onTouchMove={(e) => onMove(e.touches[0].clientX)}
      >
        <svg width={width} height={HEIGHT} role="img" aria-label={label} className="block max-w-full">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--viz-baseline)" : "var(--viz-grid)"} strokeWidth={1} />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--viz-ink-muted)">{formatInrCompact(t)}</text>
            </g>
          ))}
          {labels.map((l, i) => (i % labelEvery === 0 || i === labels.length - 1) && (
            <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor="middle" fontSize={11} fill="var(--viz-ink-muted)">{l}</text>
          ))}
          {reference && <line x1={PAD.left} x2={width - PAD.right} y1={y(reference.value)} y2={y(reference.value)} stroke="var(--viz-ink-muted)" strokeWidth={1.5} strokeDasharray="5 4" />}
          {series.filter((s) => s.fill).map((s) => <path key={`area-${s.key}`} d={areaOf(s.values)} fill={s.color} opacity={0.12} className="anim-fade" />)}
          {series.map((s) => (
            <path
              key={s.key}
              d={pathOf(s.values)}
              fill="none"
              stroke={s.color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
              strokeDasharray={s.dashed ? "5 4" : undefined}
              pathLength={s.dashed ? undefined : 1}
              className={s.dashed ? "anim-fade" : "anim-draw"}
            />
          ))}
          {hovered !== null && (
            <g>
              <line x1={x(hovered)} x2={x(hovered)} y1={PAD.top} y2={PAD.top + innerH} stroke="var(--viz-ink-muted)" strokeWidth={1} />
              {series.map((s) => s.values[hovered] !== null && s.values[hovered] !== undefined && (
                <circle key={s.key} cx={x(hovered)} cy={y(s.values[hovered] as number)} r={4.5} fill={s.color} stroke="var(--surface)" strokeWidth={2} />
              ))}
            </g>
          )}
        </svg>
        {hovered !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 w-52 -translate-x-1/2 rounded-xl border border-separator bg-surface/85 px-3 py-2 text-xs text-slate-600 shadow-[0_8px_30px_rgb(0_0_0/0.12)] backdrop-blur-xl"
            style={{ left: Math.min(Math.max(x(hovered), 110), width - 110) }}
          >
            <p className="text-slate-500">{tooltipTitle ? tooltipTitle(hovered) : labels[hovered]}</p>
            {series.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5"><span className="h-0.5 w-3" style={{ background: s.color }} />{s.label}</span>
                <span className="font-semibold text-slate-900">{s.values[hovered] === null || s.values[hovered] === undefined ? "-" : formatInr(s.values[hovered] as number, true)}</span>
              </p>
            ))}
          </div>
        )}
      </div>
    </figure>
  );
}
