import Budgets from "@/components/Budgets";

export const metadata = { title: "Budgets · Personal Finance Dashboard" };

export default function BudgetsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Budgets</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">One monthly amount per category. The same budget applies to every month; change it any time.</p>
      <Budgets />
    </main>
  );
}
