import { beforeEach, describe, expect, it } from "vitest";
import { findLayout, forgetLayout, saveLayout } from "../layoutStore";

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) { return this.data.get(key) ?? null; }
  setItem(key: string, value: string) { this.data.set(key, value); }
}

const setStorage = (storage: unknown) => {
  (globalThis as { localStorage?: unknown }).localStorage = storage;
};

describe("layoutStore", () => {
  beforeEach(() => setStorage(new MemoryStorage()));

  it("remembers and forgets a mapping by fingerprint", () => {
    saveLayout({ fingerprint: "abc", headerRow: 4, mapping: { date: 0, description: 1, amount: 2 } });
    expect(findLayout("abc")).toMatchObject({ headerRow: 4, mapping: { date: 0, description: 1, amount: 2 } });
    forgetLayout("abc");
    expect(findLayout("abc")).toBeNull();
  });

  it("carries on when storage is blocked", () => {
    setStorage({
      getItem() { throw new Error("blocked"); },
      setItem() { throw new Error("blocked"); },
    });
    expect(() => saveLayout({ fingerprint: "x", headerRow: 0, mapping: {} })).not.toThrow();
    expect(findLayout("x")).toBeNull();
  });
});
