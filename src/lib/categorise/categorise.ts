// The categorising agent. It works through these layers in order and stops at the first that is sure:
//   1. a category you set on that one transaction
//   2. your rules ("Remember for this payee")
//   3. what it learned from your labels (2 of your last 3 labels for a payee agree)
//   4. money moved between your own accounts
//   5. the built-in keyword map
//   6. what the bank row itself says (ATM, interest, charges)
//   7. a company paying you every month (salary)
//   8. a person (Sent to People, or money received from people)
//   9. a payee that looks like one you labelled before
//  10. Claude's suggestion, if you added your own API key and asked (always marked for a check)
// Anything left goes to the Review list, with a suggestion based on patterns in your own data.
import { categoriesFor, isCategory, typeOf, type Category, type TxnType } from "./categories";
import { COMPANY_WORDS, extractDetails, looksLikePerson, payeeKey, tidyName, type Details } from "./clean";
import { findKeyword, findMerchant, searchText } from "./keywords";

export interface TxnInput {
  id: string;
  date: string; // yyyy-mm-dd, the transaction date
  description: string;
  debit: number; // paise
  credit: number; // paise
  manualCategory?: string | null;
}

export interface Rule {
  id?: number;
  payeeKey: string;
  vpa?: string | null;
  category: Category;
  createdAt: string;
}

/** Your most recent labels for one payee, newest last, at most three. */
export interface LabelHistory {
  payeeKey: string;
  labels: Category[];
}

export interface CategoriseContext {
  /** Account holder names read from the statements, for spotting transfers to yourself. */
  holderNames: string[];
  /** Categories Claude suggested, by payee key. Used only for payees nothing else could place. */
  aiSuggestions?: Map<string, Category>;
}

export type Source = "manual" | "rule" | "learned" | "transfer" | "keyword" | "bank" | "salary" | "person" | "similar" | "ai";
export type ReviewReason = "uncategorised" | "new-person" | "check";

export interface Categorised {
  id: string;
  date: string;
  direction: "debit" | "credit";
  amount: number; // paise, always positive
  description: string;
  details: Details;
  payeeKey: string;
  category: Category | null;
  type: TxnType | null;
  source: Source | null;
  reason: string;
  review: ReviewReason | null;
}

const LEARN_WINDOW = 3;

export function addLabel(history: LabelHistory | undefined, key: string, category: Category): LabelHistory {
  return { payeeKey: key, labels: [...(history?.labels ?? []), category].slice(-LEARN_WINDOW) };
}

/** The learned default: a category that at least two of the last three labels agree on. */
export function learnedCategory(history: LabelHistory | undefined): Category | null {
  if (!history) return null;
  const counts = new Map<Category, number>();
  for (const label of history.labels) counts.set(label, (counts.get(label) ?? 0) + 1);
  for (let i = history.labels.length - 1; i >= 0; i--) {
    if ((counts.get(history.labels[i]) ?? 0) >= 2) return history.labels[i];
  }
  return null;
}

function bigrams(text: string): Map<string, number> {
  const grams = new Map<string, number>();
  const t = text.replace(/\s+/g, " ");
  for (let i = 0; i < t.length - 1; i++) {
    const g = t.slice(i, i + 2);
    grams.set(g, (grams.get(g) ?? 0) + 1);
  }
  return grams;
}

/** How alike two payee names are, from 0 to 1. A name cut short by the bank counts as the same. */
export function similarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const [shorter, longer] = a.length <= b.length ? [a, b] : [b, a];
  if (shorter.length >= 6 && longer.startsWith(shorter)) return 0.95;
  const ga = bigrams(a);
  const gb = bigrams(b);
  let overlap = 0;
  for (const [g, n] of ga) overlap += Math.min(n, gb.get(g) ?? 0);
  const total = [...ga.values()].reduce((s, n) => s + n, 0) + [...gb.values()].reduce((s, n) => s + n, 0);
  return total ? (2 * overlap) / total : 0;
}

function vpaLocal(vpa: string | null): string | null {
  return vpa ? vpa.split("@")[0].replace(/[^a-z0-9]/g, "") : null;
}

function isOwnAccount(details: Details, description: string, holders: string[]): string | null {
  const text = searchText(details.note, description);
  if (/ (SELF|OWN ACCOUNT|OWN AC|OWN A C|SELF TRANSFER) /.test(text)) return "self";
  const payeeWords = details.payee.split(" ").filter((w) => w.length > 1);
  for (const holder of holders) {
    const holderWords = holder.split(" ").filter((w) => w.length > 1);
    if (payeeWords.length >= 2 && holderWords.length >= 2 && holderWords.every((w) => payeeWords.includes(w))) return holder;
  }
  return null;
}

function result(base: Omit<Categorised, "category" | "type" | "source" | "reason" | "review">, category: Category | null, source: Source | null, reason: string, review: ReviewReason | null = null): Categorised {
  return { ...base, category, type: category ? typeOf(category) : null, source, reason, review };
}

