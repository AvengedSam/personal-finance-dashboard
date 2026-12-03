// Saving statements, dropping duplicates, and remembering what you label.
import { addLabel, type LabelHistory, type Rule } from "@/lib/categorise/categorise";
import type { Category } from "@/lib/categorise/categories";
import { findAccountHolder } from "@/lib/categorise/clean";
import type { ParseResult, StatementRow } from "@/lib/statements";
import type { SpendDb, StoredAiSuggestion, StoredBudget, StoredGoal, StoredImport, StoredTxn } from "./db";

/**
 * A key that is the same for the same row in any upload: the bank reference when it is a real one,
 * otherwise date, amounts, balance and description. A counter keeps genuinely repeated rows
 * (two ₹20 teas on one day, in a file with no balance column) apart.
 */
export function rowKeys(rows: StatementRow[]): string[] {
  const refCounts = new Map<string, number>();
  for (const r of rows) if (r.reference) refCounts.set(r.reference, (refCounts.get(r.reference) ?? 0) + 1);
  const seen = new Map<string, number>();
  return rows.map((r) => {
    const ref = r.reference?.replace(/\s+/g, "") ?? "";
    const base = ref.length >= 6 && refCounts.get(r.reference as string) === 1
      ? `ref|${ref}|${r.date}|${r.debit}|${r.credit}`
      : `row|${r.date}|${r.debit}|${r.credit}|${r.balance ?? ""}|${r.description.toUpperCase().replace(/[^A-Z0-9]/g, "")}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base}#${n}`;
  });
}

export async function hashBytes(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes.slice().buffer);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface ImportOutcome {
  added: number;
  duplicates: number;
  /** Set when this exact file was saved before; nothing new is added. */
  alreadyImported: StoredImport | null;
}

export async function importStatement(db: SpendDb, fileName: string, bytes: Uint8Array, result: ParseResult): Promise<ImportOutcome> {
  const fileHash = await hashBytes(bytes);
  return db.transaction("rw", db.transactions, db.imports, () => writeImport(db, fileHash, fileName, result));
}

/** Several statements saved in one transaction, so anything watching the data sees them arrive together. */
export async function importStatements(db: SpendDb, files: { fileName: string; bytes: Uint8Array; result: ParseResult }[]): Promise<ImportOutcome[]> {
  const hashes = await Promise.all(files.map((f) => hashBytes(f.bytes)));
  return db.transaction("rw", db.transactions, db.imports, async () => {
    const outcomes: ImportOutcome[] = [];
    for (let i = 0; i < files.length; i++) outcomes.push(await writeImport(db, hashes[i], files[i].fileName, files[i].result));
    return outcomes;
  });
}

/** The write half of an import. Runs inside a read-write transaction on transactions and imports. */
async function writeImport(db: SpendDb, fileHash: string, fileName: string, result: ParseResult): Promise<ImportOutcome> {
  const earlier = await db.imports.where("fileHash").equals(fileHash).first();
  if (earlier) return { added: 0, duplicates: result.rows.length, alreadyImported: earlier };

  const keys = rowKeys(result.rows);
  const existing = await db.transactions.bulkGet(keys);
  const fresh = result.rows.map((row, i) => ({ row, id: keys[i], seq: i })).filter((_, i) => !existing[i]);
  const holderName = findAccountHolder(result.table.slice(0, result.header.rowIndex));
  const importId = (await db.imports.add({
    fileHash,
    fileName,
    importedAt: new Date().toISOString(),
    holderName,
    rows: result.rows.length,
    added: fresh.length,
    duplicates: result.rows.length - fresh.length,
    from: result.period?.from ?? null,
    to: result.period?.to ?? null,
    accountKey: `${result.fingerprint}|${holderName ?? ""}`,
  })) as number;
  await db.transactions.bulkAdd(
    fresh.map(({ row, id, seq }): StoredTxn => ({
      id,
      date: row.date,
      valueDate: row.valueDate,
      description: row.description,
      debit: row.debit,
      credit: row.credit,
      balance: row.balance,
      reference: row.reference,
      importId,
      seq,
      manualCategory: null,
    })),
  );
  return { added: fresh.length, duplicates: result.rows.length - fresh.length, alreadyImported: null };
}

export interface LabelRequest {
  ids: string[]; // the rows being labelled
  payeeKey: string;
  vpa: string | null;
  category: Category;
  /** "Remember for this payee": a rule for every row from them, now and in future uploads. */
  remember: boolean;
}

