import ImportCenter from "@/components/ImportCenter";

export const metadata = { title: "Import · Personal Finance Dashboard" };

export default function ImportPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Import statements</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Add one statement or a whole year of them. Each file is checked before anything is saved, and rows you already have are skipped.</p>
      <ImportCenter />
    </main>
  );
}
