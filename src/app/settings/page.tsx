import Settings from "@/components/Settings";

export const metadata = { title: "Settings · Personal Finance Dashboard" };

export default function SettingsPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
      <Settings />
    </main>
  );
}
