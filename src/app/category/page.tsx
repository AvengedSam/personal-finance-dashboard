import { Suspense } from "react";
import CategoryView from "@/components/CategoryView";
import { DashboardSkeleton } from "@/components/Motion";

export const metadata = { title: "Category · Personal Finance Dashboard" };

export default function CategoryPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10">
      {/* The category comes from the address (?name=...), which is only known in the browser */}
      <Suspense fallback={<DashboardSkeleton />}>
        <CategoryView />
      </Suspense>
    </main>
  );
}
