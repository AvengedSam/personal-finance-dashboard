// Synthetic transactions for a made-up person, so the app can be tried and tested without real data.
// Every name, UPI ID and reference here is invented.

export type ExpectedType = "expense" | "income" | "investment" | "transfer";

export interface SynthTransaction {
  date: string; // yyyy-mm-dd
  direction: "debit" | "credit";
  paise: number;
  channel: "UPI" | "NEFT" | "IMPS" | "NACH" | "ATM" | "CARD" | "CHEQUE" | "CASH" | "BILLPAY" | "INTEREST" | "CHARGE";
  payee: string; // as a bank would print it, upper case
  vpa: string | null; // UPI ID, for UPI rows
  payeeBank: string | null; // 4-letter bank code
  note: string;
  ref: string; // 12-digit reference
  expected: { type: ExpectedType; category: string };
}

/** Mulberry32: small, fast and the same on every machine, so samples are reproducible. */
export function makeRandom(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(next() * (max - min + 1)) + min,
    pick: <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)],
    chance: (p: number) => next() < p,
    /** A rupee amount between min and max, in paise, rounded like real prices. */
    rupees: (min: number, max: number, roundTo = 1) => {
      const value = min + next() * (max - min);
      return Math.round(value / roundTo) * roundTo * 100;
    },
  };
}
type Random = ReturnType<typeof makeRandom>;

const PSP = ["okdemo", "demopay", "upidemo", "paydemo"] as const;
const BANKS = ["SBIN", "HDFC", "ICIC", "UTIB", "KKBK", "YESB"] as const;

interface Merchant {
  name: string;
  handle: string;
  category: string;
  type?: ExpectedType;
}

const FOOD: Merchant[] = [
  { name: "SWIGGY", handle: "swiggy.demo", category: "Food & Dining" },
  { name: "ZOMATO", handle: "zomato.demo", category: "Food & Dining" },
  { name: "THIRD WAVE COFFEE", handle: "thirdwave.demo", category: "Food & Dining" },
];
const GROCERY: Merchant[] = [
  { name: "BLINKIT", handle: "blinkit.demo", category: "Groceries" },
  { name: "ZEPTO", handle: "zepto.demo", category: "Groceries" },
  { name: "BIGBASKET", handle: "bigbasket.demo", category: "Groceries" },
  { name: "RATNADEEP SUPERMARKET", handle: "ratnadeep.demo", category: "Groceries" },
];
const TRANSPORT: Merchant[] = [
  { name: "UBER INDIA", handle: "uber.demo", category: "Transport & Fuel" },
  { name: "OLA CABS", handle: "olacabs.demo", category: "Transport & Fuel" },
  { name: "RAPIDO", handle: "rapido.demo", category: "Transport & Fuel" },
  { name: "BMRCL METRO", handle: "metro.demo", category: "Transport & Fuel" },
];
const FUEL: Merchant[] = [
  { name: "INDIAN OIL PETROL PUMP", handle: "iocl.demo", category: "Transport & Fuel" },
  { name: "HP PETROL PUMP", handle: "hppetrol.demo", category: "Transport & Fuel" },
];
const SHOPPING: Merchant[] = [
  { name: "AMAZON", handle: "amazon.demo", category: "Shopping" },
  { name: "FLIPKART", handle: "flipkart.demo", category: "Shopping" },
  { name: "MYNTRA", handle: "myntra.demo", category: "Shopping" },
  { name: "DECATHLON", handle: "decathlon.demo", category: "Shopping" },
];
const HEALTH: Merchant[] = [
  { name: "APOLLO PHARMACY", handle: "apollo.demo", category: "Health" },
  { name: "PRACTO", handle: "practo.demo", category: "Health" },
];
const FUN: Merchant[] = [
  { name: "BOOKMYSHOW", handle: "bms.demo", category: "Entertainment & Subscriptions" },
  { name: "PVR INOX", handle: "pvr.demo", category: "Entertainment & Subscriptions" },
];
// Small local businesses whose names give nothing away, paid through QR codes: the payments real
// statements are full of and the keyword map can't know. They land in Review as "Needs a category".
const LOCAL: Merchant[] = [
  { name: "SRI LAKSHMI ENTERPRISES", handle: "q812345670", category: "Groceries" },
  { name: "ANNAPURNA TIFFIN CENTRE", handle: "paytmqr281005050", category: "Food & Dining" },
  { name: "VENKATESWARA AGENCIES", handle: "q907711235", category: "Bills & Utilities" },
];
const FRIENDS = [
  "ROHAN MEHTA", "PRIYA NAIR", "ARJUN RAO", "SNEHA KULKARNI",
  "KARAN SINGH", "ANANYA IYER", "VIVEK JOSHI", "MEERA PILLAI",
] as const;

