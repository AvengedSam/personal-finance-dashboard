// The built-in keyword map: well-known Indian merchants and plain words that give a category away.
// Checked in order, so specific entries ("AMAZON PRIME") come before general ones ("AMAZON").
// Words of 5 letters or more also match the start of a longer word (a UPI ID like "swiggystores");
// shorter ones must stand alone, so "OLA" doesn't match "COLA".
import type { Category } from "./categories";

export interface KeywordEntry {
  words: string[];
  category: Category;
  /** Only for money in, or only for money out. Left out, it applies to both. */
  direction?: "debit" | "credit";
}

export const KEYWORDS: KeywordEntry[] = [
  // Money coming in
  { words: ["SALARY", "SAL CREDIT", "PAYROLL", "SALARY CREDIT"], category: "Salary", direction: "credit" },
  { words: ["REFUND", "CASHBACK", "REVERSAL", "REVERSED", "CHARGEBACK"], category: "Refunds & Cashback", direction: "credit" },
  { words: ["INTEREST", "INT PD", "INT CR", "SB INT", "INT CREDIT"], category: "Interest", direction: "credit" },
  { words: ["DIVIDEND"], category: "Other Income", direction: "credit" },

  // Bank charges
  { words: ["CHARGES", "CHARGE", "CHRG", "CHRGS", "ANNUAL FEE", "PENALTY", "GST", "SMS ALERT", "MIN BAL", "NON MAINT"], category: "Fees & Charges", direction: "debit" },

  // Investments
  { words: ["MUTUAL FUND", "BSE STAR MF", "NSE MF", "MFSS", "CAMS", "KFINTECH", "KFIN", "SIP", "COIN BY ZERODHA", "KUVERA", "PAYTM MONEY MF"], category: "SIP & Mutual Funds", direction: "debit" },
  { words: ["ZERODHA", "GROWW", "UPSTOX", "ANGEL ONE", "ANGEL BROKING", "INDMONEY", "DHAN", "5PAISA", "ICICI SECURITIES", "HDFC SECURITIES", "KOTAK SECURITIES"], category: "Stocks", direction: "debit" },
  { words: ["PPF", "RECURRING DEPOSIT", "RD INSTALLMENT", "FIXED DEPOSIT", "FD BOOKING", "NPS", "SUKANYA", "DIGITAL GOLD"], category: "Deposits & Savings", direction: "debit" },

  // Loans and insurance
  { words: ["EMI", "LOAN", "BAJAJ FIN", "BAJAJ FINANCE", "HOME CREDIT", "TATA CAPITAL", "HDB FINANCIAL", "MUTHOOT", "FULLERTON", "KREDITBEE", "MONEYVIEW"], category: "EMI & Loans", direction: "debit" },
  { words: ["LIC OF INDIA", "LIC", "INSURANCE", "POLICYBAZAAR", "HDFC LIFE", "ICICI PRU", "SBI LIFE", "MAX LIFE", "STAR HEALTH", "NIVA BUPA", "CARE HEALTH", "ACKO", "GO DIGIT", "PREMIUM"], category: "Insurance", direction: "debit" },

  // Subscriptions before the shops that also sell them
  { words: ["AMAZON PRIME", "PRIME VIDEO", "NETFLIX", "SPOTIFY", "HOTSTAR", "DISNEY", "JIOCINEMA", "JIOHOTSTAR", "SONYLIV", "ZEE5", "YOUTUBE", "GOOGLE PLAY", "APPLE COM", "APPLE SERVICES", "AUDIBLE"], category: "Entertainment & Subscriptions", direction: "debit" },
  { words: ["BOOKMYSHOW", "PVR", "INOX", "CINEPOLIS", "DISTRICT", "PAYTM INSIDER", "GAMING"], category: "Entertainment & Subscriptions", direction: "debit" },

  // Bills, including credit card bills
  { words: ["HP GAS", "BHARAT GAS", "INDANE", "GAS BILL", "PIPED GAS", "MAHANAGAR GAS", "IGL"], category: "Bills & Utilities", direction: "debit" },
  { words: ["BESCOM", "ELECTRICITY", "TATA POWER", "ADANI ELECTRICITY", "MSEDCL", "TNEB", "TANGEDCO", "BSES", "CESC", "KSEB", "TSSPDCL", "APSPDCL", "UPPCL", "POWER BILL"], category: "Bills & Utilities", direction: "debit" },
  { words: ["AIRTEL", "JIO", "VODAFONE", "VI PREPAID", "BSNL", "RECHARGE", "POSTPAID", "PREPAID", "MOBILE BILL"], category: "Bills & Utilities", direction: "debit" },
  { words: ["ACT FIBERNET", "FIBERNET", "BROADBAND", "HATHWAY", "TATA PLAY", "DISH TV", "SUN DIRECT", "DTH", "EXCITEL"], category: "Bills & Utilities", direction: "debit" },
  { words: ["BWSSB", "WATER BILL", "WATER SUPPLY", "BBPS", "BILLDESK", "BILL PAYMENT"], category: "Bills & Utilities", direction: "debit" },
  { words: ["CRED", "CREDIT CARD", "CC BILL", "CARD BILL", "CC PAYMENT", "CARD PAYMENT"], category: "Bills & Utilities", direction: "debit" },

  // Rent and home
  { words: ["RENT", "HOUSE RENT", "NOBROKER", "NESTAWAY", "MAINTENANCE", "SOCIETY", "MYGATE", "APARTMENT", "FURLENCO"], category: "Rent & Home", direction: "debit" },

  // Everyday spending
  { words: ["SWIGGY", "ZOMATO", "EATSURE", "DOMINOS", "PIZZA", "MCDONALDS", "KFC", "BURGER", "STARBUCKS", "CHAAYOS", "THIRD WAVE", "BLUE TOKAI", "COFFEE", "CAFE", "RESTAURANT", "BIRYANI", "BAKERY", "SWEETS", "DHABA", "BHAVAN", "FOOD", "DINE"], category: "Food & Dining", direction: "debit" },
  { words: ["BLINKIT", "ZEPTO", "BIGBASKET", "INSTAMART", "DMART", "AVENUE SUPERMARTS", "RELIANCE FRESH", "RELIANCE SMART", "MORE RETAIL", "RATNADEEP", "SPENCERS", "NATURES BASKET", "JIOMART", "COUNTRY DELIGHT", "MILKBASKET", "SUPERMARKET", "SUPER MARKET", "GROCERY", "GROCERIES", "KIRANA", "PROVISION", "VEGETABLE", "FRUITS", "DAIRY", "MILK"], category: "Groceries", direction: "debit" },
  { words: ["UBER", "OLA", "RAPIDO", "NAMMA YATRI", "BLUSMART", "METRO", "BMRCL", "DMRC", "BEST BUS", "FASTAG", "PARKING", "TOLL", "PETROL", "DIESEL", "FUEL", "INDIAN OIL", "IOCL", "HPCL", "HP PETROL", "BHARAT PETROLEUM", "BPCL", "SHELL", "NAYARA"], category: "Transport & Fuel", direction: "debit" },
  { words: ["IRCTC", "MAKEMYTRIP", "MMT", "GOIBIBO", "CLEARTRIP", "YATRA", "IXIGO", "REDBUS", "INDIGO", "AIR INDIA", "VISTARA", "AKASA", "SPICEJET", "OYO", "AIRBNB", "BOOKING COM", "AGODA", "TRAVEL", "HOLIDAY"], category: "Travel", direction: "debit" },
  { words: ["APOLLO", "PHARMACY", "PHARMEASY", "NETMEDS", "TATA 1MG", "1MG", "MEDPLUS", "PRACTO", "HOSPITAL", "CLINIC", "DIAGNOSTIC", "LAB", "CHEMIST", "MEDICAL", "MEDICALS", "DENTAL", "CULT FIT", "CULTFIT", "GYM"], category: "Health", direction: "debit" },
  { words: ["URBAN COMPANY", "URBANCLAP", "SALON", "SPA", "PARLOUR", "BARBER", "NYKAA", "PURPLLE", "GROOMING"], category: "Personal Care", direction: "debit" },
  { words: ["UDEMY", "COURSERA", "UPGRAD", "BYJU", "UNACADEMY", "SCHOOL", "COLLEGE", "TUITION", "UNIVERSITY", "ACADEMY", "COURSE", "BOOKS"], category: "Education", direction: "debit" },
  { words: ["AMAZON", "FLIPKART", "MYNTRA", "AJIO", "MEESHO", "DECATHLON", "IKEA", "CROMA", "RELIANCE DIGITAL", "TATA CLIQ", "LIFESTYLE", "WESTSIDE", "ZARA", "SHOPPERS STOP", "PANTALOONS", "LENSKART", "TRENDS", "MAX FASHION", "STORE", "STORES", "SHOP", "MART", "ELECTRONICS", "FASHION", "FOOTWEAR", "GARMENTS"], category: "Shopping", direction: "debit" },
];

/** Upper case, punctuation turned into spaces, padded so whole words can be matched with " WORD ". */
export function searchText(...parts: (string | null | undefined)[]): string {
  return ` ${parts.filter(Boolean).join(" ").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim()} `;
}

function matches(text: string, word: string): boolean {
  if (text.includes(` ${word} `)) return true;
  // The start of a longer word ("SWIGGYSTORES"), never the middle ("RECHARGE" isn't a "CHARGE")
  return word.length >= 5 && !word.includes(" ") && text.includes(` ${word}`);
}

export function findKeyword(text: string, direction: "debit" | "credit"): { entry: KeywordEntry; word: string } | null {
  for (const entry of KEYWORDS) {
    if (entry.direction && entry.direction !== direction) continue;
    const word = entry.words.find((w) => matches(text, w));
    if (word) return { entry, word };
  }
  return null;
}

/** A keyword for money out, found on money coming in: a shop paying you back is a refund. */
export function findMerchant(text: string): { entry: KeywordEntry; word: string } | null {
  return findKeyword(text, "debit");
}
