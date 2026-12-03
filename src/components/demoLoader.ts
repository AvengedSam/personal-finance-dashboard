"use client";

// First visit: with nothing saved yet, the app loads the four demo statements so it opens on a full dashboard.
// Clearing the demo, deleting all data or saving your own statement turns this off for this browser.
import { SAMPLE_FILES } from "@/lib/samples/files";
import type { SpendDb } from "@/lib/store/db";
import { importStatements } from "@/lib/store/store";
import { readStatementFile } from "./importLogic";

const OFF_KEY = "personal-finance:demo-off";

let preparing = false;
// After loading, how many statements the live data should show before the dashboard appears. The save finishes
// a moment before the live query delivers it, and without this the empty state would flash in between.
let expecting = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function subscribeDemo(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export const isPreparingDemo = () => preparing;
export const demoExpecting = () => expecting;

/** Called once the live data shows every demo statement. */
export function demoShown() {
  if (!expecting) return;
  expecting = 0;
  emit();
}

export function demoTurnedOff(): boolean {
  try {
    return localStorage.getItem(OFF_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoOff(off: boolean) {
  try {
    if (off) localStorage.setItem(OFF_KEY, "1");
    else localStorage.removeItem(OFF_KEY);
  } catch {
    // Storage blocked: the demo may load again on the next visit, which is harmless
  }
}

/** Reads every demo statement, then saves them all in one transaction. Returns how many were saved. */
async function loadDemoData(db: SpendDb): Promise<number> {
  const ready = [];
  for (const s of SAMPLE_FILES) {
    const bytes = new Uint8Array(await (await fetch(`/samples/${s.fileName}`)).arrayBuffer());
    const outcome = await readStatementFile(s.fileName, bytes, "password" in s ? s.password : undefined);
    if (outcome.status === "ready" && outcome.loaded.result) ready.push({ fileName: s.fileName, bytes, result: outcome.loaded.result });
  }
  const outcomes = await importStatements(db, ready);
  return outcomes.filter((o) => !o.alreadyImported).length;
}

/** Fills an empty browser with the demo statements, unless the demo was turned off. `force` turns it back on. */
export async function ensureDemo(db: SpendDb, force = false): Promise<void> {
  if (preparing) return;
  if (force) setDemoOff(false);
  else if (demoTurnedOff()) return;
  if ((await db.imports.count()) > 0) return;
  preparing = true;
  emit();
  try {
    expecting = await loadDemoData(db);
  } catch {
    // The empty state then points to the Import page
  } finally {
    preparing = false;
    emit();
  }
}
