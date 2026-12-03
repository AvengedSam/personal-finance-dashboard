import TransactionsTable from "@/components/TransactionsTable";

export const metadata = { title: "Transactions · Personal Finance Dashboard" };

export default function TransactionsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="mb-6 text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Transactions</h1>
      <TransactionsTable />
    </main>
  );
}
