import GoalsView from "@/components/GoalsView";

export const metadata = { title: "Goals · Personal Finance Dashboard" };

export default function GoalsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Savings goals</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Set a target and a date. Each goal shows how much you&apos;ve put by and what it needs each month from here.</p>
      <GoalsView />
    </main>
  );
}
