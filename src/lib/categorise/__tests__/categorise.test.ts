import { describe, expect, it } from "vitest";
import { SAMPLE_LAYOUTS, narrationFor, transactionsFor, type NarrationStyle } from "@/lib/samples/layouts";
import { addLabel, categoriseAll, learnedCategory, reviewGroups, type TxnInput } from "../categorise";
import { extractDetails, findAccountHolder, looksLikePerson } from "../clean";

const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
const context = { holderNames: ["DEMO USER"] };

function sampleInputs(id: NarrationStyle) {
  const layout = SAMPLE_LAYOUTS.find((l) => l.id === id)!;
  const truth = transactionsFor(layout);
  const inputs: TxnInput[] = truth.map((t, i) => ({
    id: String(i),
    date: t.date,
    description: tidy(narrationFor(id, t)),
    debit: t.direction === "debit" ? t.paise : 0,
    credit: t.direction === "credit" ? t.paise : 0,
  }));
  return { truth, inputs };
}

let row = 0;
const txn = (description: string, debit: number, credit = 0, date = "2026-11-05"): TxnInput => ({ id: String(row++), date, description, debit, credit });

describe("extractDetails", () => {
  it.each(SAMPLE_LAYOUTS.map((l) => l.id as NarrationStyle))("finds the payee and UPI ID in every %s row", (id) => {
    const { truth } = sampleInputs(id);
    for (const t of truth) {
      const d = extractDetails(tidy(narrationFor(id, t)));
      expect(d.vpa).toBe(t.vpa);
      if (t.channel !== "ATM" && t.channel !== "INTEREST" && t.channel !== "CASH") {
        const shortened = id === "monsoon" && t.channel === "UPI" ? t.payee.slice(0, 20).trim() : t.payee;
        expect(d.payee).toBe(shortened);
      }
    }
  });

  it("tags every kind of row, not only UPI", () => {
    expect(extractDetails("POS 512345XXXXXX4821 DECATHLON")).toMatchObject({ channel: "CARD", payee: "DECATHLON" });
    expect(extractDetails("TO CLG/412345678901/GREEN VALLEY APARTMENTS")).toMatchObject({ channel: "CHEQUE", payee: "GREEN VALLEY APARTMENTS" });
    expect(extractDetails("BBPS/412345678901/BESCOM")).toMatchObject({ channel: "BILLPAY", payee: "BESCOM" });
    expect(extractDetails("CASH DEP/BANGALORE")).toMatchObject({ channel: "CASH", payee: "" });
    expect(extractDetails("ACH D- LIC OF INDIA-412345678901")).toMatchObject({ channel: "NACH", payee: "LIC OF INDIA" });
  });

  it("reads real-world shapes", () => {
    expect(extractDetails("UPI/DR/412345678901/Kumar Stores/YESB/paytmqr2810050501@paytm/UPI")).toMatchObject({ channel: "UPI", payee: "KUMAR STORES", vpa: "paytmqr2810050501@paytm" });
    expect(extractDetails("NEFT CR-ICIC0000104-ACME TECHNOLOGIES PVT LTD-NOV SALARY-ICICN52024110512")).toMatchObject({ channel: "NEFT", payee: "ACME TECHNOLOGIES PVT LTD", note: "NOV SALARY" });
    expect(extractDetails("ACH D- BAJAJ FINANCE LTD-412345678901")).toMatchObject({ channel: "NACH", payee: "BAJAJ FINANCE LTD" });
  });
});

describe("looksLikePerson", () => {
  it("spots people paid by UPI", () => {
    expect(looksLikePerson(extractDetails("UPI/DR/412345678901/ROHAN MEHTA/HDFC/rohan.mehta92@okhdfcbank/dinner"))).toBe(true);
    expect(looksLikePerson(extractDetails("UPI/DR/412345678901/ANITA S/SBIN/9876543210@ybl/UPI"))).toBe(true);
  });
  it("leaves businesses alone", () => {
    expect(looksLikePerson(extractDetails("UPI/DR/412345678901/SHARMA TRADERS/HDFC/sharmatraders@okicici/UPI"))).toBe(false);
    expect(looksLikePerson(extractDetails("UPI/DR/412345678901/ZOMATO/HDFC/zomato@hdfcbank/UPI"))).toBe(false);
  });
});

