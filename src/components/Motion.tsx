"use client";

// Small pieces of motion and loading. Everything respects the device's reduced-motion setting.
import { useEffect, useState, type ReactNode } from "react";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** A number that counts up to its value when it first shows, or when the value changes. */
export function CountUp({ value, format, duration = 700 }: { value: number; format: (v: number) => string; duration?: number }) {
  // Start from zero, so the first frame doesn't flash the final figure before counting up to it
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? value : 0));
  useEffect(() => {
    if (prefersReducedMotion()) {
      const id = requestAnimationFrame(() => setShown(value));
      return () => cancelAnimationFrame(id);
    }
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

/** A soft pulsing placeholder in the shape of the content that is loading. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-2xl bg-slate-200/70 ${className}`} aria-hidden />;
}

/** The dashboard's outline while the data loads from the browser's storage. */
export function DashboardSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-label="Loading your data">
      <div className="flex items-end justify-between">
        <div className="space-y-2"><Skeleton className="h-7 w-40" /><Skeleton className="h-4 w-28" /></div>
        <Skeleton className="h-11 w-48 rounded-full" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}

/** A friendly empty state: a small drawing, a line of explanation and the next step. */
export function EmptyState({ art, title, children, action }: { art: "statement" | "done" | "goal" | "search"; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl bg-surface px-6 py-10 text-center shadow-card">
      <Art kind={art} />
      <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
      {children && <div className="mt-1 max-w-md text-sm text-slate-600">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

function Art({ kind }: { kind: "statement" | "done" | "goal" | "search" }) {
  const common = { width: 120, height: 96, viewBox: "0 0 120 96", "aria-hidden": true } as const;
  if (kind === "statement") {
    return (
      <svg {...common}>
        <circle cx="60" cy="50" r="42" fill="var(--viz-ring-track)" />
        <rect x="36" y="16" width="44" height="60" rx="6" fill="var(--surface)" stroke="var(--viz-income)" strokeWidth="2.5" />
        <path d="M44 30h28M44 39h22M44 48h26M44 57h16" stroke="var(--viz-ink-muted)" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="82" cy="66" r="14" fill="var(--viz-income)" />
        <text x="82" y="71" textAnchor="middle" fontSize="15" fontWeight="700" fill="white">₹</text>
      </svg>
    );
  }
  if (kind === "done") {
    return (
      <svg {...common}>
        <circle cx="60" cy="48" r="40" fill="var(--viz-ring-track)" />
        <circle cx="60" cy="48" r="24" fill="var(--viz-income)" />
        <path d="m49 48 8 8 15-16" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="22" cy="20" r="4" fill="var(--viz-cat-3)" /><circle cx="98" cy="18" r="3" fill="var(--viz-cat-2)" /><circle cx="100" cy="78" r="4" fill="var(--viz-cat-4)" />
      </svg>
    );
  }
  if (kind === "goal") {
    return (
      <svg {...common}>
        <circle cx="60" cy="48" r="40" fill="var(--viz-ring-track)" />
        <circle cx="60" cy="48" r="28" fill="none" stroke="var(--viz-income)" strokeWidth="5" />
        <circle cx="60" cy="48" r="16" fill="none" stroke="var(--viz-cat-2)" strokeWidth="5" />
        <circle cx="60" cy="48" r="5" fill="var(--viz-cat-4)" />
        <path d="M60 48 88 20m0 0h-9m9 0v9" stroke="var(--viz-ink)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="60" cy="48" r="40" fill="var(--viz-ring-track)" />
      <circle cx="54" cy="42" r="18" fill="var(--surface)" stroke="var(--viz-income)" strokeWidth="5" />
      <path d="m67 55 16 16" stroke="var(--viz-income)" strokeWidth="6" strokeLinecap="round" />
    </svg>
  );
}
