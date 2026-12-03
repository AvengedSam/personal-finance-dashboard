import YearReview from "@/components/YearReview";

export const metadata = { title: "Year in review · Personal Finance Dashboard" };

export default function YearPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="mb-6 text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Year in review</h1>
      <YearReview />
    </main>
  );
}
