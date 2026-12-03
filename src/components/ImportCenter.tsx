"use client";

// The Import page: drop in as many statements as you like (PDF, CSV or Excel, from different banks or
// overlapping months), see each file's status, and save them in one go. Demo statements sit alongside,
// to load or download.
import Link from "next/link";
import { useRef, useState } from "react";
import { formatDate } from "@/lib/format";
import { SAMPLE_FILES } from "@/lib/samples/files";
import { clearDemoData, isDemoFileName } from "@/lib/samples/demo";
import { setDemoOff } from "./demoLoader";
import { getDb } from "@/lib/store/db";
import { importStatement, type ImportOutcome } from "@/lib/store/store";
import { readStatementFile, type Loaded } from "./importLogic";
import { useSpendData } from "./SpendData";
import StatementDetail from "./StatementDetail";
import { Card } from "./ui";

type Status = "reading" | "ready" | "needs-columns" | "needs-password" | "error" | "saving" | "saved";

interface Item {
  id: string;
  fileName: string;
  bytes: Uint8Array;
  status: Status;
  loaded?: Loaded;
  message?: string;
  wrong?: boolean;
  outcome?: ImportOutcome;
  hint?: string;
}

interface IncomingFile {
  name: string;
  bytes: Uint8Array;
  password?: string;
  hint?: string;
}

const ACCEPT = ".csv,.txt,.tsv,.xls,.xlsx,.ods,.pdf";

