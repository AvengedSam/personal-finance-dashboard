// The running-balance check: every row should satisfy previous balance - debit + credit = balance.
import type { BalanceCheck, BalanceMismatch, StatementRow } from "./types";

function countMatches(rows: StatementRow[], opening: number | null) {
  let checked = 0;
  let matched = 0;
  const mismatches: BalanceMismatch[] = [];
  for (let i = 0; i < rows.length; i++) {
    const prev = i === 0 ? opening : rows[i - 1].balance;
    const current = rows[i].balance;
    if (prev === null || prev === undefined || current === null) continue;
    const expected = prev - rows[i].debit + rows[i].credit;
    checked++;
    if (expected === current) matched++;
    else mismatches.push({ sourceRow: rows[i].sourceRow, expected, actual: current });
  }
  return { checked, matched, mismatches };
}

/**
 * Works out whether the file lists the newest or the oldest transaction first (banks do both),
 * returns the rows oldest-first, and reports any row where the balance doesn't add up.
 */
export function checkBalances(rows: StatementRow[], opening: number | null): { rows: StatementRow[]; check: BalanceCheck } {
  if (!rows.some((r) => r.balance !== null)) {
    return { rows: sortOldestFirst(rows), check: { status: "no-balance", order: "oldest-first", checked: 0, matched: 0, mismatches: [] } };
  }
  const forward = countMatches(rows, opening);
  const reversed = [...rows].reverse();
  const backward = countMatches(reversed, opening);
  const newestFirst = backward.matched > forward.matched;
  const result = newestFirst ? backward : forward;
  const ordered = newestFirst ? reversed : rows;
  return {
    rows: ordered,
    check: {
      status: result.mismatches.length === 0 ? "ok" : "warning",
      order: newestFirst ? "newest-first" : "oldest-first",
      checked: result.checked,
      matched: result.matched,
      mismatches: result.mismatches.slice(0, 50),
    },
  };
}

function sortOldestFirst(rows: StatementRow[]): StatementRow[] {
  const first = rows[0]?.date;
  const last = rows[rows.length - 1]?.date;
  return first && last && first > last ? [...rows].reverse() : rows;
}
