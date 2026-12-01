// Four made-up banks, each writing statements the way different real banks do: different file types,
// headers, date formats, amount columns, row order and description styles. The bank names are fictional.
import * as XLSX from "xlsx";
import { DEFAULT_PERSONA, generateTransactions, type SynthTransaction } from "./generator";
import { renderLotusPdf } from "./pdfSample";

export interface SampleLayout {
  id: string;
  bank: string;
  fileName: string;
  description: string;
  seed: number;
  openingRupees: number;
  salaryRupees: number;
  /** Printed on the sample button. Fictional, like everything else in the samples. */
  password?: string;
  render: (txns: SynthTransaction[], openingPaise: number, password?: string) => Uint8Array | Promise<Uint8Array>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function rupees(paise: number) {
  return (paise / 100).toFixed(2);
}

/** 123456.5 -> "1,23,456.50", the Indian grouping. */
export function indianFormat(paise: number) {
  const [whole, fraction] = (Math.abs(paise) / 100).toFixed(2).split(".");
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (rest ? rest + "," : "") + last3 + "." + fraction;
}

function ddmmyy(isoDate: string) {
  return `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}/${isoDate.slice(2, 4)}`;
}

function ddMonyyyy(isoDate: string) {
  return `${isoDate.slice(8, 10)}-${MONTHS[+isoDate.slice(5, 7) - 1]}-${isoDate.slice(0, 4)}`;
}

function csvCell(value: string) {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function toCsv(rows: string[][]) {
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

function withBalances(txns: SynthTransaction[], openingPaise: number) {
  let balance = openingPaise;
  return txns.map((t) => {
    balance += t.direction === "credit" ? t.paise : -t.paise;
    return { t, balance };
  });
}

/** The description each bank would print for a transaction. */
export type NarrationStyle = "saffron" | "monsoon" | "peacock" | "lotus";

export function narrationFor(bankStyle: NarrationStyle, t: SynthTransaction): string {
  const atm = "S1BW" + t.ref.slice(-6);
  switch (bankStyle) {
    case "saffron":
      switch (t.channel) {
        case "UPI": return `UPI-${t.payee}-${t.vpa}-${t.payeeBank}0000123-${t.ref}-${t.note || "UPI"}`;
        case "NEFT": return `NEFT CR-${t.payeeBank}0000001-${t.payee}-${t.note}-${t.payeeBank}N${t.ref}`;
        case "IMPS": return `IMPS-${t.ref}-${t.payee}-${t.payeeBank}-XXXXXXXX5678-${t.note}`;
        case "NACH": return `ACH D- ${t.payee}-${t.ref}`;
        case "ATM": return `NWD-XXXXXXXXXXXX4821-${atm}-BANGALORE`;
        case "INTEREST": return "CREDIT INTEREST CAPITALISED";
        case "CARD": return `POS 512345XXXXXX4821 ${t.payee}`;
        case "CHEQUE": return `CHQ PAID-MICR CTS-${t.payee}`;
        case "CASH": return "CASH DEPOSIT-BANGALORE MG ROAD";
        case "BILLPAY": return `BIL/BPAY/${t.ref}/${t.payee}`;
        default: return t.payee;
      }
    case "monsoon":
      switch (t.channel) {
        case "UPI": return `UPI/${t.direction === "debit" ? "DR" : "CR"}/${t.ref}/${t.payee.slice(0, 20)}/${t.payeeBank}/${t.vpa}/${t.note}`;
        case "NEFT": return `NEFT/${t.payeeBank}N${t.ref}/${t.payee}/${t.note}`;
        case "IMPS": return `IMPS/P2A/${t.ref}/${t.payee}/${t.note}`;
        case "NACH": return `NACH/DR/${t.payee}/${t.ref}`;
        case "ATM": return `ATM WDL/${atm}/BANGALORE/${t.ref}`;
        case "INTEREST": return `INT.PD:${t.date.slice(0, 7)}`;
        case "CARD": return `PCD/${t.ref.slice(-6)}/${t.payee}/BANGALORE`;
        case "CHEQUE": return `TO CLG/${t.ref}/${t.payee}`;
        case "CASH": return "CASH DEP/BANGALORE";
        case "BILLPAY": return `BBPS/${t.ref}/${t.payee}`;
        default: return t.payee;
      }
    case "peacock":
      switch (t.channel) {
        case "UPI": return `UPI/${t.ref}/${t.payee}/${t.vpa}/${t.note || "NA"}`;
        case "NEFT": return `BY TRANSFER-NEFT*${t.payeeBank}0000001*${t.payeeBank}N${t.ref}*${t.payee}`;
        case "IMPS": return `TO TRANSFER-IMPS/${t.ref}/${t.payee}`;
        case "NACH": return `ACH DEBIT ${t.payee} ${t.ref}`;
        case "ATM": return `ATM CASH ${atm} BANGALORE`;
        case "INTEREST": return "INTEREST CREDIT";
        case "CARD": return `POS/${t.ref.slice(-6)}/${t.payee}/BANGALORE`;
        case "CHEQUE": return `CLG TO ${t.payee}`;
        case "CASH": return "BY CASH";
        case "BILLPAY": return `BILLPAY ${t.payee}`;
        default: return t.payee;
      }
    case "lotus":
      switch (t.channel) {
        case "UPI": return `UPI-${t.direction === "debit" ? "DR" : "CR"}-${t.ref}-${t.payee}-${t.vpa}-${t.note || "UPI"}`;
        case "NEFT": return `NEFT-${t.payeeBank}N${t.ref}-${t.payee}-${t.note}`;
        case "IMPS": return `IMPS-${t.ref}-${t.payee}-${t.note}`;
        case "NACH": return `NACH-DR-${t.payee}-${t.ref}`;
        case "ATM": return `ATM-WDL-${atm}-BANGALORE`;
        case "INTEREST": return "SB INTEREST CREDIT";
        case "CARD": return `DEBIT CARD-${t.ref}-${t.payee}-BANGALORE`;
        case "CHEQUE": return `CHEQUE-${t.ref}-${t.payee}`;
        case "CASH": return "CASH DEPOSIT";
        case "BILLPAY": return `BBPS-${t.ref}-${t.payee}`;
        default: return t.payee;
      }
  }
}

// Saffron Bank: CSV, oldest first, separate withdrawal and deposit columns, dd/mm/yy dates,
// a row of asterisks under the header and a summary block at the end.
function renderSaffron(txns: SynthTransaction[], openingPaise: number): Uint8Array {
  const rows = withBalances(txns, openingPaise);
  const first = txns[0].date;
  const last = txns[txns.length - 1].date;
  const out: string[][] = [
    ["SAFFRON BANK LTD"],
    ["Statement of Account"],
    ["Account Holder", "DEMO USER"],
    ["Account Number", "XXXXXXXX1234"],
    ["Statement Period", `${ddmmyy(first)} to ${ddmmyy(last)}`],
    [],
    ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
    ["********", "********", "********", "********", "********", "********", "********"],
  ];
  for (const { t, balance } of rows) {
    out.push([
      ddmmyy(t.date), narrationFor("saffron", t), "0000" + t.ref, ddmmyy(t.date),
      t.direction === "debit" ? rupees(t.paise) : "", t.direction === "credit" ? rupees(t.paise) : "", rupees(balance),
    ]);
  }
  const debits = txns.filter((t) => t.direction === "debit");
  const credits = txns.filter((t) => t.direction === "credit");
  out.push([], ["STATEMENT SUMMARY"], ["Opening Balance", "Dr Count", "Cr Count", "Debits", "Credits", "Closing Bal"], [
    rupees(openingPaise), String(debits.length), String(credits.length),
    rupees(debits.reduce((s, t) => s + t.paise, 0)), rupees(credits.reduce((s, t) => s + t.paise, 0)), rupees(rows[rows.length - 1].balance),
  ], ["This is a computer generated statement and does not require a signature."]);
  return new TextEncoder().encode(toCsv(out));
}

// Monsoon Bank: Excel, newest first, real date cells, numeric amounts, NPCI-style UPI descriptions,
// a few title rows above the header and a second sheet with notes.
function renderMonsoon(txns: SynthTransaction[], openingPaise: number): Uint8Array {
  const rows = withBalances(txns, openingPaise).reverse();
  // Excel day numbers, worked out with calendar arithmetic so the timezone of the machine never shifts a date
  const toDate = (isoDate: string) =>
    (Date.UTC(+isoDate.slice(0, 4), +isoDate.slice(5, 7) - 1, +isoDate.slice(8, 10)) - Date.UTC(1899, 11, 30)) / 86400000;
  const aoa: (string | number | null)[][] = [
    ["MONSOON BANK"],
    ["Account Statement"],
    ["Name:", "DEMO USER"],
    ["Account No:", "XXXXXXXX4821"],
    ["From:", txns[0].date, "To:", txns[txns.length - 1].date],
    [],
    ["Txn Date", "Value Date", "Description", "Ref No./Cheque No.", "Debit", "Credit", "Balance"],
  ];
  for (const { t, balance } of rows) {
    aoa.push([
      toDate(t.date), toDate(t.date), narrationFor("monsoon", t), t.ref,
      t.direction === "debit" ? t.paise / 100 : null, t.direction === "credit" ? t.paise / 100 : null, balance / 100,
    ]);
  }
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  const range = XLSX.utils.decode_range(sheet["!ref"] as string);
  for (let R = 7; R <= range.e.r; R++) {
    for (const C of [0, 1]) {
      const cell = sheet[XLSX.utils.encode_cell({ r: R, c: C })];
      if (cell) cell.z = "dd/mm/yyyy";
    }
    for (const C of [4, 5, 6]) {
      const cell = sheet[XLSX.utils.encode_cell({ r: R, c: C })];
      if (cell && cell.t === "n") cell.z = "#,##0.00";
    }
  }
  sheet["!cols"] = [{ wch: 12 }, { wch: 12 }, { wch: 60 }, { wch: 18 }, { wch: 12 }, { wch: 12 }, { wch: 14 }];
  const notes = XLSX.utils.aoa_to_sheet([["Notes"], ["Balances shown are end-of-day."], ["Monsoon Bank is a fictional bank used for demo data."]]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Statement");
  XLSX.utils.book_append_sheet(book, notes, "Notes");
  const data = XLSX.write(book, { type: "array", bookType: "xlsx", compression: true }) as ArrayBuffer;
  return new Uint8Array(data);
}

// Peacock Bank: CSV, oldest first, one Amount column with a Dr/Cr column, dd-Mon-yyyy dates,
// Indian comma grouping, balances with a "CR" suffix, and long descriptions wrapped onto a second row.
function renderPeacock(txns: SynthTransaction[], openingPaise: number): Uint8Array {
  const rows = withBalances(txns, openingPaise);
  const out: string[][] = [
    ["PEACOCK BANK"],
    ["Customer Name : DEMO USER", "", "", "", "", ""],
    ["Account Number : XXXXXXXX7710", "", "", "", "", ""],
    [],
    ["Sl No", "Transaction Date", "Particulars", "Amount", "Dr/Cr", "Balance"],
    ["", "", "OPENING BALANCE", "", "", `${indianFormat(openingPaise)} CR`],
  ];
  rows.forEach(({ t, balance }, index) => {
    const text = narrationFor("peacock", t);
    const firstLine = text.length > 36 ? text.slice(0, 36) : text;
    out.push([
      String(index + 1), ddMonyyyy(t.date), firstLine, indianFormat(t.paise),
      t.direction === "debit" ? "DR" : "CR", `${indianFormat(balance)} ${balance < 0 ? "DR" : "CR"}`,
    ]);
    for (let pos = 36; pos < text.length; pos += 36) out.push(["", "", text.slice(pos, pos + 36), "", "", ""]);
  });
  out.push([], ["", "", "*** End of Statement ***", "", "", ""]);
  return new TextEncoder().encode(toCsv(out));
}

export const SAMPLE_LAYOUTS: SampleLayout[] = [
  {
    id: "saffron", bank: "Saffron Bank", fileName: "saffron-bank-statement.csv",
    description: "CSV, separate withdrawal and deposit columns, oldest first",
    seed: DEFAULT_PERSONA.seed, openingRupees: 65000, salaryRupees: 82000, render: renderSaffron,
  },
  {
    id: "monsoon", bank: "Monsoon Bank", fileName: "monsoon-bank-statement.xlsx",
    description: "Excel, newest first, title rows above the header",
    seed: DEFAULT_PERSONA.seed + 7, openingRupees: 48000, salaryRupees: 74000, render: renderMonsoon,
  },
  {
    id: "peacock", bank: "Peacock Bank", fileName: "peacock-bank-statement.csv",
    description: "CSV, one amount column with Dr/Cr, wrapped descriptions",
    seed: DEFAULT_PERSONA.seed + 13, openingRupees: 90000, salaryRupees: 96000, render: renderPeacock,
  },
  {
    id: "lotus", bank: "Lotus Bank", fileName: "lotus-bank-statement.pdf",
    description: "PDF with a password, page headers and footers, wrapped descriptions",
    seed: DEFAULT_PERSONA.seed + 21, openingRupees: 120000, salaryRupees: 105000, password: "lotus2024",
    render: (txns, openingPaise, password) =>
      renderLotusPdf(txns, openingPaise, { narration: (t) => narrationFor("lotus", t), amount: indianFormat, password }),
  },
];

export function transactionsFor(layout: SampleLayout): SynthTransaction[] {
  return generateTransactions({ ...DEFAULT_PERSONA, seed: layout.seed, openingRupees: layout.openingRupees, salaryRupees: layout.salaryRupees });
}

/** Pass `password: null` to render a PDF sample without its password. */
export async function renderSample(layout: SampleLayout, options: { password?: string | null } = {}): Promise<Uint8Array> {
  const password = options.password === null ? undefined : (options.password ?? layout.password);
  return layout.render(transactionsFor(layout), layout.openingRupees * 100, password);
}