describe("categoriseAll on the samples, before any labels", () => {
  it.each(SAMPLE_LAYOUTS.map((l) => l.id as NarrationStyle))("gets at least 80%% of %s right", (id) => {
    const { truth, inputs } = sampleInputs(id);
    const out = categoriseAll(inputs, [], [], context);
    const right = out.filter((o, i) => o.category === truth[i].expected.category).length;
    const rightType = out.filter((o, i) => o.type === truth[i].expected.type).length;
    expect(right / out.length).toBeGreaterThanOrEqual(0.8);
    expect(rightType / out.length).toBeGreaterThanOrEqual(0.9);
  });
});

describe("categoriseAll layers", () => {
  it("lets your rule win over the keyword map", () => {
    const [out] = categoriseAll([txn("UPI/DR/412345678901/SWIGGY/YESB/swiggy@okaxis/Payment", 50000)], [
      { payeeKey: "SWIGGY", category: "Groceries", createdAt: "" },
    ], [], context);
    expect(out).toMatchObject({ category: "Groceries", source: "rule" });
  });

  it("uses a per-row choice above everything", () => {
    const [out] = categoriseAll([{ ...txn("UPI/DR/412345678901/SWIGGY/YESB/swiggy@okaxis/Payment", 50000), manualCategory: "Travel" }], [], [], context);
    expect(out).toMatchObject({ category: "Travel", source: "manual" });
  });

  it("treats a shop paying you as a refund", () => {
    const [out] = categoriseAll([txn("UPI/CR/412345678901/AMAZON/UTIB/amazon@apl/Payment", 0, 49900)], [], [], context);
    expect(out.category).toBe("Refunds & Cashback");
  });

  it("spots transfers to yourself by the account holder's name", () => {
    const [out] = categoriseAll([txn("IMPS/P2A/412345678901/DEMO USER/self", 500000)], [], [], context);
    expect(out).toMatchObject({ category: "Own Account Transfer", type: "transfer" });
  });

  it("calls a company that pays you in two months salary, even without the word", () => {
    const out = categoriseAll([
      txn("BY TRANSFER-NEFT*HDFC0000001*HDFCN52024100112*ACME LABS PVT LTD", 0, 9000000, "2026-10-01"),
      txn("BY TRANSFER-NEFT*HDFC0000001*HDFCN52024110112*ACME LABS PVT LTD", 0, 9000000, "2026-11-01"),
    ], [], [], context);
    expect(out.map((o) => o.category)).toEqual(["Salary", "Salary"]);
  });

  it("puts people in Sent to People and flags them as new", () => {
    const [out] = categoriseAll([txn("UPI/DR/412345678901/ROHAN MEHTA/HDFC/rohan.mehta92@okhdfcbank/dinner", 120000)], [], [], context);
    expect(out).toMatchObject({ category: "Sent to People", review: "new-person" });
  });

  it("leaves an unknown shop uncategorised, for review", () => {
    const [out] = categoriseAll([txn("UPI/DR/412345678901/SRI LAKSHMI ENTERPRISES/YESB/q987654321@ybl/UPI", 34000)], [], [], context);
    expect(out).toMatchObject({ category: null, review: "uncategorised" });
  });

  it("matches a payee that looks like one you labelled", () => {
    const [out] = categoriseAll([txn("UPI/DR/412345678901/SRI LAKSHMI ENTERPRIS/YESB/q987654321@ybl/UPI", 34000)], [
      { payeeKey: "SRI LAKSHMI ENTERPRISES", category: "Groceries", createdAt: "" },
    ], [], context);
    expect(out).toMatchObject({ category: "Groceries", source: "similar", review: "check" });
  });
});