export async function saveLabel(db: SpendDb, request: LabelRequest): Promise<void> {
  await db.transaction("rw", db.transactions, db.rules, db.histories, async () => {
    const history = await db.histories.get(request.payeeKey);
    await db.histories.put(addLabel(history, request.payeeKey, request.category));
    if (request.remember) {
      const existing = await db.rules.where("payeeKey").equals(request.payeeKey).first();
      const rule: Rule = { payeeKey: request.payeeKey, vpa: request.vpa, category: request.category, createdAt: new Date().toISOString() };
      if (existing?.id !== undefined) await db.rules.update(existing.id, rule);
      else await db.rules.add(rule);
      // The rule now decides, so per-row choices for these rows are cleared
      await db.transactions.where("id").anyOf(request.ids).modify({ manualCategory: null });
    } else {
      await db.transactions.where("id").anyOf(request.ids).modify({ manualCategory: request.category });
    }
  });
}

export async function deleteRule(db: SpendDb, id: number): Promise<void> {
  await db.rules.delete(id);
}

/** Sets each category's monthly budget; an amount of 0 removes that budget. */
export async function saveBudgets(db: SpendDb, budgets: StoredBudget[]): Promise<void> {
  await db.transaction("rw", db.budgets, async () => {
    await db.budgets.bulkDelete(budgets.filter((b) => b.amount <= 0).map((b) => b.category));
    await db.budgets.bulkPut(budgets.filter((b) => b.amount > 0));
  });
}

export async function saveAiSuggestions(db: SpendDb, suggestions: StoredAiSuggestion[]): Promise<void> {
  await db.aiSuggestions.bulkPut(suggestions);
}

const allTables = (db: SpendDb) => [db.transactions, db.imports, db.rules, db.histories, db.budgets, db.aiSuggestions, db.goals];

export async function saveGoal(db: SpendDb, goal: StoredGoal): Promise<void> {
  await db.goals.put(goal);
}

export async function deleteGoal(db: SpendDb, id: number): Promise<void> {
  await db.goals.delete(id);
}

/** Removes every transaction, rule, label, budget, AI suggestion and import record. Saved column layouts are kept. */
export async function deleteAllData(db: SpendDb): Promise<void> {
  await db.transaction("rw", allTables(db), async () => {
    await Promise.all(allTables(db).map((table) => table.clear()));
  });
}

/** Everything in one JSON file, for a backup you keep. */
export interface Backup {
  app: "personal-finance-dashboard";
  version: 1;
  exportedAt: string;
  data: Snapshot;
}

export async function exportBackup(db: SpendDb): Promise<Backup> {
  return { app: "personal-finance-dashboard", version: 1, exportedAt: new Date().toISOString(), data: await loadSnapshot(db) };
}

/** Replaces everything stored with the backup's contents. Returns how many transactions it holds. */
export async function restoreBackup(db: SpendDb, backup: unknown): Promise<number> {
  const b = backup as Partial<Backup> | null;
  if (!b || b.app !== "personal-finance-dashboard" || b.version !== 1 || !b.data || !Array.isArray(b.data.transactions)) {
    throw new Error("This is not a backup file from this app.");
  }
  const data = b.data;
  await db.transaction("rw", allTables(db), async () => {
    await Promise.all(allTables(db).map((table) => table.clear()));
    await db.transactions.bulkAdd(data.transactions);
    await db.imports.bulkAdd(data.imports ?? []);
    await db.rules.bulkAdd(data.rules ?? []);
    await db.histories.bulkAdd(data.histories ?? []);
    await db.budgets.bulkAdd(data.budgets ?? []);
    await db.aiSuggestions.bulkAdd(data.aiSuggestions ?? []);
    await db.goals.bulkAdd(data.goals ?? []);
  });
  return data.transactions.length;
}

export interface Snapshot {
  transactions: StoredTxn[];
  imports: StoredImport[];
  rules: Rule[];
  histories: LabelHistory[];
  budgets: StoredBudget[];
  aiSuggestions: StoredAiSuggestion[];
  goals: StoredGoal[];
}

export async function loadSnapshot(db: SpendDb): Promise<Snapshot> {
  // One read transaction, so a snapshot never mixes rows from before and after a save
  return db.transaction("r", allTables(db), async () => {
    const [transactions, imports, rules, histories, budgets, aiSuggestions, goals] = await Promise.all([
      db.transactions.orderBy("date").toArray(),
      db.imports.toArray(),
      db.rules.toArray(),
      db.histories.toArray(),
      db.budgets.toArray(),
      db.aiSuggestions.toArray(),
      db.goals.toArray(),
    ]);
    return { transactions, imports, rules, histories, budgets, aiSuggestions, goals };
  });
}
