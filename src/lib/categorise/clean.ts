// Pulling the useful parts out of a bank's description: how the money moved, who it went to,
// their UPI ID and the note. Banks write these differently, so this looks for the parts rather than
// relying on one fixed order:
//   UPI-SWIGGY-swiggy@okaxis-YESB0000123-400045945568-Payment         (HDFC style)
//   UPI/DR/400045945568/SWIGGY/YESB/swiggy@okaxis/Payment              (SBI and ICICI style)
//   BY TRANSFER-NEFT*HDFC0000001*HDFCN400045945568*ACME LTD            (older core banking style)
//   POS 512345XXXXXX4821 AMAZON                                        (debit card)
//   TO CLG/400045945568/GREEN VALLEY APARTMENTS                        (cheque)
// Every row gets a channel, so card, cheque, cash and bill-pay rows are tagged as well as UPI ones.

export type Channel =
  | "UPI" | "NEFT" | "IMPS" | "RTGS" | "NACH" | "ATM" | "CARD" | "CHEQUE" | "CASH" | "BILLPAY" | "INTEREST" | "CHARGE" | "OTHER";

/** How each channel is shown to you. */
export const CHANNEL_LABELS: Record<Channel, string> = {
  UPI: "UPI",
  NEFT: "NEFT",
  IMPS: "IMPS",
  RTGS: "RTGS",
  NACH: "Auto-debit",
  ATM: "ATM",
  CARD: "Card",
  CHEQUE: "Cheque",
  CASH: "Cash deposit",
  BILLPAY: "Bill pay",
  INTEREST: "Interest",
  CHARGE: "Bank charge",
  OTHER: "Other",
};

export interface Details {
  channel: Channel;
  payee: string; // upper case, tidied; "" when there's no name in the description
  vpa: string | null; // UPI ID, lower case
  note: string;
}

// A UPI ID: letters, digits, dots and underscores, then @handle. Hyphens are left out on purpose:
// several banks use them as separators right up against the ID ("UPI-SWIGGY-swiggy@okaxis").
const VPA = /(?<![A-Za-z0-9._])[A-Za-z0-9._]{2,}@[A-Za-z][A-Za-z0-9]{1,}/;

/** Parts that are never the payee: channel words, bank codes, IFSC codes, references and masked account numbers. */
const NOT_A_NAME = [
  /^(UPI|NEFT|IMPS|RTGS|NACH|ACH|ECS|POS|PCD|VPS|IPS|ECOM|ATM|NWD|INB|MB|BIL|BPAY|BBPS|BILLPAY|ONL|VIN|TPT|CHQ|CHEQUE|CLG|MICR|CTS)$/,
  /^(DEBIT CARD|CHQ PAID|CHQ DEP|CHEQUE PAID|MICR CTS|(TO|BY) (CLG|CLEARING)|CLG (TO|BY))$/,
  /^(DR|CR|D|C|P2A|P2M|P2P|DEBIT|CREDIT|TO|BY|FROM|TRANSFER|TRF|TXN|REF|NO)$/,
  /^(NEFT|IMPS|RTGS|ACH|NACH|ECS) ?(CR|DR|D|C|DEBIT|CREDIT)?$/,
  /^(BY|TO) TRANSFER$/,
  /^[A-Z]{4}0[A-Z0-9]{6}$/, // IFSC
  /^[A-Z]{4}[A-Z0-9]?\d{8,}$/, // NEFT reference such as HDFCN400045945568
  /^(SBIN|HDFC|ICIC|UTIB|KKBK|YESB|PUNB|BARB|CNRB|UBIN|IDIB|IDFB|INDB|FDRL|PYTM|AIRP|JIOP|RATN|AUBL)$/,
  /^[X*]{3,}\d*$/, // masked account or card number
  /^\d{4,6}[X*]{4,}\d{3,4}$/, // masked card number such as 512345XXXXXX4821
  /^[\d\s]+$/, // references and other numbers
];

