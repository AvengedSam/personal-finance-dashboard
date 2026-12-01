// Dates are read exactly as the bank wrote them: the transaction date, no timezone shift, no time of day.
import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { formatDate } from "@/lib/format";
import { mappingFromCells } from "../header";
import { parseStatement } from "../index";
import { excelSerialToIso } from "../normalize";
import { readExcel } from "../read";

function workbook(rows: (string | number)[][], dateFormat: string, date1904 = false): Uint8Array {
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  for (let r = 1; r < rows.length; r++) {
    const cell = sheet[XLSX.utils.encode_cell({ r, c: 0 })];
    if (cell && cell.t === "n") cell.z = dateFormat;
  }
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Statement");
  if (date1904) book.Workbook = { WBProps: { date1904: true } };
  return new Uint8Array(XLSX.write(book, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

describe("the transaction date is the date", () => {
  it("prefers the transaction date over a posting date that comes first", () => {
    expect(mappingFromCells(["Posting Date", "Transaction Date", "Particulars", "Debit", "Credit", "Balance"]).date).toBe(1);
  });

  it("prefers the transaction date over a plain Date column", () => {
    expect(mappingFromCells(["Date", "Txn Date", "Narration", "Amount"]).date).toBe(1);
  });

  it("never uses the value date as the date", () => {
    const mapping = mappingFromCells(["Value Date", "Transaction Date", "Remarks", "Withdrawal", "Deposit", "Balance"]);
    expect(mapping.date).toBe(1);
    expect(mapping.valueDate).toBe(0);
  });

  it("reads rows by transaction date when the value date differs", async () => {
    const csv = ["Txn Date,Value Date,Description,Debit,Credit,Balance", "31/12/2024,02/01/2025,UPI SHOP,100.00,,900.00"].join("\n");
    const result = await parseStatement("x.csv", new TextEncoder().encode(csv));
    expect(result.rows[0].date).toBe("2024-12-31");
    expect(result.rows[0].valueDate).toBe("2025-01-02");
  });
});

describe("no time or timezone conversion", () => {
  it("turns an Excel day number into the same calendar date", () => {
    expect(excelSerialToIso(45657)).toBe("2024-12-31");
    expect(excelSerialToIso(45658)).toBe("2025-01-01");
  });

  it("drops the time of day instead of rolling the date", () => {
    expect(excelSerialToIso(45657.99)).toBe("2024-12-31"); // 31 Dec 2024, 23:45
  });

  it("reads Excel date cells as written, whatever their display format", () => {
    const bytes = workbook([["Date", "Narration", "Withdrawal", "Deposit", "Balance"], [45657.99, "LATE NIGHT UPI", 100, "", 900]], "m/d/yy h:mm");
    const [sheet] = readExcel(bytes);
    expect(sheet.table[1][0]).toBe("2024-12-31");
  });

  it("handles workbooks saved with the 1904 date system", () => {
    const bytes = workbook([["Date", "Narration", "Withdrawal", "Deposit", "Balance"], [45657 - 1462, "UPI", 100, "", 900]], "dd/mm/yyyy", true);
    expect(readExcel(bytes)[0].table[1][0]).toBe("2024-12-31");
  });

  it("drops a time written in text", async () => {
    const csv = ["Transaction Date,Description,Debit,Credit,Balance", "31/12/2024 23:59:59,UPI SHOP,100.00,,900.00"].join("\n");
    expect((await parseStatement("x.csv", new TextEncoder().encode(csv))).rows[0].date).toBe("2024-12-31");
  });

  it("formats dates from the text alone", () => {
    expect(formatDate("2024-12-31")).toBe("31 Dec 2024");
  });
});
