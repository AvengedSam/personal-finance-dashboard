"use client";

import { CATEGORIES, type Category } from "@/lib/categorise/categories";

const GROUPS: { label: string; type: keyof typeof CATEGORIES }[] = [
  { label: "Spending", type: "expense" },
  { label: "Investments", type: "investment" },
  { label: "Income", type: "income" },
  { label: "Transfers", type: "transfer" },
];

/** Every category, grouped by type. Money in lists income first, money out lists spending first. */
export default function CategorySelect({
  value,
  direction,
  onChange,
  className = "",
  placeholder,
  label,
}: {
  value: Category | "";
  direction: "debit" | "credit";
  onChange: (category: Category) => void;
  className?: string;
  placeholder?: string;
  label: string;
}) {
  const order = direction === "credit" ? ["income", "transfer", "investment", "expense"] : ["expense", "investment", "transfer", "income"];
  const groups = [...GROUPS].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as Category)}
      className={`rounded-lg border border-slate-300 bg-surface px-2 py-1.5 text-sm text-slate-900 ${className}`}
    >
      {placeholder && <option value="" disabled>{placeholder}</option>}
      {groups.map((g) => (
        <optgroup key={g.type} label={g.label}>
          {CATEGORIES[g.type].map((c) => <option key={c} value={c}>{c}</option>)}
        </optgroup>
      ))}
    </select>
  );
}