function isNoise(part: string): boolean {
  const p = part.trim().toUpperCase();
  return p.length < 2 || NOT_A_NAME.some((re) => re.test(p));
}

/** "  acme   ltd. " -> "ACME LTD" */
export function tidyName(text: string): string {
  return text
    .toUpperCase()
    .replace(/[^A-Z0-9&@. ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function channelOf(text: string): Channel {
  const t = text.toUpperCase();
  if (/\bUPI\b/.test(t)) return "UPI";
  if (/\bNEFT\b/.test(t)) return "NEFT";
  if (/\bIMPS\b/.test(t)) return "IMPS";
  if (/\bRTGS\b/.test(t)) return "RTGS";
  if (/\b(NACH|ACH|ECS)\b/.test(t)) return "NACH";
  if (/\b(ATM|NWD|ATW|CASH WDL|CASH WITHDRAWAL)\b/.test(t)) return "ATM";
  if (/\b(CASH DEP|CASH DEPOSIT|BY CASH|CDM)\b/.test(t)) return "CASH";
  if (/\b(BIL|BPAY|BBPS|BILLPAY|BILL PAY)\b/.test(t)) return "BILLPAY";
  if (/\b(CHQ|CHEQUE|CLG|CLEARING|MICR)\b/.test(t)) return "CHEQUE";
  if (/\b(INT\.? ?PD|INTEREST)\b/.test(t)) return "INTEREST";
  if (/\b(CHARGES?|CHRGS?|FEE|GST|PENALTY)\b/.test(t)) return "CHARGE";
  if (/\b(POS|PCD|ECOM|DEBIT CARD|VISA|RUPAY|MASTERCARD)\b/.test(t)) return "CARD";
  return "OTHER";
}

/** Strips channel words and long numbers from inside a part ("ACH DEBIT BSE STAR MF 400045945568" -> "BSE STAR MF"). */
function cleanPart(part: string): string {
  return part
    .replace(/^\s*((BY|TO) TRANSFER|NEFT|IMPS|RTGS|NACH|ACH|ECS|UPI)\b(\s+(DR|CR|D|DEBIT|CREDIT)\b)?/i, "")
    .replace(/^\s*(POS|PCD|ECOM|BILLPAY|BBPS|CLG TO|TO CLG|CLG)\b/i, "")
    .replace(/\b\d{4,6}[X*]{4,}\d{3,4}\b/gi, "")
    .replace(/\b\d{6,}\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function extractDetails(description: string): Details {
  const channel = channelOf(description);
  const vpaMatch = description.match(VPA);
  const vpa = vpaMatch ? vpaMatch[0].toLowerCase() : null;
  const withoutVpa = vpaMatch ? description.replace(vpaMatch[0], "|VPA|") : description;

  const parts = withoutVpa
    .split(/[/*|]|-(?=\S)|(?<=\S)-|\s-\s|:/)
    .map(cleanPart)
    .filter((p) => p !== "");

  const names: string[] = [];
  let afterVpa = false;
  let note = "";
  for (const part of parts) {
    if (part === "VPA") {
      afterVpa = true;
      continue;
    }
    if (isNoise(part) || !/[A-Z]{2}/i.test(part)) continue;
    if (afterVpa && names.length > 0) {
      note = tidyName(part);
      continue;
    }
    names.push(part);
  }
  // The payee is the first name-like part; for non-UPI rows a second part is usually the note.
  // A cash deposit has no payee, only where it was paid in.
  if (channel === "CASH") return { channel, payee: "", vpa, note: tidyName(names.join(" ")) };
  const payee = tidyName(names[0] ?? "");
  if (!note && names.length > 1) note = tidyName(names[names.length - 1]);
  return { channel, payee, vpa, note };
}

/** A stable key for "the same payee", used for rules and grouping: the tidied name, or the UPI ID. */
export function payeeKey(details: Pick<Details, "payee" | "vpa">, description: string): string {
  if (details.payee) return details.payee.replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim();
  if (details.vpa) return details.vpa;
  return tidyName(description).replace(/\d+/g, "").replace(/\s+/g, " ").trim();
}

const BUSINESS_WORDS = new RegExp(
  "\\b(" +
    [
      "LTD|LIMITED|PVT|PRIVATE|LLP|INC|CORP|CO|COMPANY|GROUP|ENTERPRISES?|TRADERS?|TRADING|STORES?|SHOP|MART|MARKET|SUPERMARKET",
      "SERVICES?|SOLUTIONS?|TECHNOLOGIES|TECH|SYSTEMS|NETWORKS?|COMMUNICATIONS?|MEDIA|CABLE|BROADBAND|ONLINE|DIGITAL",
      "CENTRE|CENTER|AGENCY|AGENCIES|MEDICALS?|PHARMACY|HOSPITAL|CLINIC|HOTEL|CAFE|RESTAURANT|FOODS?|BAKERY|SWEETS|KITCHEN",
      "PAY|BANK|INDIA|FINANCE|MOTORS|AUTO|FUELS?|PETROL|PUMP|STATION|INDUSTRIES|INTERNATIONAL|RETAIL|CLUB|GENERAL|KIRANA",
      "TRAVELS?|TOURS?|LOGISTICS|MOBILES?|ELECTRONICS|ELECTRICALS|HARDWARE|PAINTS|FURNITURE|TEXTILES|GARMENTS|FASHIONS?",
      "COLLECTIONS?|BOUTIQUE|JEWELL?ERS|OPTICALS?|STUDIO|FITNESS|GYM|ACADEMY|CLASSES|INSTITUTE|SCHOOL|TUTORIALS",
      "CASHBACK|REFUND|INTEREST|CHARGES?|FEE",
    ].join("|") +
    ")\\b",
);

export const COMPANY_WORDS = /\b(LTD|LIMITED|PVT|PRIVATE|LLP|INC|CORP|TECHNOLOGIES|SOLUTIONS|SERVICES|CONSULTANCY|SYSTEMS|SOFTWARE|LABS)\b/;

/**
 * Does this look like money sent to a person rather than a business? A name of two to four plain words
 * with no business words, and a UPI ID made of that name or a phone number.
 */
export function looksLikePerson(details: Details): boolean {
  const words = details.payee.split(" ").filter(Boolean);
  if (words.length < 2 || words.length > 4) return false;
  if (!words.every((w) => /^[A-Z]{2,}$/.test(w) || /^[A-Z]$/.test(w))) return false;
  if (BUSINESS_WORDS.test(details.payee)) return false;
  if (!details.vpa) return ["IMPS", "NEFT", "RTGS", "CHEQUE"].includes(details.channel);
  const local = details.vpa.split("@")[0];
  if (/^\d{10}$/.test(local.replace(/\D/g, "")) && /^\d+$/.test(local.replace(/[^a-z0-9]/g, ""))) return true; // phone-number UPI ID
  const localWords = local.toUpperCase().split(/[^A-Z]+/).filter((w) => w.length >= 3);
  return localWords.some((w) => words.some((name) => name.length >= 3 && (w.startsWith(name) || name.startsWith(w))));
}

/** Pulls the account holder's name from the lines above the header ("Account Holder: A B", "Name : A B"). */
export function findAccountHolder(titleRows: string[][]): string | null {
  for (const row of titleRows) {
    const cells = row.map((c) => String(c ?? "").trim()).filter(Boolean);
    for (let i = 0; i < cells.length; i++) {
      const m = cells[i].match(/^(account holder|account name|customer name|name)\s*:?\s*(.*)$/i);
      if (!m) continue;
      const name = (m[2] || cells[i + 1] || "").trim();
      if (/^[A-Za-z][A-Za-z .]{2,60}$/.test(name)) return tidyName(name);
    }
  }
  return null;
}