const money = (paise: number) => `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;

export function categoriseAll(
  txns: TxnInput[],
  rules: Rule[],
  histories: LabelHistory[],
  context: CategoriseContext,
): Categorised[] {
  const rulesByKey = new Map(rules.map((r) => [r.payeeKey, r]));
  const rulesByVpa = new Map(rules.filter((r) => r.vpa).map((r) => [r.vpa as string, r]));
  const learned = new Map<string, Category>();
  for (const h of histories) {
    const category = learnedCategory(h);
    if (category) learned.set(h.payeeKey, category);
  }
  const labelled = [...new Map([...rules.map((r) => [r.payeeKey, r.category] as const), ...learned]).entries()];

  const prepared = txns.map((t) => {
    const details = extractDetails(t.description);
    return { t, details, key: payeeKey(details, t.description), direction: (t.debit > 0 ? "debit" : "credit") as "debit" | "credit" };
  });

  // Companies that pay you in two or more different months: almost always salary
  const companyMonths = new Map<string, Set<string>>();
  for (const { t, details, key, direction } of prepared) {
    if (direction === "credit" && details.payee && COMPANY_WORDS.test(details.payee) && ["NEFT", "IMPS", "RTGS", "OTHER"].includes(details.channel)) {
      if (!companyMonths.has(key)) companyMonths.set(key, new Set());
      companyMonths.get(key)!.add(t.date.slice(0, 7));
    }
  }

  return prepared.map(({ t, details, key, direction }) => {
    const base = { id: t.id, date: t.date, direction, amount: t.debit || t.credit, description: t.description, details, payeeKey: key };
    const allowed = new Set<string>(categoriesFor(direction));
    const name = details.payee || details.vpa || "this payee";

    if (t.manualCategory && isCategory(t.manualCategory)) return result(base, t.manualCategory, "manual", "You set this one");

    const rule = rulesByKey.get(key) ?? (details.vpa ? rulesByVpa.get(details.vpa) : undefined);
    if (rule && allowed.has(rule.category)) return result(base, rule.category, "rule", `Your rule for ${name}`);

    const learnt = learned.get(key);
    if (learnt && allowed.has(learnt)) return result(base, learnt, "learned", `You've labelled ${name} as ${learnt} before`);

    const own = isOwnAccount(details, t.description, context.holderNames);
    if (own) return result(base, "Own Account Transfer", "transfer", own === "self" ? "Marked as a transfer to yourself" : `Paid to ${own}, the account holder`);

    const text = searchText(details.payee, details.vpa?.split("@")[0], details.note, details.payee ? "" : t.description);
    const keyword = findKeyword(text, direction);
    if (keyword) return result(base, keyword.entry.category, "keyword", `Matched "${keyword.word}"`);
    if (direction === "credit") {
      const shop = findMerchant(text);
      if (shop && typeOf(shop.entry.category) === "expense" && shop.entry.category !== "Sent to People") {
        return result(base, "Refunds & Cashback", "keyword", `Money back from ${shop.word}`);
      }
    }

    if (details.channel === "ATM" && direction === "debit") return result(base, "Cash Withdrawal", "bank", "Cash taken out at an ATM");
    if (details.channel === "INTEREST" && direction === "credit") return result(base, "Interest", "bank", "Interest paid by the bank");
    if (details.channel === "CHARGE" && direction === "debit") return result(base, "Fees & Charges", "bank", "A bank charge");
    if (details.channel === "CASH" && direction === "credit") {
      return result(base, "Own Account Transfer", "bank", "Cash paid into your account. Change it if this was income");
    }
    if (details.channel === "BILLPAY" && direction === "debit") return result(base, "Bills & Utilities", "bank", "Paid through bill pay");

    if (direction === "credit" && (companyMonths.get(key)?.size ?? 0) >= 2) {
      return result(base, "Salary", "salary", `${name} pays you most months`);
    }

    if (looksLikePerson(details)) {
      return direction === "debit"
        ? result(base, "Sent to People", "person", `${tidyName(details.payee)} looks like a person`, "new-person")
        : result(base, "Other Income", "person", `Money from ${tidyName(details.payee)}, who looks like a person`, "new-person");
    }

    let best: { key: string; category: Category; score: number } | null = null;
    for (const [labelledKey, category] of labelled) {
      if (!allowed.has(category)) continue;
      const score = similarity(key, labelledKey);
      if (score >= 0.85 && (!best || score > best.score)) best = { key: labelledKey, category, score };
    }
    if (best) return result(base, best.category, "similar", `Looks like ${best.key}, which you labelled ${best.category}`, "check");

    const ai = context.aiSuggestions?.get(key);
    if (ai && allowed.has(ai)) return result(base, ai, "ai", "Suggested by Claude", "check");

    return result(base, null, null, "No match yet", "uncategorised");
  });
}

export interface Suggestion {
  category: Category;
  reason: string;
}

