import ReviewList from "@/components/ReviewList";

export const metadata = { title: "Review · Personal Finance Dashboard" };

export default function ReviewPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      <h1 className="text-[2rem] font-bold leading-tight tracking-[-0.022em] text-slate-900 sm:text-[2.125rem]">Review</h1>
      <p className="mt-1 mb-8 max-w-2xl text-slate-600">
        Payments the app couldn&apos;t place, or wants you to confirm. Pick a category once and, with &quot;Remember for this payee&quot;
        ticked, it applies to every payment to them, including future uploads.
      </p>
      <ReviewList />
    </main>
  );
}
