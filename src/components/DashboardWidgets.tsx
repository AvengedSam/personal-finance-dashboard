"use client";

// The newer dashboard cards: insights, what's coming up, spending pace, bank balance and goals.
import Link from "next/link";
import { formatInr } from "@/lib/format";
import { buildInsights, goalProgress, monthlyBalances, regularTotals, spendingPace, todayIso, upcomingPayments } from "@/lib/insights/extra";
import { monthLabel, shiftMonth } from "@/lib/insights/insights";
import LineChart from "./charts/LineChart";
import { useSpendData } from "./SpendData";
import { Card, ShowAll, categoryHref } from "./ui";

const TONE = {
  good: { dot: "bg-[#16a34a]", sign: "▼" },
  bad: { dot: "bg-[#e11d48]", sign: "▲" },
  info: { dot: "bg-tint", sign: "•" },
  nudge: { dot: "bg-[#f59e0b]", sign: "↑" },
};

export function InsightsCard({ month, className = "" }: { month: string; className?: string }) {
  const { items, summaries, budgets } = useSpendData();
  const notes = buildInsights(items, summaries, month, budgets);
  return (
    <Card title="Insights" className={className}>
      {notes.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing stands out this month. Insights need a few months of statements to compare with.</p>
      ) : (
        <ul className="-my-1 divide-y divide-separator">
          {notes.map((n, i) => (
            <li
              key={i}
              className="anim-fade flex gap-3 py-2.5 text-sm text-slate-700"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TONE[n.tone].dot}`} aria-hidden />
              <span className="min-w-0">
                {n.tone === "nudge" && <span className="mr-1.5 font-semibold text-[var(--accent-orange)]">Nudge</span>}
                {n.text}
                {n.category && <> <Link href={categoryHref(n.category)} className="whitespace-nowrap font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700">See {n.category}</Link></>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

const inWords = (days: number) => (days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`);

export function ComingUpCard() {
  const { items } = useSpendData();
  const today = todayIso();
  const due = upcomingPayments(items, today).slice(0, 6);
  const totals = regularTotals(items);
  return (
    <Card title="Coming up">
      {due.length === 0 ? (
        <p className="text-sm text-slate-500">No regular payments due in the next 30 days.</p>
      ) : (
        <ul className="-my-1 divide-y divide-separator">
          {due.map((d) => (
            <li key={d.key} className="flex items-center gap-3 py-2.5">
              {/* A small date tile: the month in teal over the day */}
              <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-[10px] bg-teal-50 leading-none">
                <span className="text-[9px] font-semibold uppercase tracking-wide text-teal-700">{monthLabel(d.due.slice(0, 7)).slice(0, 3)}</span>
                <span className="mt-0.5 font-rounded text-[17px] font-semibold text-slate-900">{+d.due.slice(8, 10)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-900">{d.name}</p>
                <p className="truncate text-xs text-slate-500">{d.category} · {inWords(d.inDays)}</p>
              </div>
              <span className="shrink-0 text-sm tabular-nums text-slate-900">{formatInr(d.amount, true)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
        Regular payments come to about <span className="font-semibold text-slate-900">{formatInr(totals.all, true)}</span> a month, of which subscriptions are <span className="font-semibold text-slate-900">{formatInr(totals.subscriptions, true)}</span>.
      </p>
    </Card>
  );
}

export function PaceCard({ month, budget, className = "" }: { month: string; budget: number | null; className?: string }) {
  const { items } = useSpendData();
  const pace = spendingPace(items, month);
  const day = Math.max(1, pace.lastDay);
  const now = pace.current[day - 1] ?? 0;
  const then = pace.previous[Math.min(day, pace.previous.length) - 1] ?? 0;
  const diff = now - then;
  return (
    <Card title="Spending pace" className={className}>
      <p className="-mt-2 mb-3 text-sm text-slate-600">
        By day {day} you had spent <span className="font-semibold text-slate-900">{formatInr(now, true)}</span>,{" "}
        {Math.abs(diff) < 100 ? "the same as" : <><span className={diff > 0 ? "text-rose-600" : "text-emerald-700"}>{formatInr(Math.abs(diff), true)} {diff > 0 ? "more" : "less"}</span> than</>} by the same day of {monthLabel(shiftMonth(month, -1))}.
      </p>
      <LineChart
        key={month}
        labels={Array.from({ length: pace.days }, (_, i) => String(i + 1))}
        series={[
          { key: "now", label: monthLabel(month), color: "var(--viz-series-1)", values: pace.current, fill: true },
          { key: "before", label: monthLabel(shiftMonth(month, -1)), color: "var(--viz-ink-muted)", values: pace.previous, dashed: true },
        ]}
        reference={budget ? { value: budget, label: "Monthly budget" } : null}
        tooltipTitle={(i) => `Day ${i + 1}`}
        label={`Running total of spending through ${monthLabel(month)} against ${monthLabel(shiftMonth(month, -1))}`}
      />
    </Card>
  );
}

export function BalanceCard({ month, months }: { month: string; months: string[] }) {
  const { snapshot } = useSpendData();
  const balances = monthlyBalances(snapshot?.transactions ?? [], snapshot?.imports ?? [], months);
  const latest = balances[balances.length - 1];
  const accounts = new Set((snapshot?.imports ?? []).map((i) => i.accountKey ?? `import-${i.id}`)).size;
  return (
    <Card title="Money in the bank">
      <p className="-mt-2 text-sm text-slate-500">At the end of {monthLabel(month)}, across {accounts} {accounts === 1 ? "account" : "accounts"}</p>
      <p className="mb-2 font-rounded text-[28px] font-semibold tracking-tight tabular-nums text-slate-900">{latest === null || latest === undefined ? "--" : formatInr(latest, true)}</p>
      <LineChart
        key={month}
        labels={months.map((m) => monthLabel(m, false))}
        series={[{ key: "balance", label: "Closing balance", color: "var(--viz-income)", values: balances, fill: true }]}
        startAtZero={false}
        tooltipTitle={(i) => `End of ${monthLabel(months[i])}`}
        label="Bank balance at the end of each of the last 12 months"
      />
    </Card>
  );
}

export function GoalsCard({ month }: { month: string }) {
  const { snapshot, summaries } = useSpendData();
  const goals = snapshot?.goals ?? [];
  return (
    <Card title="Savings goals" action={goals.length ? <ShowAll href="/goals/" /> : undefined}>
      {goals.length === 0 ? (
        <p className="text-sm text-slate-500">
          No goals yet. <Link href="/goals/" className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700">Set one</Link>, like a trip or an emergency fund, and see how close you are.
        </p>
      ) : (
        <ul className="space-y-4">
          {goals.slice(0, 3).map((g) => {
            const p = goalProgress(g, summaries, month);
            return (
              <li key={g.id}>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-slate-900">{g.name}</span>
                  <span className="shrink-0 tabular-nums text-slate-600">{formatInr(p.saved, true)} of {formatInr(g.target, true)}</span>
                </div>
                <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--viz-ring-track)]">
                  <div className="anim-grow-x h-full rounded-full" style={{ width: `${Math.min(100, p.fraction * 100)}%`, background: p.onTrack ? "var(--viz-income)" : "var(--viz-cat-3)" }} />
                </div>
                <p className="mt-1 text-xs text-slate-500">{p.fraction >= 1 ? "✓ Reached" : `${p.onTrack ? "On track" : "Behind"} · needs ${formatInr(p.neededPerMonth, true)} a month until ${monthLabel(g.targetMonth)}`}</p>
              </li>
            );
          })}
        </ul>
      )}
      {goals.length === 0 && <Link href="/goals/" className="mt-3 inline-block rounded-full bg-slate-900/[0.06] px-4 py-1.5 text-sm font-medium text-teal-700 hover:bg-slate-900/[0.1]">Add a goal</Link>}
    </Card>
  );
}

