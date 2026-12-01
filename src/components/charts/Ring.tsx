// A small progress ring: the fill is blue up to 100% and red past it, on a lighter blue track,
// with the figure in words in the middle.
export default function Ring({ fraction, label, size = 64 }: { fraction: number; label: string; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, fraction));
  const over = fraction > 1;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--viz-ring-track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? "var(--viz-critical)" : "var(--viz-series-1)"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled * c} ${c}`}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-xs font-semibold tabular-nums text-slate-900">{Math.round(fraction * 100)}%</span>
    </div>
  );
}