async function fromFiles(list: FileList | null): Promise<IncomingFile[]> {
  return Promise.all([...(list ?? [])].map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
}

export default function ImportCenter() {
  const { groups, demo } = useSpendData();
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const nextId = useRef(0);

  const update = (id: string, patch: Partial<Item>) => setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  async function read(id: string, fileName: string, bytes: Uint8Array, password?: string) {
    update(id, { status: "reading" });
    const outcome = await readStatementFile(fileName, bytes, password);
    if (outcome.status === "ready") update(id, { status: "ready", loaded: outcome.loaded, message: undefined });
    else if (outcome.status === "needs-columns") update(id, { status: "needs-columns", loaded: outcome.loaded, message: outcome.message });
    else if (outcome.status === "needs-password") update(id, { status: "needs-password", wrong: outcome.wrong });
    else update(id, { status: "error", message: outcome.message });
  }

  async function addFiles(files: IncomingFile[]) {
    const fresh = files.map((f) => ({ id: String(++nextId.current), fileName: f.name, bytes: f.bytes, status: "reading" as const, hint: f.hint }));
    setItems((list) => [...list, ...fresh]);
    for (let i = 0; i < fresh.length; i++) await read(fresh[i].id, fresh[i].fileName, fresh[i].bytes, files[i].password);
  }

  async function loadDemos(files: readonly (typeof SAMPLE_FILES)[number][], unlock: boolean) {
    const incoming = await Promise.all(files.map(async (s) => {
      const bytes = new Uint8Array(await (await fetch(`/samples/${s.fileName}`)).arrayBuffer());
      const password = "password" in s ? s.password : undefined;
      return { name: s.fileName, bytes, password: unlock ? password : undefined, hint: password ? `Demo password: ${password}` : undefined };
    }));
    await addFiles(incoming);
  }

  async function save(item: Item) {
    if (!item.loaded?.result) return;
    update(item.id, { status: "saving" });
    try {
      if (!isDemoFileName(item.fileName)) {
        // Your own statement: take the demo out first so the two never mix, and don't bring it back
        await clearDemoData(getDb());
        setDemoOff(true);
      }
      update(item.id, { status: "saved", outcome: await importStatement(getDb(), item.fileName, item.bytes, item.loaded.result) });
    } catch {
      update(item.id, { status: "error", message: "Couldn't save. Your browser may be blocking storage for this site." });
    }
  }

  async function saveAll() {
    for (const item of items.filter((i) => i.status === "ready")) await save(item);
  }

  const ready = items.filter((i) => i.status === "ready").length;
  const anySaved = items.some((i) => i.status === "saved");
  const opened = items.find((i) => i.id === open && i.loaded);

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <section
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={async (e) => { e.preventDefault(); setDragging(false); await addFiles(await fromFiles(e.dataTransfer.files)); }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition ${dragging ? "border-teal-500 bg-teal-50" : "border-slate-300 bg-surface"}`}
          >
            <p className="font-medium text-slate-900">Drop your statements here</p>
            <p className="mt-1 text-sm text-slate-500">PDF, CSV or Excel, from any bank. Several at once is fine, even overlapping months.</p>
            <label className="mt-4 inline-flex cursor-pointer items-center justify-center rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">
              Choose files
              <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={async (e) => { const files = await fromFiles(e.target.files); e.target.value = ""; await addFiles(files); }} />
            </label>
            <p className="mt-3 text-xs text-slate-400">Files are read in this browser. Nothing is uploaded.</p>
            {demo && <p className="mt-1 text-xs text-slate-500">Saving your own statement clears the demo data first.</p>}
          </section>

          {items.length > 0 && (
            <Card>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-slate-900">{items.length} {items.length === 1 ? "file" : "files"}</h2>
                {ready > 0 && (
                  <button onClick={() => void saveAll()} className="rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">
                    Save {ready === 1 ? "it" : `all ${ready}`} to my data
                  </button>
                )}
              </div>
              <ul className="divide-y divide-separator">
                {items.map((item) => (
                  <QueueRow
                    key={item.id}
                    item={item}
                    onOpen={() => setOpen(open === item.id ? null : item.id)}
                    onSave={() => void save(item)}
                    onRemove={() => { setItems((list) => list.filter((i) => i.id !== item.id)); if (open === item.id) setOpen(null); }}
                    onPassword={(password) => void read(item.id, item.fileName, item.bytes, password)}
                  />
                ))}
              </ul>
              {anySaved && (
                <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 text-sm">
                  <Link href="/" className="rounded-full bg-teal-600 px-4 py-2 font-semibold text-white hover:bg-teal-500">Open the dashboard</Link>
                  {groups.length > 0 && <Link href="/review/" className="rounded-full px-4 py-2 hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700">Review {groups.length} payees</Link>}
                </div>
              )}
            </Card>
          )}
        </div>

        <Card title="Demo statements">
          <p className="-mt-2 text-sm text-slate-600">
            Made-up statements from four fictional banks, two years each, so you can try everything without your own data.
            Download one to see what the raw file looks like. Each is a separate made-up account, so loading all four adds them together.
          </p>
          <button onClick={() => void loadDemos(SAMPLE_FILES, true)} className="mt-3 w-full rounded-full bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500">
            Load all {SAMPLE_FILES.length} demo statements
          </button>
          <ul className="mt-4 space-y-3">
            {SAMPLE_FILES.map((s) => (
              <li key={s.fileName} className="rounded-xl bg-slate-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-slate-900">{s.bank}</p>
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">{s.format}</span>
                </div>
                <p className="mt-1 text-xs text-slate-500">{s.description}</p>
                {"password" in s && <p className="mt-1 text-xs text-slate-500">Password: <span className="font-mono">{s.password}</span></p>}
                <div className="mt-2 flex gap-3 text-sm">
                  <button onClick={() => void loadDemos([s], false)} className="font-medium text-teal-700 hover:underline">Load</button>
                  <a href={`/samples/${s.fileName}`} download className="font-medium text-slate-600 hover:underline">Download</a>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {opened?.loaded && (
        <StatementDetail
          key={opened.id}
          loaded={opened.loaded}
          onClose={() => setOpen(null)}
          onChange={(next) => update(opened.id, { loaded: next, status: next.result ? "ready" : "needs-columns", message: undefined })}
        />
      )}
    </div>
  );
}

function QueueRow({ item, onOpen, onSave, onRemove, onPassword }: {
  item: Item;
  onOpen: () => void;
  onSave: () => void;
  onRemove: () => void;
  onPassword: (password: string) => void;
}) {
  const [password, setPassword] = useState("");
  const result = item.loaded?.result;
  const button = "rounded-full px-3 py-1.5 text-sm hover:bg-slate-900/[0.1] bg-slate-900/[0.06] font-medium text-teal-700";

  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-slate-900" title={item.fileName}>{item.fileName}</p>
        <div className="text-sm">
          {item.status === "reading" && <p className="text-slate-500">Reading...</p>}
          {item.status === "saving" && <p className="text-slate-500">Saving...</p>}
          {(item.status === "ready" || item.status === "saved") && result && (
            <p className="text-slate-600">
              {result.rows.length.toLocaleString("en-IN")} transactions
              {result.period ? ` · ${formatDate(result.period.from)} to ${formatDate(result.period.to)}` : ""}
              {" · "}
              {result.check.status === "ok" ? <span className="text-emerald-700">✓ balances add up</span>
                : result.check.status === "warning" ? <span className="text-amber-700">{result.check.checked - result.check.matched} rows don&apos;t add up</span>
                : <span>no balance column</span>}
            </p>
          )}
          {item.status === "saved" && item.outcome && (
            <p className="text-emerald-700">
              {item.outcome.alreadyImported ? "Saved before, nothing new added" : `✓ Saved ${item.outcome.added.toLocaleString("en-IN")}${item.outcome.duplicates ? `, ${item.outcome.duplicates.toLocaleString("en-IN")} were already there` : ""}`}
            </p>
          )}
          {item.status === "needs-columns" && <p className="text-amber-700">{item.message}</p>}
          {item.status === "error" && <p className="text-red-700">{item.message}</p>}
          {item.status === "needs-password" && (
            <form onSubmit={(e) => { e.preventDefault(); if (password) { onPassword(password); setPassword(""); } }} className="mt-1 flex flex-wrap items-center gap-2">
              <span className={item.wrong ? "text-amber-700" : "text-slate-600"}>{item.wrong ? "That password didn't open it." : "Locked with a password."}</span>
              <input
                type="password"
                autoComplete="off"
                aria-label={`Password for ${item.fileName}`}
                placeholder="PDF password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-40 rounded-lg border border-slate-300 bg-surface px-2 py-1"
              />
              <button type="submit" disabled={!password} className="rounded-full bg-teal-600 px-3 py-1 text-white disabled:opacity-50">Open</button>
              {item.hint && <span className="text-xs text-slate-500">{item.hint}</span>}
            </form>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        {item.status === "ready" && <button onClick={onOpen} className={button}>Check</button>}
        {item.status === "ready" && <button onClick={onSave} className="rounded-full bg-teal-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-500">Save</button>}
        {item.status === "needs-columns" && <button onClick={onOpen} className="rounded-full bg-teal-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-teal-500">Pick columns</button>}
        {item.status === "saved" && <button onClick={onOpen} className={button}>View</button>}
        {item.status !== "reading" && item.status !== "saving" && <button onClick={onRemove} className="rounded-lg px-3 py-1.5 text-sm text-slate-500 hover:text-red-700">Remove</button>}
      </div>
    </li>
  );
}
