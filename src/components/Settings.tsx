"use client";

import { useState, useSyncExternalStore } from "react";
import { MODELS, getApiKey, getModel, isKeyRemembered, maskKey, removeApiKey, setApiKey, setModel, subscribe, type ModelId } from "@/lib/ai/settings";
import { testKey } from "@/lib/ai/suggest";
import { getDb } from "@/lib/store/db";
import { deleteAllData, exportBackup, restoreBackup } from "@/lib/store/store";
import { setDemoOff } from "./demoLoader";
import { Card } from "./ui";

export default function Settings() {
  return (
    <div className="space-y-6">
      <AiSettings />
      <BackupSettings />
      <DeleteData />
    </div>
  );
}

function AiSettings() {
  const saved = useSyncExternalStore(subscribe, getApiKey, () => null);
  const remembered = useSyncExternalStore(subscribe, isKeyRemembered, () => false);
  const model = useSyncExternalStore(subscribe, getModel, () => "claude-opus-5-5" as ModelId);
  const [draft, setDraft] = useState("");
  const [remember, setRemember] = useState(false);
  const [check, setCheck] = useState<{ state: "idle" | "testing" | "ok" | "failed"; message?: string }>({ state: "idle" });

  function save() {
    if (!draft.trim()) return;
    setApiKey(draft, remember);
    setDraft("");
    setCheck({ state: "idle" });
  }

  async function runTest() {
    if (!saved) return;
    setCheck({ state: "testing" });
    const outcome = await testKey(saved);
    setCheck(outcome.ok ? { state: "ok" } : { state: "failed", message: outcome.message });
  }

  return (
    <Card title="AI suggestions (optional)">
      <div className="max-w-3xl space-y-3 text-sm text-slate-700">
        <p>
          Most payments are categorised in your browser without any AI. For payees it can&apos;t place, you can ask Claude to suggest a
          category, using your own Anthropic API key. You still confirm every suggestion in Review.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li><span className="font-medium">What is sent:</span> only the names of those payees, such as &quot;SRI LAKSHMI ENTERPRISES&quot;. Never amounts, dates, UPI IDs, account numbers, people&apos;s names or your name. Review shows the exact list before anything is sent.</li>
          <li><span className="font-medium">Where to get a key:</span> sign in at console.anthropic.com, open API keys and create one. Setting a monthly spend limit on it is a good idea.</li>
          <li><span className="font-medium">Where your key goes:</span> it stays in this browser and is sent only to api.anthropic.com. Unless you tick &quot;Remember&quot;, it&apos;s forgotten when you close the tab.</li>
          <li><span className="font-medium">Cost:</span> {MODELS.map((m) => `${m.label}, ${m.note}`).join("; ")}. After the first upload most payees are already known.</li>
        </ul>
      </div>

      <div className="mt-5 space-y-3">
        {saved ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-mono text-slate-700">{maskKey(saved)}</span>
            <span className="text-slate-500">{remembered ? "remembered on this device" : "for this visit only"}</span>
            <button onClick={() => void runTest()} disabled={check.state === "testing"} className="rounded-lg border border-slate-300 bg-surface px-3 py-1.5 hover:bg-slate-50 disabled:opacity-50">
              {check.state === "testing" ? "Testing..." : "Test key"}
            </button>
            <button onClick={() => { removeApiKey(); setCheck({ state: "idle" }); }} className="rounded-lg border border-slate-300 bg-surface px-3 py-1.5 text-red-700 hover:bg-red-50">
              Remove key
            </button>
            {check.state === "ok" && <span className="text-emerald-800">✓ Key works</span>}
            {check.state === "failed" && <span role="alert" className="text-red-700">{check.message}</span>}
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); save(); }} className="flex flex-wrap items-center gap-2 text-sm">
            <input
              type="password"
              autoComplete="off"
              spellCheck={false}
              aria-label="Anthropic API key"
              placeholder="sk-ant-..."
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full max-w-sm rounded-full px-3 py-2 font-mono bg-slate-900/[0.06] font-medium text-teal-700"
            />
            <label className="flex items-center gap-1.5 text-slate-600">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-teal-600" />
              Remember on this device
            </label>
            <button type="submit" disabled={!draft.trim()} className="rounded-full bg-teal-600 px-4 py-2 font-semibold text-white hover:bg-teal-500 disabled:opacity-50">Save key</button>
          </form>
        )}

        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Model
          <select value={model} onChange={(e) => setModel(e.target.value as ModelId)} className="w-full max-w-full rounded-lg border border-slate-300 bg-surface px-2 py-1.5 sm:w-auto">
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label} ({m.note})</option>)}
          </select>
        </label>
      </div>
    </Card>
  );
}

function BackupSettings() {
  const [message, setMessage] = useState<string | null>(null);

  async function download() {
    const backup = await exportBackup(getDb());
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `personal-finance-backup-${backup.exportedAt.slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setMessage(`Backup saved with ${backup.data.transactions.length.toLocaleString("en-IN")} transactions.`);
  }

  async function restore(file: File) {
    if (!window.confirm("Replace everything stored in this browser with this backup?")) return;
    try {
      const count = await restoreBackup(getDb(), JSON.parse(await file.text()));
      setDemoOff(true);
      setMessage(`Restored ${count.toLocaleString("en-IN")} transactions.`);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That file couldn't be restored.");
    }
  }

  return (
    <Card title="Backup">
      <p className="max-w-3xl text-sm text-slate-700">
        Your data lives only in this browser. Download a backup file to keep a copy, or to move to another browser. The file has your
        transactions in it, so keep it somewhere private.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <button onClick={() => void download()} className="rounded-lg border border-slate-300 bg-surface px-4 py-2 hover:bg-slate-50">Download backup</button>
        <label className="cursor-pointer rounded-lg border border-slate-300 bg-surface px-4 py-2 hover:bg-slate-50">
          Restore from a backup
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void restore(f); e.target.value = ""; }} />
        </label>
        {message && <span className="text-slate-600">{message}</span>}
      </div>
    </Card>
  );
}

function DeleteData() {
  const [done, setDone] = useState(false);
  return (
    <Card title="Delete all my data">
      <p className="text-sm text-slate-700">Removes every transaction, rule, label, budget and AI suggestion stored in this browser. This can&apos;t be undone.</p>
      <div className="mt-3 flex items-center gap-3">
        <button
          onClick={async () => {
            if (window.confirm("Delete every transaction, rule, label and budget stored in this browser? This can't be undone.")) {
              await deleteAllData(getDb());
              setDemoOff(true);
              setDone(true);
            }
          }}
          className="rounded-lg border border-red-300 bg-surface px-4 py-2 text-sm text-red-700 hover:bg-red-50"
        >
          Delete all my data
        </button>
        {done && <span className="text-sm text-slate-600">Deleted.</span>}
      </div>
    </Card>
  );
}
