"use client";

import { useMemo, useState } from "react";
import { formatInr } from "@/lib/format";
import { SPENDING_CATEGORIES, monthLabel } from "@/lib/insights/insights";
import { getDb } from "@/lib/store/db";
import { saveBudgets } from "@/lib/store/store";
import { useSpendData } from "./SpendData";
import { Card, NeedsData } from "./ui";

/** Rupees as typed ("12,000" or "12000.50") to paise; blank or invalid is 0. */
function toPaise(text: string): number {
  const value = Number(text.replace(/[,₹\s]/g, ""));
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : 0;
}

const toText = (paise: number | undefined) => (paise ? String(Math.round(paise / 100)) : "");

export default function Budgets() {
  return (
    <NeedsData>
      <BudgetsView />
    </NeedsData>
  );
}

function BudgetsView() {
  const { budgets, summaries, months } = useSpendData();
  const recent = months.slice(-3);
  const averages = useMemo(() => {
    const out = new Map<string, number>();
    for (const category of SPENDING_CATEGORIES) {
      const total = recent.reduce((s, m) => s + Math.max(0, summaries.get(m)?.byCategory.get(category) ?? 0), 0);
      out.set(category, recent.length ? Math.round(total / recent.length / 10000) * 10000 : 0); // to the nearest ₹100
    }
    return out;
  }, [summaries, recent]);

  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(SPENDING_CATEGORIES.map((c) => [c, toText(budgets.get(c))])));
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const total = SPENDING_CATEGORIES.reduce((s, c) => s + toPaise(draft[c] ?? ""), 0);
  const changed = SPENDING_CATEGORIES.some((c) => toPaise(draft[c] ?? "") !== (budgets.get(c) ?? 0));

  function fillFromAverages() {
    setDraft((d) => Object.fromEntries(SPENDING_CATEGORIES.map((c) => [c, d[c] || toText(averages.get(c))])));
    setStatus("idle");
  }

  async function save() {
    setStatus("saving");
    await saveBudgets(getDb(), SPENDING_CATEGORIES.map((category) => ({ category, amount: toPaise(draft[category] ?? "") })));
    setStatus("saved");
  }

  const span = recent.length ? `${monthLabel(recent[0], false)} to ${monthLabel(recent[recent.length - 1], false)}` : "";

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={fillFromAverages} className="rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-sm hover:bg-slate-50">Fill empty ones with my 3-month average</button>
        <span className="text-sm text-slate-500">Averages from {span}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] text-sm">
          <thead className="text-left text-slate-600">
            <tr className="border-b border-slate-200">
              <th className="py-2 pr-3 font-medium">Category</th>
              <th className="py-2 pr-3 text-right font-medium">3-month average</th>
              <th className="py-2 font-medium">Monthly budget (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-separator">
            {SPENDING_CATEGORIES.map((category) => (
              <tr key={category}>
                <td className="py-2 pr-3 text-slate-900">{category}</td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-500">{averages.get(category) ? formatInr(averages.get(category)!, true) : "-"}</td>
                <td className="py-2">
                  <input
                    inputMode="decimal"
                    aria-label={`Monthly budget for ${category}`}
                    placeholder="No budget"
                    value={draft[category] ?? ""}
                    onChange={(e) => { setDraft({ ...draft, [category]: e.target.value }); setStatus("idle"); }}
                    className="w-36 rounded-full px-2 py-1 text-right tabular-nums bg-slate-900/[0.06] font-medium text-teal-700"
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200">
              <td className="py-2 pr-3 font-medium text-slate-900">Total</td>
              <td />
              <td className="py-2 font-semibold tabular-nums text-slate-900">{formatInr(total, true)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button onClick={() => void save()} disabled={!changed || status === "saving"} className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
          {status === "saving" ? "Saving..." : "Save budgets"}
        </button>
        {status === "saved" && !changed && <span className="text-sm text-emerald-800">✓ Saved. This month and Trends now show them.</span>}
      </div>
    </Card>
  );
}
