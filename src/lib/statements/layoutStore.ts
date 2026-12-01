// Remembers column mappings the user fixed by hand, keyed by the header layout, so the same bank
// never needs fixing twice. Kept in this browser only.
import type { ColumnMapping } from "./types";

const KEY = "personal-finance:layouts:v1";

export interface SavedLayout {
  fingerprint: string;
  headerRow: number;
  mapping: ColumnMapping;
  savedAt: string;
}

function read(): Record<string, SavedLayout> {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedLayout>) : {};
  } catch {
    return {};
  }
}

function write(all: Record<string, SavedLayout>) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
  } catch {
    // Storage blocked (private window or a strict browser setting): the app still works, it just won't remember.
  }
}

export function findLayout(fingerprint: string): SavedLayout | null {
  return read()[fingerprint] ?? null;
}

/** Every saved layout, so a file whose header the detector can't find can still be matched by hand-picked row. */
export function allLayouts(): SavedLayout[] {
  return Object.values(read());
}

export function saveLayout(layout: Omit<SavedLayout, "savedAt">) {
  const all = read();
  all[layout.fingerprint] = { ...layout, savedAt: new Date().toISOString() };
  write(all);
}

export function forgetLayout(fingerprint: string) {
  const all = read();
  delete all[fingerprint];
  write(all);
}
