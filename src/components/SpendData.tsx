"use client";

// Loads everything saved in this browser once, keeps it live as it changes, and categorises it.
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { categoriseAll, reviewGroups, type Categorised, type ReviewGroup } from "@/lib/categorise/categorise";
import { isCategory, type Category } from "@/lib/categorise/categories";
import { summariseMonths, type MonthSummary } from "@/lib/insights/insights";
import { getDb } from "@/lib/store/db";
import { loadSnapshot, type Snapshot } from "@/lib/store/store";

interface SpendData {
  loading: boolean;
  snapshot: Snapshot | null;
  items: Categorised[];
  groups: ReviewGroup[];
  summaries: Map<string, MonthSummary>;
  months: string[]; // months that have transactions, oldest first
  budgets: Map<string, number>;
}

const EMPTY: SpendData = { loading: true, snapshot: null, items: [], groups: [], summaries: new Map(), months: [], budgets: new Map() };
const SpendDataContext = createContext<SpendData>(EMPTY);

export function SpendDataProvider({ children }: { children: ReactNode }) {
  const snapshot = useLiveQuery(() => loadSnapshot(getDb()), []);
  const value = useMemo<SpendData>(() => {
    if (!snapshot) return EMPTY;
    const holderNames = [...new Set(snapshot.imports.map((i) => i.holderName).filter((n): n is string => Boolean(n)))];
    const aiSuggestions = new Map(snapshot.aiSuggestions.filter((s) => isCategory(s.category)).map((s) => [s.payeeKey, s.category as Category]));
    const items = categoriseAll(snapshot.transactions, snapshot.rules, snapshot.histories, { holderNames, aiSuggestions });
    const summaries = summariseMonths(items);
    return {
      loading: false,
      snapshot,
      items,
      groups: reviewGroups(items),
      summaries,
      months: [...summaries.keys()].sort(),
      budgets: new Map(snapshot.budgets.map((b) => [b.category, b.amount])),
    };
  }, [snapshot]);
  return <SpendDataContext.Provider value={value}>{children}</SpendDataContext.Provider>;
}

export function useSpendData() {
  return useContext(SpendDataContext);
}
