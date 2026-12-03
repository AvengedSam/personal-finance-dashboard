"use client";

// Loads everything saved in this browser once, keeps it live as it changes, and categorises it.
import { useLiveQuery } from "dexie-react-hooks";
import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type ReactNode } from "react";
import { categoriseAll, reviewGroups, type Categorised, type ReviewGroup } from "@/lib/categorise/categorise";
import { isCategory, type Category } from "@/lib/categorise/categories";
import { summariseMonths, type MonthSummary } from "@/lib/insights/insights";
import { isDemoImport } from "@/lib/samples/demo";
import { getDb } from "@/lib/store/db";
import { loadSnapshot, type Snapshot } from "@/lib/store/store";
import { demoExpecting, demoShown, ensureDemo, isPreparingDemo, subscribeDemo } from "./demoLoader";

interface SpendData {
  loading: boolean;
  snapshot: Snapshot | null;
  items: Categorised[];
  groups: ReviewGroup[];
  summaries: Map<string, MonthSummary>;
  months: string[]; // months that have transactions, oldest first
  budgets: Map<string, number>;
  demo: boolean; // everything saved is the made-up demo data
  preparingDemo: boolean; // first visit: the demo statements are being loaded
}

const EMPTY: SpendData = { loading: true, snapshot: null, items: [], groups: [], summaries: new Map(), months: [], budgets: new Map(), demo: false, preparingDemo: false };
const SpendDataContext = createContext<SpendData>(EMPTY);

export function SpendDataProvider({ children }: { children: ReactNode }) {
  const snapshot = useLiveQuery(() => loadSnapshot(getDb()), []);
  const preparing = useSyncExternalStore(subscribeDemo, isPreparingDemo, () => false);
  const expecting = useSyncExternalStore(subscribeDemo, demoExpecting, () => 0);
  // Still loading the demo, or loaded but the live data hasn't caught up with every statement yet
  const preparingDemo = preparing || (expecting > 0 && (snapshot?.imports.length ?? 0) < expecting);
  useEffect(() => {
    void ensureDemo(getDb());
  }, []);
  useEffect(() => {
    if (expecting > 0 && snapshot && snapshot.imports.length >= expecting) demoShown();
  }, [expecting, snapshot]);
  const value = useMemo<SpendData>(() => {
    if (!snapshot || preparingDemo) return { ...EMPTY, preparingDemo };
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
      demo: snapshot.imports.length > 0 && snapshot.imports.every(isDemoImport),
      preparingDemo: false,
    };
  }, [snapshot, preparingDemo]);
  return <SpendDataContext.Provider value={value}>{children}</SpendDataContext.Provider>;
}

export function useSpendData() {
  return useContext(SpendDataContext);
}
