import { describe, expect, it } from "vitest";
import { BATCH_SIZE, buildPrompt, suggestCategories, type MessagesClient } from "../suggest";
import { maskKey } from "../settings";

interface Call {
  model: string;
  content: string;
}

/** A stand-in for the SDK client that records what would be sent and answers like Claude would. */
function fakeClient(answer: (names: string[]) => { payee: string; category: string }[], stop = "end_turn") {
  const calls: Call[] = [];
  const client = {
    messages: {
      parse: async (params: { model: string; messages: { content: string }[] }) => {
        const content = params.messages[0].content;
        calls.push({ model: params.model, content });
        const names = content.split("\n").filter((l) => /^\d+\. /.test(l)).map((l) => l.replace(/^\d+\. /, ""));
        return { stop_reason: stop, parsed_output: { suggestions: answer(names) } };
      },
    },
  } as unknown as MessagesClient;
  return { client, calls };
}

describe("suggestCategories", () => {
  it("sends only the payee names, in batches of 50", async () => {
    const names = Array.from({ length: 120 }, (_, i) => `SHOP NUMBER ${i}`);
    const { client, calls } = fakeClient((batch) => batch.map((payee) => ({ payee, category: "Shopping" })));
    const result = await suggestCategories(client, "claude-haiku-5-5", names, "debit");
    expect(calls).toHaveLength(Math.ceil(120 / BATCH_SIZE));
    expect(calls[0].model).toBe("claude-haiku-5-5");
    expect(result.size).toBe(120);
    for (const call of calls) {
      // Nothing that looks like money, a date, a UPI ID or a reference number
      expect(call.content).not.toMatch(/₹|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|@|\d{6,}/);
    }
  });

  it("ignores answers for names it wasn't asked about", async () => {
    const { client } = fakeClient(() => [{ payee: "SOMEONE ELSE", category: "Travel" }, { payee: "KUMAR STORES", category: "Groceries" }]);
    const result = await suggestCategories(client, "claude-opus-5-5", ["KUMAR STORES"], "debit");
    expect([...result]).toEqual([["KUMAR STORES", "Groceries"]]);
  });

  it("asks with spending categories for money out and income categories for money in", () => {
    expect(buildPrompt(["X"], "debit")).toContain("Food & Dining");
    expect(buildPrompt(["X"], "debit")).not.toContain("Salary");
    expect(buildPrompt(["X"], "credit")).toContain("Salary");
    expect(buildPrompt(["X"], "credit")).not.toContain("Groceries");
  });

  it("explains a refusal instead of failing silently", async () => {
    const { client } = fakeClient(() => [], "refusal");
    await expect(suggestCategories(client, "claude-opus-5-5", ["X"], "debit")).rejects.toThrow(/declined/);
  });
});

describe("maskKey", () => {
  it("never shows the whole key", () => {
    const key = "test-key-not-real-abcdefghijklmnopqrstuvwxyz0123456789";
    expect(maskKey(key)).toBe("test-key-n...6789");
    expect(maskKey(key)).not.toContain("abcdefghij");
  });
});