describe("AI suggestions", () => {
  it("are used only for payees nothing else could place, and always marked for a check", () => {
    const ai = new Map([["SRI LAKSHMI ENTERPRISES", "Groceries" as const], ["SWIGGY", "Travel" as const]]);
    const out = categoriseAll([
      txn("UPI/DR/412345678901/SRI LAKSHMI ENTERPRISES/YESB/q987654321@ybl/UPI", 34000),
      txn("UPI/DR/412345678902/SWIGGY/YESB/swiggy@okaxis/Payment", 50000),
    ], [], [], { ...context, aiSuggestions: ai });
    expect(out[0]).toMatchObject({ category: "Groceries", source: "ai", review: "check" });
    expect(out[1]).toMatchObject({ category: "Food & Dining", source: "keyword", review: null });
  });
});

describe("learning from labels", () => {
  it("learns a default once two of the last three labels agree", () => {
    let h = addLabel(undefined, "KUMAR STORES", "Shopping");
    expect(learnedCategory(h)).toBeNull();
    h = addLabel(h, "KUMAR STORES", "Groceries");
    expect(learnedCategory(h)).toBeNull();
    h = addLabel(h, "KUMAR STORES", "Groceries");
    expect(learnedCategory(h)).toBe("Groceries");
    h = addLabel(addLabel(h, "KUMAR STORES", "Shopping"), "KUMAR STORES", "Shopping");
    expect(h.labels).toEqual(["Groceries", "Shopping", "Shopping"]);
    expect(learnedCategory(h)).toBe("Shopping");
  });

  it("applies the learned default to that payee's other rows", () => {
    const history = { payeeKey: "KUMAR STORES", labels: ["Groceries", "Groceries"] as const };
    const [out] = categoriseAll([txn("UPI/DR/412345678901/KUMAR STORES/YESB/paytmqr2810050501@paytm/UPI", 34000)], [], [{ ...history, labels: [...history.labels] }], context);
    expect(out).toMatchObject({ category: "Groceries", source: "learned" });
  });
});

describe("reviewGroups", () => {
  it("groups by payee and suggests from a shared UPI ID", () => {
    const items = categoriseAll([
      txn("UPI/DR/412345678901/KUMAR GENERAL STORE/YESB/q123456789@ybl/UPI", 30000),
      txn("UPI/DR/412345678902/KGS/YESB/q123456789@ybl/UPI", 45000),
      txn("UPI/DR/412345678903/KGS/YESB/q123456789@ybl/UPI", 25000),
    ], [], [], context);
    const groups = reviewGroups(items);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ payee: "KGS", total: 70000, suggestion: { category: "Shopping" } });
    expect(groups[0].suggestion.reason).toContain("Same UPI ID");
  });

  it("suggests a bill for something paid every month", () => {
    const items = categoriseAll(["2026-08-09", "2026-09-09", "2026-10-10", "2026-11-09"].map((date) =>
      txn("UPI/DR/412345678901/GREENLEAF NETWORKS/YESB/greenleaf.net@okaxis/Autopay", 89900, 0, date)), [], [], context);
    const [group] = reviewGroups(items);
    expect(group.suggestion.category).toBe("Bills & Utilities");
    expect(group.suggestion.reason).toContain("every month around the 9th");
  });
});

describe("findAccountHolder", () => {
  it.each([
    [[["Account Holder", "DEMO USER"]], "DEMO USER"],
    [[["Name:", "Demo User"]], "DEMO USER"],
    [[["Customer Name : DEMO USER", ""]], "DEMO USER"],
    [[["Account holder: DEMO USER"]], "DEMO USER"],
    [[["Statement of Account"]], null],
  ])("reads %j", (rows, name) => {
    expect(findAccountHolder(rows)).toBe(name);
  });
});
