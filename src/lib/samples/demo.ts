// Which saved statements are the made-up demo ones, and how to take them out again.
import type { SpendDb, StoredImport } from "@/lib/store/db";
import { SAMPLE_FILES } from "./files";

const DEMO_FILE_NAMES: ReadonlySet<string> = new Set(SAMPLE_FILES.map((f) => f.fileName));

export const isDemoFileName = (name: string) => DEMO_FILE_NAMES.has(name);
export const isDemoImport = (imp: Pick<StoredImport, "fileName">) => isDemoFileName(imp.fileName);

/**
 * Removes the demo statements and their transactions. Your own statements, labels, budgets and goals stay.
 * Returns how many demo statements were removed.
 */
export async function clearDemoData(db: SpendDb): Promise<number> {
  const ids = (await db.imports.toArray()).filter(isDemoImport).map((i) => i.id).filter((id): id is number => id !== undefined);
  if (!ids.length) return 0;
  await db.transaction("rw", db.transactions, db.imports, async () => {
    await db.transactions.where("importId").anyOf(ids).delete();
    await db.imports.bulkDelete(ids);
  });
  return ids.length;
}
