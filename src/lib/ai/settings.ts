// Your Anthropic API key and model choice. The key stays in this browser: in memory for this visit, or,
// only if you tick "Remember", in this browser's storage. It is sent to api.anthropic.com and nowhere else.

export const MODELS = [
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", note: "best results, about $0.50 per 1,000 payees" },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", note: "cheaper, about $0.02 per 1,000 payees" },
] as const;

export type ModelId = (typeof MODELS)[number]["id"];

const KEY_STORAGE = "personal-finance:anthropic-key";
const MODEL_STORAGE = "personal-finance:ai-model";

let keyForThisVisit: string | null = null;
const listeners = new Set<() => void>();

/** For React's useSyncExternalStore: components re-render when the key or model changes. */
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function changed() {
  for (const listener of listeners) listener();
}

function read(name: string): string | null {
  try {
    return globalThis.localStorage?.getItem(name) ?? null;
  } catch {
    return null;
  }
}

function write(name: string, value: string | null) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(name);
    else globalThis.localStorage?.setItem(name, value);
  } catch {
    // Storage blocked: the key still works for this visit
  }
}

export function getApiKey(): string | null {
  return keyForThisVisit ?? read(KEY_STORAGE);
}

export function isKeyRemembered(): boolean {
  return read(KEY_STORAGE) !== null;
}

export function setApiKey(key: string, remember: boolean) {
  keyForThisVisit = key.trim();
  write(KEY_STORAGE, remember ? keyForThisVisit : null);
  changed();
}

export function removeApiKey() {
  keyForThisVisit = null;
  write(KEY_STORAGE, null);
  changed();
}

export function getModel(): ModelId {
  const saved = read(MODEL_STORAGE);
  return MODELS.some((m) => m.id === saved) ? (saved as ModelId) : "claude-opus-5-5";
}

export function setModel(model: ModelId) {
  write(MODEL_STORAGE, model);
  changed();
}

/** Shows the start and end of a key so you can tell which one is saved, never the whole thing. */
export function maskKey(key: string): string {
  return key.length > 14 ? `${key.slice(0, 10)}...${key.slice(-4)}` : "saved";
}