export interface ReviewGroup {
  key: string; // payee key + direction
  payee: string;
  vpa: string | null;
  direction: "debit" | "credit";
  review: ReviewReason;
  rows: Categorised[];
  total: number;
  suggestion: Suggestion;
}

/**
 * Same payee, about the same amount, on about the same day, month after month (three or more), and that
 * makes up most of what you paid them. Random payments to a friend don't qualify, nor does something paid
 * every quarter; rent, EMIs and subscriptions do. Only the latest twelve months count, so a rent rise or a
 * SIP step-up a while back doesn't hide the pattern, and the amount is what is paid now.
 */
export function recurring(all: Categorised[]): { day: number; amount: number } | null {
  const index = (m: string) => +m.slice(0, 4) * 12 + +m.slice(5, 7);
  const latest = Math.max(...all.map((r) => index(r.date)));
  const rows = all.filter((r) => latest - index(r.date) < 12);
  if (new Set(rows.map((r) => r.date.slice(0, 7))).size < 3) return null;
  const amounts = rows.map((r) => r.amount).sort((a, b) => a - b);
  const median = amounts[Math.floor(amounts.length / 2)];
  const steady = rows.filter((r) => Math.abs(r.amount - median) <= median * 0.1);
  const steadyMonths = [...new Set(steady.map((r) => r.date.slice(0, 7)))].sort();
  if (steady.length < rows.length * 0.6 || steadyMonths.length < 3) return null;
  const consecutive = steadyMonths.slice(1).filter((m, i) => index(m) - index(steadyMonths[i]) === 1).length;
  if (consecutive < (steadyMonths.length - 1) * 0.6) return null;
  const days = steady.map((r) => +r.date.slice(8, 10)).sort((a, b) => a - b);
  const day = days[Math.floor(days.length / 2)];
  if (days.filter((d) => Math.abs(d - day) <= 4).length < days.length * 0.8) return null;
  return { day, amount: median };
}

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** Groups what needs a look by payee, biggest amounts first, each with a suggestion and the reason for it. */
export function reviewGroups(items: Categorised[]): ReviewGroup[] {
  const settled = items.filter((i) => i.category && !i.review);
  const byVpa = new Map<string, Categorised>();
  for (const s of settled) {
    const local = vpaLocal(s.details.vpa);
    if (local && local.length >= 4 && !byVpa.has(local)) byVpa.set(local, s);
  }
  const settledByKey = new Map<string, Categorised>();
  for (const s of settled) if (!settledByKey.has(s.payeeKey)) settledByKey.set(s.payeeKey, s);

  const groups = new Map<string, Categorised[]>();
  for (const item of items) {
    if (!item.review) continue;
    const key = `${item.payeeKey}|${item.direction}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }

  return [...groups.entries()]
    .map(([key, rows]) => {
      const first = rows[0];
      const repeat = recurring(rows);
      const repeatText = repeat ? `Paid every month around the ${ordinal(repeat.day)}, about ${money(repeat.amount)}.` : "";
      let suggestion: Suggestion;

      if (first.category) {
        const rentLike = first.review === "new-person" && first.direction === "debit" && repeat && repeat.amount >= 5000 * 100;
        const extra = rentLike ? ` ${repeatText} If it's rent, pick Rent & Home.` : "";
        suggestion = { category: first.category, reason: first.reason + "." + extra };
      } else {
        const local = vpaLocal(first.details.vpa);
        const sameId = local ? byVpa.get(local) : undefined;
        let similar: { item: Categorised; score: number } | null = null;
        for (const [k, s] of settledByKey) {
          if (s.direction !== first.direction) continue;
          const score = similarity(first.payeeKey, k);
          if (score >= 0.8 && (!similar || score > similar.score)) similar = { item: s, score };
        }
        if (sameId?.category && sameId.direction === first.direction) {
          suggestion = { category: sameId.category, reason: `Same UPI ID as ${sameId.details.payee || sameId.payeeKey}, which is ${sameId.category}.` };
        } else if (similar?.item.category) {
          suggestion = { category: similar.item.category, reason: `Looks like ${similar.item.payeeKey}, which is ${similar.item.category}.` };
        } else if (repeat) {
          suggestion = first.direction === "debit"
            ? { category: "Bills & Utilities", reason: `${repeatText} Regular payments like this are usually a bill or a subscription.` }
            : { category: "Other Income", reason: repeatText };
        } else {
          suggestion = first.direction === "debit"
            ? { category: "Others", reason: "No pattern found yet. Pick the right category and it will be remembered." }
            : { category: "Other Income", reason: "No pattern found yet." };
        }
      }

      return {
        key,
        payee: first.details.payee || first.details.vpa || first.payeeKey,
        vpa: first.details.vpa,
        direction: first.direction,
        review: first.review as ReviewReason,
        rows,
        total: rows.reduce((s, r) => s + r.amount, 0),
        suggestion,
      };
    })
    .sort((a, b) => b.total - a.total);
}
