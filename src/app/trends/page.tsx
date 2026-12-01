import Trends from "@/components/Trends";

export const metadata = { title: "Trends · Personal Finance Dashboard" };

export default function TrendsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Trends</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Spending month by month, against your budget, and how each category compares with the year before.</p>
      <Trends />
    </main>
  );
}
