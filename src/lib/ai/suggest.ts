// Asking Claude, with your own key, to suggest categories for payees the app couldn't place.
// Only the payee names are sent: no amounts, dates, UPI IDs, references, account details or your name.
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import * as z from "zod/v4";
import { CATEGORIES, type Category } from "@/lib/categorise/categories";
import type { ModelId } from "./settings";

export const BATCH_SIZE = 50;

/** The part of the SDK client this needs, so tests can pass a stand-in. */
export type MessagesClient = Pick<Anthropic, "messages">;

export function makeClient(apiKey: string): Anthropic {
  // The key is yours and is only used from your own browser, which is what this option allows
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

export function categoriesFor(direction: "debit" | "credit"): Category[] {
  return direction === "debit" ? [...CATEGORIES.expense, ...CATEGORIES.investment] : [...CATEGORIES.income];
}

export function buildPrompt(names: string[], direction: "debit" | "credit"): string {
  const list = categoriesFor(direction);
  const fallback = direction === "debit" ? "Others" : "Other Income";
  return [
    `These are payee names from Indian bank statements (UPI, NEFT, IMPS and card payments). Each one is a place ${direction === "debit" ? "money was paid to" : "money came from"}.`,
    `For each name, pick the single most likely category from this list: ${list.join(", ")}.`,
    `Use what you know about Indian businesses and brands. If a name gives nothing away, pick "${fallback}".`,
    "Return one entry per name, with the name copied exactly as given.",
    "",
    ...names.map((name, i) => `${i + 1}. ${name}`),
  ].join("\n");
}

export class AiError extends Error {}

function explain(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "The API key wasn't accepted. Check it in Settings.";
  if (error instanceof Anthropic.PermissionDeniedError) return "This key isn't allowed to use that model.";
  if (error instanceof Anthropic.RateLimitError) return "Anthropic says you're over a rate or spend limit. Try again later.";
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach Anthropic. Check your connection.";
  if (error instanceof Anthropic.APIError) return `Anthropic returned an error (${error.status ?? "unknown"}).`;
  return error instanceof Error ? error.message : "Something went wrong asking for suggestions.";
}

/** Returns a category for each name Claude placed. Names are sent in batches of 50. */
export async function suggestCategories(
  client: MessagesClient,
  model: ModelId,
  names: string[],
  direction: "debit" | "credit",
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, Category>> {
  const allowed = categoriesFor(direction);
  const schema = z.object({
    suggestions: z.array(z.object({ payee: z.string(), category: z.enum(allowed as [Category, ...Category[]]) })),
  });
  const unique = [...new Set(names.filter(Boolean))];
  const out = new Map<string, Category>();

  for (let start = 0; start < unique.length; start += BATCH_SIZE) {
    const batch = unique.slice(start, start + BATCH_SIZE);
    let message;
    try {
      message = await client.messages.parse({
        model,
        max_tokens: 4096,
        messages: [{ role: "user", content: buildPrompt(batch, direction) }],
        output_config: { format: zodOutputFormat(schema) },
      });
    } catch (error) {
      throw new AiError(explain(error));
    }
    if (message.stop_reason === "refusal") throw new AiError("Claude declined to answer this batch.");
    if (message.stop_reason === "max_tokens") throw new AiError("The answer was cut short. Try fewer payees at once.");
    const wanted = new Set(batch);
    for (const s of message.parsed_output?.suggestions ?? []) {
      if (wanted.has(s.payee)) out.set(s.payee, s.category);
    }
    onProgress?.(Math.min(start + BATCH_SIZE, unique.length), unique.length);
  }
  return out;
}

/** Checks a key without spending anything: listing the available models is free. */
export async function testKey(apiKey: string): Promise<{ ok: true } | { ok: false; message: string }> {
  try {
    await makeClient(apiKey).models.list({ limit: 1 });
    return { ok: true };
  } catch (error) {
    return { ok: false, message: explain(error) };
  }
}
