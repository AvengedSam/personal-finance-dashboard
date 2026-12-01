// The sample statements served from public/samples. Kept separate from layouts.ts so the page
// doesn't ship the generator code to the browser.
export const SAMPLE_FILES = [
  { bank: "Saffron Bank", format: "CSV", fileName: "saffron-bank-statement.csv", description: "Separate withdrawal and deposit columns, oldest first" },
  { bank: "Monsoon Bank", format: "Excel", fileName: "monsoon-bank-statement.xlsx", description: "Newest first, title rows above the header" },
  { bank: "Peacock Bank", format: "CSV", fileName: "peacock-bank-statement.csv", description: "One amount column with Dr/Cr, wrapped descriptions" },
  { bank: "Lotus Bank", format: "PDF", fileName: "lotus-bank-statement.pdf", description: "Password-protected PDF over several pages", password: "lotus2024" },
] as const satisfies readonly { bank: string; format: string; fileName: string; description: string; password?: string }[];
