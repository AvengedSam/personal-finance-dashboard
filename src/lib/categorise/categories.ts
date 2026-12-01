// Our own categories, inspired by Jupiter's. The type decides how a transaction counts: spending,
// investing, income, or money moved between your own accounts (which isn't spending at all).

export type TxnType = "expense" | "investment" | "income" | "transfer";

export const CATEGORIES = {
  expense: [
    "Food & Dining",
    "Groceries",
    "Shopping",
    "Travel",
    "Transport & Fuel",
    "Bills & Utilities",
    "Rent & Home",
    "Health",
    "Entertainment & Subscriptions",
    "Education",
    "Personal Care",
    "Sent to People",
    "EMI & Loans",
    "Insurance",
    "Cash Withdrawal",
    "Fees & Charges",
    "Others",
  ],
  investment: ["SIP & Mutual Funds", "Stocks", "Deposits & Savings"],
  income: ["Salary", "Interest", "Refunds & Cashback", "Other Income"],
  transfer: ["Own Account Transfer"],
} as const satisfies Record<TxnType, readonly string[]>;

export type Category = (typeof CATEGORIES)[TxnType][number];

const TYPE_OF = new Map<string, TxnType>(
  (Object.entries(CATEGORIES) as [TxnType, readonly string[]][]).flatMap(([type, names]) => names.map((name) => [name, type] as const)),
);

export function typeOf(category: string): TxnType | null {
  return TYPE_OF.get(category) ?? null;
}

export function isCategory(value: string): value is Category {
  return TYPE_OF.has(value);
}

/** Categories that make sense for money going out, or coming in. */
export function categoriesFor(direction: "debit" | "credit"): Category[] {
  return direction === "debit"
    ? [...CATEGORIES.expense, ...CATEGORIES.investment, ...CATEGORIES.transfer]
    : [...CATEGORIES.income, ...CATEGORIES.transfer, ...CATEGORIES.investment];
}
