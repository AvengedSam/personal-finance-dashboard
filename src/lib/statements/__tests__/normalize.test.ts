import { describe, expect, it } from "vitest";
import { detectDateOrder, parseAmount, parseDate } from "../normalize";

describe("parseDate", () => {
  it.each([
    ["05/12/2024", "2024-12-05"],
    ["05-12-24", "2024-12-05"],
    ["5.12.2024", "2024-12-05"],
    ["2024-12-05", "2024-12-05"],
    ["05-Dec-2024", "2024-12-05"],
    ["05 Dec 24", "2024-12-05"],
    ["5 December 2024", "2024-12-05"],
    ["Dec 05, 2024", "2024-12-05"],
    ["05/12/2024 10:22:31", "2024-12-05"],
    ["2024-12-05T00:00:00", "2024-12-05"],
    ["45631", "2024-12-05"], // Excel serial that came through as text
  ])("reads %s", (raw, iso) => {
    expect(parseDate(raw)).toBe(iso);
  });

  it("reads month-first when told to", () => {
    expect(parseDate("12/05/2024", "mdy")).toBe("2024-12-05");
  });

  it.each(["", "Opening Balance", "31/02/2024", "65000.00", "1234", "99999"])("rejects %s", (raw) => {
    expect(parseDate(raw)).toBeNull();
  });
});

describe("detectDateOrder", () => {
  it("defaults to day-first", () => {
    expect(detectDateOrder(["01/02/2024", "03/04/2024"])).toBe("dmy");
  });
  it("spots month-first when the second number goes over 12", () => {
    expect(detectDateOrder(["01/02/2024", "12/25/2024"])).toBe("mdy");
  });
  it("stays day-first when both orders appear", () => {
    expect(detectDateOrder(["25/12/2024", "12/25/2024"])).toBe("dmy");
  });
});

describe("parseAmount", () => {
  it.each([
    ["1,23,456.00", 12345600, null],
    ["₹ 450", 45000, null],
    ["Rs. 1,200.50", 120050, null],
    ["INR 99", 9900, null],
    ["(120.50)", -12050, null],
    ["-75", -7500, null],
    ["75-", -7500, null],
    ["2,000.00 Cr", 200000, "CR"],
    ["2,000.00 Dr.", 200000, "DR"],
    ["1,500.00 (Dr)", 150000, "DR"],
    [".5", 50, null],
  ] as const)("reads %s", (raw, paise, marker) => {
    expect(parseAmount(raw)).toEqual({ paise, marker });
  });

  it.each(["", "-", "—", "abc", "12.3.4"])("returns null for %s", (raw) => {
    expect(parseAmount(raw)).toBeNull();
  });

  it("keeps paise exact for values that float badly", () => {
    expect(parseAmount("0.29")?.paise).toBe(29);
    expect(parseAmount("1,00,000.07")?.paise).toBe(10000007);
  });
});
