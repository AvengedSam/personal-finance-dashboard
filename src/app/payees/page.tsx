import Payees from "@/components/Payees";

export const metadata = { title: "Payees · Personal Finance Dashboard" };

export default function PayeesPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Payees</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Who your money goes to: the places you spend most, the people you send money to, and what you pay every month.</p>
      <Payees />
    </main>
  );
}
