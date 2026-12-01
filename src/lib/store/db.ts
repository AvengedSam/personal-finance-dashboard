// Everything the app keeps lives in this browser's IndexedDB: transactions, your rules and your labels.
// Nothing is sent anywhere. Clearing site data, or "Delete all my data", removes it.
import Dexie, { type EntityTable } from "dexie";
import type { LabelHistory, Rule } from "@/lib/categorise/categorise";

export interface StoredTxn {
  id: string; // the duplicate-check key, so the same row from two uploads is stored once
  date: string;
  valueDate: string | null;
  description: string;
  debit: number;
  credit: number;
  balance: number | null;
  reference: string | null;
  importId: number;
  /** Position in its statement, oldest first, so the last row of a day is known for balances. */
  seq?: number;
  manualCategory?: string | null;
}

export interface StoredImport {
  id?: number;
  fileHash: string;
  fileName: string;
  importedAt: string;
  holderName: string | null;
  rows: number;
  added: number;
  duplicates: number;
  from: string | null;
  to: string | null;
  /** Statements with the same bank layout and account holder count as one account. */
  accountKey?: string;
}

/** A savings goal: a target amount, tracked against what you keep each month from its start month. */
export interface StoredGoal {
  id?: number;
  name: string;
  target: number; // paise
  startMonth: string; // yyyy-mm
  targetMonth: string; // yyyy-mm
  createdAt: string;
}

/** A monthly budget for one spending category, in paise. The same amount applies to every month. */
export interface StoredBudget {
  category: string;
  amount: number;
}

/** A category Claude suggested for a payee. Shown as a suggestion to check, never applied silently. */
export interface StoredAiSuggestion {
  payeeKey: string;
  category: string;
  model: string;
  createdAt: string;
}

export class SpendDb extends Dexie {
  transactions!: EntityTable<StoredTxn, "id">;
  imports!: EntityTable<StoredImport, "id">;
  rules!: EntityTable<Rule, "id">;
  histories!: EntityTable<LabelHistory, "payeeKey">;
  budgets!: EntityTable<StoredBudget, "category">;
  aiSuggestions!: EntityTable<StoredAiSuggestion, "payeeKey">;
  goals!: EntityTable<StoredGoal, "id">;

  constructor(name = "personal-finance") {
    super(name);
    this.version(1).stores({
      transactions: "id, date, importId",
      imports: "++id, fileHash",
      rules: "++id, &payeeKey, vpa",
      histories: "payeeKey",
    });
    this.version(2).stores({ budgets: "category" });
    this.version(3).stores({ aiSuggestions: "payeeKey" });
    this.version(4).stores({ goals: "++id" });
  }
}

let instance: SpendDb | null = null;

/** Opened on first use, in the browser only. */
export function getDb(): SpendDb {
  instance ??= new SpendDb();
  return instance;
}
