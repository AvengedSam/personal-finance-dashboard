import Payees from "@/components/Payees";

export const metadata = { title: "Payees · Personal Finance Dashboard" };

export default function PayeesPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Payees</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Who your money goes to: the places you spend most, the people you send money to, and what you pay every month.</p>
      <Payees />
    </main>
  );
}
