import { describe, expect, it } from "vitest";
import { checkBalances } from "../check";
import { parseStatement } from "../index";
import { parseRows } from "../parse";

const csv = (rows: string[][]) => new TextEncoder().encode(rows.map((r) => r.join(",")).join("\n"));

describe("parseRows", () => {
  it("works out the direction of an unsigned single amount from the balance", () => {
    const table = [
      ["Date", "Description", "Amount", "Balance"],
      ["01/12/2024", "Opening Balance", "", "1000.00"],
      ["02/12/2024", "UPI SHOP", "200.00", "800.00"],
      ["03/12/2024", "SALARY", "500.00", "1300.00"],
    ];
    const { rows, openingBalance, ambiguous } = parseRows(table, 0, { date: 0, description: 1, amount: 2, balance: 3 });
    expect(openingBalance).toBe(100000);
    expect(ambiguous).toBe(2);
    expect(rows.map((r) => [r.debit, r.credit])).toEqual([[20000, 0], [0, 50000]]);
  });

  it("rejoins descriptions cut at a fixed width without adding spaces", () => {
    // Cut every 20 characters, the way some banks export
    const texts = ["UPI/4000123/SUNITA VERMA/sunita.verma@okdemo/home", "UPI/4000456/SWIGGY/swiggy@demopay/Payment", "NEFT CR-ACME LTD-SALARY NOV"];
    const table: string[][] = [["Date", "Particulars", "Withdrawal", "Deposit", "Balance"]];
    texts.forEach((text, i) => {
      table.push([`0${i + 1}/12/2024`, text.slice(0, 20), "10.00", "", `${990 - i * 10}.00`]);
      for (let pos = 20; pos < text.length; pos += 20) table.push(["", text.slice(pos, pos + 20), "", "", ""]);
    });
    const { rows } = parseRows(table, 0, { date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    expect(rows.map((r) => r.description)).toEqual(texts);
  });

  it("joins word-wrapped descriptions with a space", () => {
    const table = [
      ["Date", "Particulars", "Withdrawal", "Deposit", "Balance"],
      ["01/12/2024", "ATM CASH WITHDRAWAL", "500.00", "", "500.00"],
      ["", "MG ROAD BANGALORE", "", "", ""],
      ["02/12/2024", "CARD PAYMENT TO", "100.00", "", "400.00"],
      ["", "KESTREL STORES", "", "", ""],
    ];
    const { rows } = parseRows(table, 0, { date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    expect(rows.map((r) => r.description)).toEqual(["ATM CASH WITHDRAWAL MG ROAD BANGALORE", "CARD PAYMENT TO KESTREL STORES"]);
  });

  it("doesn't append footer lines or separator rows to the last transaction", () => {
    const table = [
      ["Date", "Narration", "Withdrawal", "Deposit", "Balance"],
      ["********", "********", "********", "********", "********"],
      ["01/12/2024", "UPI SHOP", "100.00", "", "900.00"],
      ["", "This is a computer generated statement", "", "", ""],
      ["", "Page 1 of 1", "", "", ""],
    ];
    const { rows } = parseRows(table, 0, { date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    expect(rows).toHaveLength(1);
    expect(rows[0].description).toBe("UPI SHOP");
  });

  it("reads Dr/Cr marker columns and overdrawn balances", () => {
    const table = [
      ["Date", "Particulars", "Amount", "Dr/Cr", "Balance"],
      ["01-Dec-2024", "CARD BILL", "1,200.00", "DR", "200.00 DR"],
      ["02-Dec-2024", "REFUND", "300.00", "CR", "100.00 CR"],
    ];
    const { rows } = parseRows(table, 0, { date: 0, description: 1, amount: 2, drcr: 3, balance: 4 });
    expect(rows.map((r) => [r.debit, r.credit, r.balance])).toEqual([[120000, 0, -20000], [0, 30000, 10000]]);
  });
});

describe("checkBalances", () => {
  it("detects newest-first files and returns rows oldest first", () => {
    const table = [
      ["Date", "Narration", "Debit", "Credit", "Balance"],
      ["03/12/2024", "C", "", "500.00", "1300.00"],
      ["02/12/2024", "B", "200.00", "", "800.00"],
      ["01/12/2024", "A", "", "1000.00", "1000.00"],
    ];
    const parsed = parseRows(table, 0, { date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    const { rows, check } = checkBalances(parsed.rows, 0);
    expect(check.order).toBe("newest-first");
    expect(check.status).toBe("ok");
    expect(rows.map((r) => r.description)).toEqual(["A", "B", "C"]);
  });

  it("flags rows that don't add up", () => {
    const table = [
      ["Date", "Narration", "Debit", "Credit", "Balance"],
      ["01/12/2024", "A", "100.00", "", "900.00"],
      ["02/12/2024", "B", "100.00", "", "850.00"],
    ];
    const parsed = parseRows(table, 0, { date: 0, description: 1, debit: 2, credit: 3, balance: 4 });
    const { check } = checkBalances(parsed.rows, 100000);
    expect(check.status).toBe("warning");
    expect(check.mismatches).toEqual([{ sourceRow: 3, expected: 80000, actual: 85000 }]);
  });
});

describe("parseStatement", () => {
  it("rejects a file that isn't a statement format", async () => {
    await expect(parseStatement("notes.docx", new Uint8Array([1, 2, 3]))).rejects.toThrow(/doesn't look like/);
  });

  it("explains when it can't find a header", async () => {
    await expect(parseStatement("x.csv", csv([["Name", "Phone"], ["A", "1"]]))).rejects.toThrow(/header row/);
  });

  it("uses a mapping the user picked over the detected one", async () => {
    const bytes = csv([
      ["Date", "Notes", "Narration", "Withdrawal", "Deposit", "Balance"],
      ["01/12/2024", "ignore me", "UPI SHOP", "100.00", "", "900.00"],
    ]);
    const auto = await parseStatement("x.csv", bytes);
    expect(auto.rows[0].description).toBe("UPI SHOP");
    const picked = await parseStatement("x.csv", bytes, { headerRow: 0, mapping: { date: 0, description: 1, debit: 3, credit: 4, balance: 5 } });
    expect(picked.rows[0].description).toBe("ignore me");
  });
});
