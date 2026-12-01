import { describe, expect, it } from "vitest";
import { classifyHeaderCell, detectHeader, layoutFingerprint, mappingFromCells } from "../header";

describe("classifyHeaderCell", () => {
  it.each([
    ["Date", "date"],
    ["Txn Date", "date"],
    ["Transaction Date", "date"],
    ["Tran Date", "date"],
    ["Value Dt", "valueDate"],
    ["Value Date", "valueDate"],
    ["Narration", "description"],
    ["Particulars", "description"],
    ["Transaction Remarks", "description"],
    ["Description", "description"],
    ["Withdrawal Amt.", "debit"],
    ["Withdrawal Amount (INR )", "debit"],
    ["Debit", "debit"],
    ["DR", "debit"],
    ["Deposit Amt.", "credit"],
    ["Credit", "credit"],
    ["CR", "credit"],
    ["Closing Balance", "balance"],
    ["Balance (INR )", "balance"],
    ["BAL", "balance"],
    ["Chq./Ref.No.", "reference"],
    ["Ref No./Cheque No.", "reference"],
    ["CHQNO", "reference"],
    ["Amount", "amount"],
    ["Dr/Cr", "drcr"],
    ["Dr / Cr", "drcr"],
    ["Sl No", null],
    ["", null],
  ])("%s -> %s", (cell, field) => {
    expect(classifyHeaderCell(cell)).toBe(field);
  });
});

describe("detectHeader", () => {
  it("skips title rows and finds the header", () => {
    const table = [
      ["SOME BANK"],
      ["Account Number", "XXXX1234"],
      [],
      ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
      ["01/12/24", "UPI-SHOP", "123", "01/12/24", "100.00", "", "900.00"],
    ];
    const header = detectHeader(table);
    expect(header?.rowIndex).toBe(3);
    expect(header?.mapping).toEqual({ date: 0, description: 1, reference: 2, valueDate: 3, debit: 4, credit: 5, balance: 6 });
  });

  it("returns null when no row has a date, description and amount", () => {
    expect(detectHeader([["Name", "Phone"], ["A", "1"]])).toBeNull();
  });

  it("keeps the first column when two cells mean the same thing", () => {
    expect(mappingFromCells(["Date", "Particulars", "Amount", "Dr / Cr", "Balance", "Dr / Cr"]).drcr).toBe(3);
  });
});

describe("layoutFingerprint", () => {
  it("ignores case, punctuation and blank cells", () => {
    expect(layoutFingerprint(["Date", "Narration", ""])).toBe(layoutFingerprint(["DATE ", "narration.", ""]));
  });
  it("differs for different layouts", () => {
    expect(layoutFingerprint(["Date", "Narration"])).not.toBe(layoutFingerprint(["Date", "Particulars"]));
  });
});
