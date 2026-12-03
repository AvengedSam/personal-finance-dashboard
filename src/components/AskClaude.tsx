"use client";

// On the Review page: offers to ask Claude about payees nothing else could place, showing exactly
// which names would be sent before anything leaves the browser.
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { MODELS, getApiKey, getModel, subscribe } from "@/lib/ai/settings";
import { AiError, makeClient, suggestCategories } from "@/lib/ai/suggest";
import { getDb } from "@/lib/store/db";
import { saveAiSuggestions } from "@/lib/store/store";
import { useSpendData } from "./SpendData";

export default function AskClaude() {
  const { groups } = useSpendData();
  const apiKey = useSyncExternalStore(subscribe, getApiKey, () => null);
  const model = useSyncExternalStore(subscribe, getModel, () => "claude-opus-5-5" as const);
  const [status, setStatus] = useState<"idle" | "asking" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  // Only groups with a business name. Rows known only by a UPI ID are left out, so no UPI ID is ever sent.
  const unknown = groups.filter((g) => g.review === "uncategorised" && g.rows[0].details.payee);
  if (!unknown.length && status !== "done") return null;

  if (!apiKey) {
    return (
      <p className="rounded-xl bg-surface shadow-card px-4 py-3 text-sm text-slate-600">
        Want suggestions for the {unknown.length} payees the app couldn&apos;t place? Add your own Anthropic API key in{" "}
        <Link href="/settings/" className="font-medium text-teal-700 underline decoration-teal-700/30 underline-offset-2 hover:decoration-teal-700">Settings</Link>. Only their names would be sent.
      </p>
    );
  }

  const modelLabel = MODELS.find((m) => m.id === model)?.label ?? model;

  async function ask() {
    setStatus("asking");
    setMessage("");
    try {
      const client = makeClient(apiKey as string);
      const saved: { payeeKey: string; category: string; model: string; createdAt: string }[] = [];
      for (const direction of ["debit", "credit"] as const) {
        const list = unknown.filter((g) => g.direction === direction);
        if (!list.length) continue;
        const answers = await suggestCategories(client, model, list.map((g) => g.rows[0].details.payee), direction, (done, total) =>
          setMessage(`Asked about ${done} of ${total}...`));
        for (const g of list) {
          const category = answers.get(g.rows[0].details.payee);
          if (category) saved.push({ payeeKey: g.rows[0].payeeKey, category, model, createdAt: new Date().toISOString() });
        }
      }
      await saveAiSuggestions(getDb(), saved);
      setStatus("done");
      setMessage(`Claude suggested categories for ${saved.length} payees. They're under "Worth a check" below for you to confirm.`);
    } catch (e) {
      setStatus("error");
      setMessage(e instanceof AiError ? e.message : "Something went wrong asking for suggestions.");
    }
  }

  return (
    <section className="rounded-2xl border border-teal-200 bg-teal-50 p-5">
      {status === "done" ? (
        <p className="text-sm text-slate-800">✓ {message}</p>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-slate-900">Ask Claude about {unknown.length} payees the app couldn&apos;t place</p>
              <p className="text-sm text-slate-600">Uses your key and {modelLabel}. Only the names below are sent: no amounts, dates, UPI IDs or account details.</p>
            </div>
            <button onClick={() => void ask()} disabled={status === "asking"} className="shrink-0 rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-50">
              {status === "asking" ? "Asking..." : `Send ${unknown.length} names`}
            </button>
          </div>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-slate-600">Exactly what gets sent</summary>
            <p className="mt-2 break-words font-mono text-xs text-slate-700">{unknown.map((g) => g.rows[0].details.payee).join(" · ")}</p>
          </details>
          {message && <p role={status === "error" ? "alert" : undefined} className={`mt-2 text-sm ${status === "error" ? "text-red-700" : "text-slate-600"}`}>{message}</p>}
        </>
      )}
    </section>
  );
}