function vpaOf(handle: string, r: Random) {
  return `${handle}@${r.pick(PSP)}`;
}

function personVpa(name: string) {
  return name.toLowerCase().replace(/[^a-z]+/g, ".") + "@okdemo";
}

function iso(d: Date) {
  return d.toISOString().slice(0, 10);
}

function dayOf(year: number, month: number, day: number) {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last)));
}

export interface PersonaOptions {
  seed: number;
  start: string; // first month, yyyy-mm-01
  months: number;
  openingRupees: number;
  salaryRupees: number;
  employer: string;
}

export const DEFAULT_PERSONA: PersonaOptions = {
  seed: 20261201,
  start: "2024-12-01",
  months: 24,
  openingRupees: 65000,
  salaryRupees: 82000,
  employer: "KESTREL LABS PVT LTD",
};

/**
 * Two years of a salaried person's money: salary, rent, family support, SIPs, EMIs, bills, lots of small UPI
 * spends, some debit card payments, a quarterly cheque, bill-pay rows and the odd cash deposit.
 */
export function generateTransactions(options: PersonaOptions = DEFAULT_PERSONA): SynthTransaction[] {
  const r = makeRandom(options.seed);
  const out: SynthTransaction[] = [];
  let refCounter = 400000000000 + r.int(0, 99999999);
  const nextRef = () => String((refCounter += r.int(1, 997)));
  const startYear = +options.start.slice(0, 4);
  const startMonth = +options.start.slice(5, 7) - 1;

  const add = (
    date: Date,
    direction: SynthTransaction["direction"],
    paise: number,
    channel: SynthTransaction["channel"],
    payee: string,
    expected: SynthTransaction["expected"],
    extra: Partial<Pick<SynthTransaction, "vpa" | "payeeBank" | "note">> = {},
  ) => {
    out.push({
      date: iso(date), direction, paise, channel, payee,
      vpa: extra.vpa ?? null, payeeBank: extra.payeeBank ?? null, note: extra.note ?? "",
      ref: nextRef(), expected,
    });
  };
  const upiMerchant = (date: Date, m: Merchant, paise: number, note = "Payment") =>
    add(date, "debit", paise, "UPI", m.name, { type: m.type ?? "expense", category: m.category },
      { vpa: vpaOf(m.handle, r), payeeBank: r.pick(BANKS), note });
  // About a third of shop spending goes on the debit card instead of UPI
  const shop = (date: Date, m: Merchant, paise: number) =>
    r.chance(0.3) ? add(date, "debit", paise, "CARD", m.name, { type: m.type ?? "expense", category: m.category }) : upiMerchant(date, m, paise);

  for (let i = 0; i < options.months; i++) {
    const year = startYear + Math.floor((startMonth + i) / 12);
    const month = (startMonth + i) % 12;
    const monthName = new Date(Date.UTC(year, month, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase();
    const secondYear = i >= 12;
    const festive = month === 9 || month === 10; // Oct-Nov
    const randomDay = () => dayOf(year, month, r.int(1, 28));

    // Fixed money in and out
    add(dayOf(year, month, 1), "credit", (secondYear ? Math.round(options.salaryRupees * 1.115) : options.salaryRupees) * 100,
      "NEFT", options.employer, { type: "income", category: "Salary" }, { note: `SALARY ${monthName} ${year}`, payeeBank: "HDFC" });
    add(dayOf(year, month, 3), "debit", 10000 * 100, "UPI", "SUNITA VERMA",
      { type: "expense", category: "Sent to People" }, { vpa: personVpa("sunita verma"), payeeBank: "SBIN", note: "home" });
    add(dayOf(year, month, 5), "debit", (secondYear ? 19500 : 18000) * 100, "UPI", "VIKRAM DESAI",
      { type: "expense", category: "Rent & Home" }, { vpa: personVpa("vikram desai"), payeeBank: "ICIC", note: "RENT" });
    add(dayOf(year, month, 10), "debit", (secondYear ? 7500 : 5000) * 100, "NACH", "BSE STAR MF",
      { type: "investment", category: "SIP & Mutual Funds" });
    if (i < 12) add(dayOf(year, month, 7), "debit", 2499 * 100, "NACH", "BAJAJ FINANCE LTD", { type: "expense", category: "EMI & Loans" });
    const power = month >= 2 && month <= 5 ? r.rupees(1600, 2300, 10) : r.rupees(850, 1400, 10);
    const bescom: Merchant = { name: "BESCOM", handle: "bescom.demo", category: "Bills & Utilities" };
    if (month % 2 === 0) add(dayOf(year, month, r.int(12, 16)), "debit", power, "BILLPAY", bescom.name, { type: "expense", category: bescom.category });
    else upiMerchant(dayOf(year, month, r.int(12, 16)), bescom, power, "Electricity bill");
    if (month % 3 === 1) add(dayOf(year, month, 10), "debit", 4500 * 100, "CHEQUE", "GREEN VALLEY APARTMENTS", { type: "expense", category: "Rent & Home" });
    upiMerchant(dayOf(year, month, r.int(18, 22)), { name: "AIRTEL", handle: "airtel.demo", category: "Bills & Utilities" }, 349 * 100, "Recharge");
    upiMerchant(dayOf(year, month, 8), { name: "ACT FIBERNET", handle: "actfibernet.demo", category: "Bills & Utilities" }, 1179 * 100, "Broadband");
    upiMerchant(dayOf(year, month, 14), { name: "NETFLIX", handle: "netflix.demo", category: "Entertainment & Subscriptions" }, 649 * 100, "Autopay");
    upiMerchant(dayOf(year, month, 21), { name: "SPOTIFY", handle: "spotify.demo", category: "Entertainment & Subscriptions" }, 119 * 100, "Autopay");
    upiMerchant(dayOf(year, month, 20), { name: "CRED CLUB", handle: "cred.demo", category: "Bills & Utilities" },
      r.rupees(festive ? 14000 : 6000, festive ? 26000 : 16000, 1), "Credit card bill");
    if (month === 3) add(dayOf(year, month, 15), "debit", 24000 * 100, "NACH", "LIC OF INDIA", { type: "expense", category: "Insurance" });

    // Everyday spending
    for (let k = r.int(8, 14); k > 0; k--) shop(randomDay(), r.pick(FOOD), r.rupees(180, 850, 1));
    for (let k = r.int(6, 10); k > 0; k--) shop(randomDay(), r.pick(GROCERY), r.rupees(150, 2800, 1));
    for (let k = r.int(8, 16); k > 0; k--) upiMerchant(randomDay(), r.pick(TRANSPORT), r.rupees(40, 650, 1));
    for (let k = r.int(2, 3); k > 0; k--) shop(randomDay(), r.pick(FUEL), r.rupees(500, 2000, 50));
    for (let k = r.int(festive ? 5 : 2, festive ? 9 : 5); k > 0; k--) shop(randomDay(), r.pick(SHOPPING), r.rupees(300, festive ? 9000 : 6000, 1));
    if (r.chance(0.15)) add(randomDay(), "credit", r.rupees(2000, 10000, 500), "CASH", "CASH DEPOSIT", { type: "transfer", category: "Own Account Transfer" });
    for (let k = r.int(0, 2); k > 0; k--) upiMerchant(randomDay(), r.pick(HEALTH), r.rupees(150, 1500, 1));
    for (let k = r.int(0, 2); k > 0; k--) upiMerchant(randomDay(), r.pick(FUN), r.rupees(300, 1200, 1));
    if (r.chance(0.5)) upiMerchant(randomDay(), { name: "URBAN COMPANY", handle: "urbanclap.demo", category: "Personal Care" }, r.rupees(500, 1500, 1));
    for (let k = r.int(0, 2); k > 0; k--) upiMerchant(randomDay(), r.pick(LOCAL), r.rupees(120, 900, 1), "UPI");
    for (let k = r.int(2, 5); k > 0; k--) {
      const friend = r.pick(FRIENDS);
      add(randomDay(), "debit", r.rupees(100, 2500, 10), "UPI", friend, { type: "expense", category: "Sent to People" },
        { vpa: personVpa(friend), payeeBank: r.pick(BANKS), note: r.pick(["dinner", "trip", "split", "gift", ""]) });
    }
    for (let k = r.int(0, 2); k > 0; k--) {
      const friend = r.pick(FRIENDS);
      add(randomDay(), "credit", r.rupees(100, 1500, 10), "UPI", friend, { type: "income", category: "Other Income" },
        { vpa: personVpa(friend), payeeBank: r.pick(BANKS), note: "split" });
    }
    for (let k = r.int(1, 2); k > 0; k--) add(randomDay(), "debit", r.rupees(2000, 5000, 500), "ATM", "ATM CASH", { type: "expense", category: "Cash Withdrawal" });
    if (r.chance(0.35)) {
      const m = r.pick(SHOPPING.slice(0, 2));
      add(randomDay(), "credit", r.rupees(300, 2500, 1), "UPI", m.name, { type: "income", category: "Refunds & Cashback" },
        { vpa: vpaOf(m.handle, r), payeeBank: "UTIB", note: "Refund" });
    }
    if (r.chance(0.4)) add(randomDay(), "credit", r.rupees(5, 120, 1), "UPI", "PHONEPE CASHBACK", { type: "income", category: "Refunds & Cashback" },
      { vpa: "cashback.demo@paydemo", payeeBank: "YESB", note: "Cashback" });
    if ([1, 4, 9].includes(month)) {
      upiMerchant(randomDay(), { name: "IRCTC", handle: "irctc.demo", category: "Travel" }, r.rupees(800, 3500, 5), "Train ticket");
      upiMerchant(randomDay(), { name: "MAKEMYTRIP", handle: "mmt.demo", category: "Travel" }, r.rupees(4000, 12000, 1), "Hotel");
    }
    if (month === 0 || month === 6) upiMerchant(randomDay(), { name: "UDEMY", handle: "udemy.demo", category: "Education" }, 499 * 100, "Course");
    if (r.chance(0.3)) upiMerchant(randomDay(), { name: "GROWW", handle: "groww.demo", category: "Stocks", type: "investment" }, r.rupees(2000, 10000, 500), "Stocks");
    if (r.chance(0.15)) add(randomDay(), "debit", r.rupees(5000, 15000, 1000), "IMPS", "DEMO USER", { type: "transfer", category: "Own Account Transfer" },
      { payeeBank: "KKBK", note: "self" });

    // Bank's own entries
    if ([2, 5, 8, 11].includes(month)) {
      add(dayOf(year, month, 31), "credit", r.rupees(600, 1200, 1), "INTEREST", "INTEREST", { type: "income", category: "Interest" });
      add(dayOf(year, month, 28), "debit", 1770, "CHARGE", "SMS CHARGES", { type: "expense", category: "Fees & Charges" });
    }
    if (month === 8) add(dayOf(year, month, 2), "debit", 590 * 100, "CHARGE", "DEBIT CARD ANNUAL FEE", { type: "expense", category: "Fees & Charges" });
  }

  // Sort by date; salary first on a shared day so the balance never dips below zero on the 1st.
  out.sort((a, b) => (a.date === b.date ? (a.direction === b.direction ? 0 : a.direction === "credit" ? -1 : 1) : a.date < b.date ? -1 : 1));

  // Drop spends that would take the balance below a small floor, the way a real account would decline them.
  const kept: SynthTransaction[] = [];
  let balance = options.openingRupees * 100;
  for (const t of out) {
    const next = t.direction === "credit" ? balance + t.paise : balance - t.paise;
    if (t.direction === "debit" && next < 1000 * 100) continue;
    balance = next;
    kept.push(t);
  }
  return kept;
}
