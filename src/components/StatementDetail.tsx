"use client";

// One file from the import queue, opened up: what was read, the balance check, the columns (to fix or
// pick by hand) and the transactions themselves.
import { useMemo, useState } from "react";
import { formatDate, formatInr } from "@/lib/format";
import { FIELD_LABELS, StatementError, isUsableMapping, layoutFingerprint, mappingFromCells, parseTable, type ColumnMapping, type FieldKey, type ParseResult } from "@/lib/statements";
import { forgetLayout, saveLayout } from "@/lib/statements/layoutStore";
import type { Loaded } from "./importLogic";

const FIELDS: FieldKey[] = ["date", "description", "debit", "credit", "amount", "drcr", "balance", "reference", "valueDate"];
const PREVIEW_ROWS = 100;
const RAW_PREVIEW_ROWS = 20;

export default function StatementDetail({ loaded, onChange, onClose }: { loaded: Loaded; onChange: (next: Loaded) => void; onClose: () => void }) {
  const [draftMapping, setDraftMapping] = useState<ColumnMapping | null>(null);
  const [draftHeaderRow, setDraftHeaderRow] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const result = loaded.result;
  const headerRow = draftHeaderRow ?? result?.header.rowIndex ?? 0;
  const headerCells = loaded.table[headerRow] ?? [];
  const mapping = draftMapping ?? (draftHeaderRow === null && result ? result.header.mapping : mappingFromCells(headerCells));
  const columnCount = useMemo(() => Math.max(0, ...loaded.table.slice(0, 60).map((row) => row.length)), [loaded]);
  const editing = draftMapping !== null || draftHeaderRow !== null || result === null;

  function pickHeaderRow(row: number) {
    setDraftHeaderRow(row);
    setDraftMapping(null);
  }

  function applyMapping(remember: boolean) {
    if (!isUsableMapping(mapping)) {
      setError("Pick at least the transaction date, the description and an amount column.");
      return;
    }
    try {
      const header = { rowIndex: headerRow, cells: headerCells, mapping, score: Object.keys(mapping).length };
      const next = parseTable(loaded.table, header, loaded.kind, loaded.sheetName);
      if (remember) saveLayout({ fingerprint: layoutFingerprint(headerCells), headerRow, mapping });
      onChange({ ...loaded, result: next, remembered: remember || loaded.remembered });
      setDraftMapping(null);
      setDraftHeaderRow(null);
      setError(null);
    } catch (e) {
      setError(e instanceof StatementError ? e.message : "Those columns didn't give any transactions.");
    }
  }

  return (
    <section className="space-y-5 rounded-2xl bg-surface p-5 shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold text-slate-900">{loaded.fileName}</h2>
          <p className="text-sm text-slate-500">{loaded.kind.toUpperCase()}{loaded.sheetName ? `, sheet "${loaded.sheetName}"` : ""}</p>
        </div>
        <button onClick={onClose} className="rounded-full px-3 py-1.5 text-sm hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700">Close</button>
      </div>

      {result && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Transactions" value={result.rows.length.toLocaleString("en-IN")} />
            <Stat label="Period" value={result.period ? `${formatDate(result.period.from)} to ${formatDate(result.period.to)}` : "-"} small />
            <Stat label="Money out" value={formatInr(result.totals.debit, true)} />
            <Stat label="Money in" value={formatInr(result.totals.credit, true)} />
          </div>
          <CheckBanner result={result} />
          {loaded.remembered && (
            <p className="text-sm text-slate-500">
              Using the column layout you saved for this bank.{" "}
              <button className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700" onClick={() => { forgetLayout(result.fingerprint); onChange({ ...loaded, remembered: false }); }}>Forget it</button>
            </p>
          )}
          {result.warnings.map((w) => <p key={w} className="text-sm text-amber-700">{w}</p>)}
        </>
      )}

      <div>
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h3 className="font-semibold text-slate-900">Columns</h3>
          <p className="text-sm text-slate-500">
            {result
              ? `Found the header on row ${result.header.rowIndex + 1}. Fix anything that looks wrong.`
              : "Click the row that holds the column names, then check which column is which."}
          </p>
        </div>

        {!result && (
          <div className="mt-3 overflow-x-auto rounded-lg">
            <table className="w-full text-xs">
              <tbody>
                {loaded.table.slice(0, RAW_PREVIEW_ROWS).map((row, r) => (
                  <tr key={r} onClick={() => pickHeaderRow(r)} className={`cursor-pointer border-b border-slate-100 ${r === headerRow ? "bg-teal-50 font-semibold text-teal-900" : "hover:bg-slate-50"}`}>
                    <td className="w-10 px-2 py-1 text-right text-slate-400">{r + 1}</td>
                    {Array.from({ length: columnCount }, (_, c) => <td key={c} className="max-w-48 truncate px-2 py-1">{row[c] ?? ""}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">
            <span className="text-slate-600">Header row</span>
            <input
              type="number"
              min={1}
              max={loaded.table.length}
              value={headerRow + 1}
              onChange={(e) => pickHeaderRow(Math.min(loaded.table.length - 1, Math.max(0, Number(e.target.value) - 1)))}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2"
            />
          </label>
          {FIELDS.map((field) => (
            <label key={field} className="text-sm">
              <span className="text-slate-600">{FIELD_LABELS[field]}</span>
              <select
                value={mapping[field] ?? ""}
                onChange={(e) => {
                  const next = { ...mapping };
                  if (e.target.value === "") delete next[field];
                  else next[field] = Number(e.target.value);
                  setDraftMapping(next);
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-surface px-3 py-2"
              >
                <option value="">Not in this file</option>
                {Array.from({ length: columnCount }, (_, i) => <option key={i} value={i}>{`Column ${i + 1}: ${headerCells[i] || "(blank)"}`}</option>)}
              </select>
            </label>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-amber-700">{error}</p>}
        {editing && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => applyMapping(false)} className="rounded-full px-4 py-2 text-sm hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700">Read with these columns</button>
            <button onClick={() => applyMapping(true)} className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">Read and remember for this bank</button>
          </div>
        )}
      </div>

      {result && (
        <div>
          <h3 className="font-semibold text-slate-900">Transactions</h3>
          <p className="text-sm text-slate-500">The latest {Math.min(PREVIEW_ROWS, result.rows.length)} of {result.rows.length.toLocaleString("en-IN")}, by transaction date.</p>
          <div className="mt-3 max-h-[28rem] overflow-auto rounded-lg">
            <table className="w-full min-w-[560px] text-sm">
              <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-3 py-2 font-medium">Transaction date</th>
                  <th className="px-3 py-2 font-medium">Description</th>
                  <th className="px-3 py-2 text-right font-medium">Money out</th>
                  <th className="px-3 py-2 text-right font-medium">Money in</th>
                  <th className="px-3 py-2 text-right font-medium">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-separator">
                {[...result.rows].reverse().slice(0, PREVIEW_ROWS).map((r) => (
                  <tr key={`${r.sourceRow}-${r.date}`} className="align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-slate-600">{formatDate(r.date)}</td>
                    <td className="break-all px-3 py-2 font-mono text-xs text-slate-800">{r.description}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-slate-900">{r.debit ? formatInr(r.debit) : ""}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-emerald-700">{r.credit ? formatInr(r.credit) : ""}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right text-slate-500">{r.balance !== null ? formatInr(r.balance) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, small = false }: { label: string; value: string; small?: boolean }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-1 break-words font-semibold text-slate-900 ${small ? "text-sm" : "text-lg"}`}>{value}</p>
    </div>
  );
}

export function CheckBanner({ result }: { result: ParseResult }) {
  const { check } = result;
  if (check.status === "no-balance") {
    return <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">This file has no balance column, so the totals can&apos;t be cross-checked.</p>;
  }
  if (check.status === "ok") {
    return (
      <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
        ✓ Balances add up on all {check.checked.toLocaleString("en-IN")} rows checked{check.order === "newest-first" ? " (the file lists newest first; that's handled)" : ""}.
      </p>
    );
  }
  return (
    <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      <p>Balances add up on {check.matched.toLocaleString("en-IN")} of {check.checked.toLocaleString("en-IN")} rows. These rows don&apos;t:</p>
      <ul className="mt-2 list-disc pl-5">
        {check.mismatches.slice(0, 5).map((m) => <li key={m.sourceRow}>Row {m.sourceRow}: expected {formatInr(m.expected)}, file says {formatInr(m.actual)}</li>)}
      </ul>
    </div>
  );
}
