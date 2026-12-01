// Writes the synthetic sample statements to public/samples, where the app's "Try a made-up one" buttons load them.
// Run: npm run samples
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SAMPLE_LAYOUTS, renderSample, transactionsFor } from "../src/lib/samples/layouts";

async function main() {
  const dir = join(process.cwd(), "public", "samples");
  mkdirSync(dir, { recursive: true });
  for (const layout of SAMPLE_LAYOUTS) {
    const bytes = await renderSample(layout);
    writeFileSync(join(dir, layout.fileName), bytes);
    const txns = transactionsFor(layout);
    console.log(`${layout.fileName}: ${txns.length} transactions, ${(bytes.length / 1024).toFixed(0)} KB`);
  }
}

void main();
