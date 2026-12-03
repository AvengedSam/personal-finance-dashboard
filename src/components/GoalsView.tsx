"use client";

// Savings goals: a name, a target and a month to reach it by. Progress is what you've kept (income minus
// spending; investing counts as kept) since the goal's start month, so every goal draws on the same pool.
import { useState } from "react";
import { formatInr, formatPercent } from "@/lib/format";
import { goalProgress } from "@/lib/insights/extra";
import { monthLabel, shiftMonth } from "@/lib/insights/insights";
import { getDb } from "@/lib/store/db";
import { deleteGoal, saveGoal } from "@/lib/store/store";
import Ring from "./charts/Ring";
import { EmptyState } from "./Motion";
import { useSpendData } from "./SpendData";
import { Card, NeedsData } from "./ui";

export default function GoalsView() {
  return (
    <NeedsData>
      <View />
    </NeedsData>
  );
}

function View() {
  const { snapshot, summaries, months } = useSpendData();
  const latest = months[months.length - 1];
  const goals = snapshot?.goals ?? [];

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        {goals.length === 0 ? (
          <EmptyState art="goal" title="No goals yet">
            Add a goal on the right: a trip, a new phone, an emergency fund. You&apos;ll see how much you&apos;ve put by and what it takes each month to get there.
          </EmptyState>
        ) : (
          goals.map((g) => {
            const p = goalProgress(g, summaries, latest);
            return (
              <Card key={g.id} className="anim-fade">
                <div className="flex items-center gap-4">
                  <Ring fraction={Math.min(1, p.fraction)} size={72} label={`${g.name}: ${formatPercent(p.fraction)} saved`} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="truncate text-lg font-semibold text-slate-900">{g.name}</h2>
                      <button onClick={() => g.id !== undefined && window.confirm(`Delete the goal "${g.name}"?`) && void deleteGoal(getDb(), g.id)} className="shrink-0 text-sm text-slate-500 hover:text-rose-600">Delete</button>
                    </div>
                    <p className="text-sm text-slate-600">
                      <span className="font-semibold text-slate-900">{formatInr(p.saved, true)}</span> of {formatInr(g.target, true)} · by {monthLabel(g.targetMonth)}
                    </p>
                    <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--viz-ring-track)]">
                      <div className="anim-grow-x h-full rounded-full" style={{ width: `${Math.min(100, p.fraction * 100)}%`, background: p.onTrack ? "var(--viz-income)" : "var(--viz-cat-3)" }} />
                    </div>
                    <p className="mt-2 text-xs text-slate-500">
                      {p.fraction >= 1
                        ? "✓ Reached. Well done."
                        : `${p.onTrack ? "✓ On track" : "Behind"}: you keep about ${formatInr(p.averageKept, true)} a month, and it needs ${formatInr(p.neededPerMonth, true)} a month for the next ${p.monthsLeft} ${p.monthsLeft === 1 ? "month" : "months"}.`}
                    </p>
                  </div>
                </div>
              </Card>
            );
          })
        )}
        <p className="text-xs text-slate-500">
          Progress counts everything you&apos;ve kept since a goal&apos;s start month: income minus spending, with investing counted as kept. All goals draw on the same money, so read them together.
        </p>
      </div>
      <NewGoal months={months} latest={latest} />
    </div>
  );
}

function NewGoal({ months, latest }: { months: string[]; latest: string }) {
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [start, setStart] = useState(latest);
  const [by, setBy] = useState(shiftMonth(latest, 12));
  const [error, setError] = useState<string | null>(null);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const amount = Math.round(Number(target.replace(/[,₹\s]/g, "")) * 100);
    if (!name.trim() || !(amount > 0)) return setError("Give the goal a name and an amount.");
    if (by <= start) return setError("The target month needs to be after the start month.");
    await saveGoal(getDb(), { name: name.trim(), target: amount, startMonth: start, targetMonth: by, createdAt: new Date().toISOString() });
    setName("");
    setTarget("");
    setError(null);
  }

  return (
    <Card title="Add a goal" className="h-fit">
      <form onSubmit={add} className="space-y-3 text-sm">
        <label className="block">
          <span className="text-slate-600">What for</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Goa trip" className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2" />
        </label>
        <label className="block">
          <span className="text-slate-600">Amount (₹)</span>
          <input value={target} onChange={(e) => setTarget(e.target.value)} inputMode="decimal" placeholder="50000" className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2 tabular-nums" />
        </label>
        <label className="block">
          <span className="text-slate-600">Counting from</span>
          <select value={start} onChange={(e) => setStart(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2">
            {[...months].reverse().map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="text-slate-600">Reach it by</span>
          <input type="month" value={by} onChange={(e) => setBy(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2" />
        </label>
        {error && <p role="alert" className="text-amber-700">{error}</p>}
        <button type="submit" className="w-full rounded-full bg-teal-600 px-4 py-2 font-semibold text-white hover:bg-teal-500">Add goal</button>
      </form>
    </Card>
  );
}
