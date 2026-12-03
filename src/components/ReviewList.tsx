"use client";

import Link from "next/link";
import { useState } from "react";
import type { Category } from "@/lib/categorise/categories";
import type { ReviewGroup, ReviewReason } from "@/lib/categorise/categorise";
import { formatDate, formatInr } from "@/lib/format";
import { getDb } from "@/lib/store/db";
import { deleteRule, saveLabel } from "@/lib/store/store";
import AskClaude from "./AskClaude";
import { EmptyState, Skeleton } from "./Motion";
import CategorySelect from "./CategorySelect";
import { useSpendData } from "./SpendData";

const SECTIONS: { review: ReviewReason; title: string; blurb: string }[] = [
  { review: "uncategorised", title: "Needs a category", blurb: "These didn't match anything yet." },
  { review: "new-person", title: "New people", blurb: "Money sent to or received from people. Confirm it, or pick rent, a bill or anything else." },
  { review: "check", title: "Worth a check", blurb: "Guessed from a payee that looks like one you labelled, or suggested by Claude." },
];

export default function ReviewList() {
  const { loading, snapshot, groups } = useSpendData();

  if (loading) return <div className="space-y-3" role="status" aria-label="Loading your data"><Skeleton className="h-24" /><Skeleton className="h-48" /></div>;
  if (!snapshot?.transactions.length) {
    return (
      <p className="rounded-2xl bg-surface shadow-card p-6 text-slate-600">
        Nothing here yet. <Link href="/import/" className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700">Import a statement</Link> first.
      </p>
    );
  }

  return (
    <div className="space-y-10">
      <AskClaude />
      {groups.length === 0 ? (
        <EmptyState art="done" title="All caught up">Every transaction has a category. New statements will show anything that needs a look here.</EmptyState>
      ) : (
        SECTIONS.map((section) => {
          const list = groups.filter((g) => g.review === section.review);
          if (!list.length) return null;
          return (
            <section key={section.review}>
              <h2 className="text-lg font-semibold text-slate-900">{section.title} <span className="font-normal text-slate-500">({list.length})</span></h2>
              <p className="text-sm text-slate-500">{section.blurb}</p>
              <div className="mt-3 grid gap-3 lg:grid-cols-2">
                {list.map((group) => <ReviewCard key={group.key} group={group} />)}
              </div>
            </section>
          );
        })
      )}
      <RulesTable />
    </div>
  );
}

function ReviewCard({ group }: { group: ReviewGroup }) {
  const [category, setCategory] = useState<Category>(group.suggestion.category);
  const [remember, setRemember] = useState(true);
  const [saving, setSaving] = useState(false);
  const dates = group.rows.map((r) => r.date).sort();
  const first = group.rows[0];

  async function save() {
    setSaving(true);
    try {
      await saveLabel(getDb(), { ids: group.rows.map((r) => r.id), payeeKey: first.payeeKey, vpa: group.vpa, category, remember });
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="flex flex-col rounded-2xl bg-surface shadow-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-medium text-slate-900">{group.payee}</h3>
          {group.vpa && <p className="truncate font-mono text-xs text-slate-500">{group.vpa}</p>}
        </div>
        <p className={`shrink-0 text-right font-semibold ${group.direction === "credit" ? "text-emerald-700" : "text-slate-900"}`}>
          {group.direction === "credit" ? "+" : ""}{formatInr(group.total, true)}
        </p>
      </div>
      <p className="mt-1 text-sm text-slate-500">
        {group.rows.length} {group.direction === "credit" ? (group.rows.length === 1 ? "payment in" : "payments in") : group.rows.length === 1 ? "payment" : "payments"}
        {" · "}{dates.length > 1 ? `${formatDate(dates[0])} to ${formatDate(dates[dates.length - 1])}` : formatDate(dates[0])}
      </p>
      <p className="mt-2 break-all rounded-lg bg-slate-50 px-2 py-1 font-mono text-xs text-slate-600">{first.description}</p>
      <p className="mt-3 text-sm text-slate-700">
        <span className="font-medium">Suggested: {group.suggestion.category}.</span> {group.suggestion.reason}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        <CategorySelect label={`Category for ${group.payee}`} value={category} direction={group.direction} onChange={setCategory} />
        <label className="flex items-center gap-1.5 text-sm text-slate-600">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-teal-600" />
          Remember for this payee
        </label>
        <button onClick={() => void save()} disabled={saving} className="ml-auto rounded-full bg-teal-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
          {saving ? "Saving..." : "Save"}
        </button>
      </div>
    </article>
  );
}

function RulesTable() {
  const { snapshot } = useSpendData();
  const rules = [...(snapshot?.rules ?? [])].sort((a, b) => a.payeeKey.localeCompare(b.payeeKey));
  return (
    <section>
      <h2 className="text-lg font-semibold text-slate-900">Your rules <span className="font-normal text-slate-500">({rules.length})</span></h2>
      <p className="text-sm text-slate-500">Made when you save with &quot;Remember for this payee&quot; ticked. They always win, for past and future uploads.</p>
      {rules.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">No rules yet.</p>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl bg-surface shadow-card">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr><th className="px-3 py-2 font-medium">Payee</th><th className="px-3 py-2 font-medium">Category</th><th className="px-3 py-2"><span className="sr-only">Delete</span></th></tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {rules.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-3 py-2 text-slate-900">{rule.payeeKey}</td>
                  <td className="px-3 py-2 text-slate-700">{rule.category}</td>
                  <td className="px-3 py-2 text-right">
                    <button onClick={() => rule.id !== undefined && void deleteRule(getDb(), rule.id)} className="text-sm text-slate-500 hover:text-red-700 hover:underline">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
