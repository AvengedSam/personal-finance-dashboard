import ImportCenter from "@/components/ImportCenter";

export const metadata = { title: "Import · Personal Finance Dashboard" };

export default function ImportPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Import statements</h1>
      <p className="mt-1 mb-6 max-w-2xl text-slate-600">Add one statement or a whole year of them. Each file is checked before anything is saved, and rows you already have are skipped.</p>
      <ImportCenter />
    </main>
  );
}
