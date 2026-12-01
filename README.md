# Personal Finance Dashboard

My salary comes in on the 1st and by the end of the month I can't say where it went. Most of it leaves through UPI, a few hundred rupees at a time, and the bank statement is a wall of lines like `UPI/DR/400045945568/SWIGGY/YESB/swiggy@okaxis/Payment`. So I built this. You drop in your bank statements and it tells you what you spent last month, on what, and how that compares with the year before.

It runs entirely in the browser. The statement is read on your own machine and nothing is uploaded anywhere. There's no server and no sign-up.

![The dashboard, with the four demo statements loaded](docs/dashboard.png)

## What it does

- Reads statements from any bank as PDF (password protected ones too), CSV or Excel, several at a time. It finds the header row, works out which column is which and checks every running balance, so you know the import is right before you trust a number from it. Overlapping statements are fine, rows you already have are skipped.
- Tags every transaction, not only UPI: card payments, NEFT and IMPS, auto-debits for SIPs and EMIs, cheques, bill pay, cash deposits, ATM withdrawals, interest and bank charges. It pulls out the payee and puts each one in a category. Your own rules come first, then a map of Indian merchants, then patterns like salary, people you pay and transfers between your own accounts.
- Anything it can't place goes to a Review list with a suggestion and the reason for it. Pick a category once and it's remembered for that payee, in this upload and the next one.
- The dashboard puts six figures across the top: spent, income, invested, savings rate, budget used and how far over budget you went. Step back a month at a time with the arrows.
- Under that, a few plain notes about the month: a category well above or below its usual level, a new regular payment, the biggest payment, and a nudge when a SIP has stayed the same for a year.
- Coming up lists the rent, EMIs, SIPs, bills and subscriptions due in the next 30 days, worked out from the day each one usually goes out.
- Spending pace draws the month's running total day by day against last month, so you can see early if you're heading over.
- Money in the bank adds up the closing balance of every account you've imported, month by month.
- The monthly charts show last year's same month as a faded bar behind this year's.
- Tap any category to open it: month by month, its top payees and its biggest payments.
- Trends shows spending month by month with a budget line, fixed against discretionary spending, and each category this year against last year.
- Payees shows where most of the money goes, what you send to people and what you pay every month.
- Goals: set a target and a date, and it shows how much you've put by since you started and what it needs each month from here.
- Year in review puts a whole year on one page, with a summary you can copy.
- On a phone the menu moves to a bar at the bottom. Dark mode follows the device.

<p>
  <img src="docs/category.png" alt="A category page: Shopping month by month, with last year's same month faded behind" width="68%">
  <img src="docs/phone.png" alt="The dashboard on a phone, in dark mode" width="28%">
</p>

## Privacy

Everything is kept in the browser's IndexedDB. Settings has a backup download and a button to delete it all. Real statements can't end up in this repo by accident, because .gitignore blocks PDF, CSV and Excel files everywhere except the made-up samples.

AI is optional. If you add your own API key for an AI model in Settings, the app can ask it to suggest categories for the payees it couldn't place. Only those payee names are sent (no amounts, dates, UPI IDs or account details) and the Review page shows the exact list before anything goes. The key stays in your browser.

## Try it

It's live at https://personal-finance-dashboard-lime.vercel.app. Open Import and load the demo statements to see it with data.

The Import page has demo statements from four made-up banks, to load in one click or download and look at: Saffron (CSV), Monsoon (Excel, newest first), Peacock (CSV with a Dr/Cr column and wrapped descriptions) and Lotus (a PDF, password `lotus2024`). Each one is two years of a made-up account, written by a seeded script, so every figure can be checked against the source.

```
npm install
npm run dev
```

Then open http://localhost:3000.

## How it's built

Next.js as a static export, so it runs on any static host. TypeScript and Tailwind, pdf.js for PDFs, Papa Parse and SheetJS for CSV and Excel, and Dexie for IndexedDB. The charts are plain SVG and HTML.

Things that caught me out along the way:

- Banks cut long UPI IDs at the column edge, often mid-word. Joining the next line with a space broke the ID (`sunita .verma@okdemo`) and joining without one glued real words together. The reader now works out whether a statement wraps at a fixed width and joins the lines to match.
- Excel dates read as JavaScript dates moved by a day in some timezones. The reader keeps Excel's day number and turns it into a date with plain arithmetic, so the transaction date you see is the one in the file. The tests run in timezones from UTC-10 to UTC+14.
- In a PDF, a short "Debit" header sitting over wide right-aligned amounts put numbers in the wrong column. Columns are now found from the empty strip of page that runs down between them, not from the header text alone.
- The keyword CHARGE matched RECHARGE, so every Airtel top-up showed up as a bank fee. Brand words now only match at the start of a word.
- A SIP that went up from 5,000 to 7,500 a year ago stopped counting as a regular payment, because only half its payments matched the usual amount. Regular payments are now judged on the last 12 months, so a step-up or a rent rise doesn't hide them.

## Tests

`npm test` runs about 190 tests. The main ones read each sample back and compare every row, total and balance with what the generator wrote, and check that your labels survive a re-upload. GitHub Actions runs the tests, lint and build on every push.

## Limits

- Scanned PDFs (pictures of pages, with no text in them) can't be read.
- Some banks print the amount halfway down a description that runs over several lines. Those PDFs may need the manual column picker.
- On the samples about 98% of payments land in the right category before any labels, partly because the merchant map knows the brands they use. Real statements send more small local shops to Review.
