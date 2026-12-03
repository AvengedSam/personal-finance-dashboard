"use client";

// The frame around every page: a translucent sidebar on wide screens; on
// phones and tablets a tab bar at the bottom with a "More" sheet, and a compact title bar that fades in
// once the page's large title scrolls away.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { clearDemoData } from "@/lib/samples/demo";
import { getDb } from "@/lib/store/db";
import { setDemoOff } from "./demoLoader";
import { useSpendData } from "./SpendData";

const ICONS: Record<string, string> = {
  home: "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
  trends: "M4 19V9m6 10V5m6 14v-7m4 7H2",
  payees: "M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Zm-12 9a8 8 0 0 1 16 0",
  budgets: "M12 3a9 9 0 1 0 9 9h-9z M14 2.5V10h7.5A8 8 0 0 0 14 2.5z",
  review: "M4 4h16v12H8l-4 4z M8 9h8 M8 12h5",
  transactions: "M4 6h16M4 12h16M4 18h10",
  import: "M12 3v12m0 0-4-4m4 4 4-4M4 17v3h16v-3",
  goals: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z M12 12h.01",
  year: "M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z",
  settings: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z M19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4.9a7.6 7.6 0 0 0-1.7-1L15 3.5h-4l-.4 2.4a7.6 7.6 0 0 0-1.7 1l-2.4-.9-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-.9a7.6 7.6 0 0 0 1.7 1l.4 2.4h4l.4-2.4a7.6 7.6 0 0 0 1.7-1l2.4.9 2-3.4z",
  more: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z M8 12h.01 M12 12h.01 M16 12h.01",
};

const LINKS = [
  { href: "/", label: "Dashboard", icon: "home" },
  { href: "/trends/", label: "Trends", icon: "trends" },
  { href: "/payees/", label: "Payees", icon: "payees" },
  { href: "/budgets/", label: "Budgets", icon: "budgets" },
  { href: "/goals/", label: "Goals", icon: "goals" },
  { href: "/year/", label: "Year in review", icon: "year" },
  { href: "/review/", label: "Review", icon: "review" },
  { href: "/transactions/", label: "Transactions", icon: "transactions" },
  { href: "/import/", label: "Import", icon: "import" },
  { href: "/settings/", label: "Settings", icon: "settings" },
];

function Icon({ name, className = "h-[18px] w-[18px]", strokeWidth = 1.8 }: { name: string; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

function useIsActive() {
  const pathname = usePathname();
  return (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, "")));
}

/** The sidebar: tinted icons, the current page on a soft teal wash, and the review count in plain grey. */
function NavLinks() {
  const isActive = useIsActive();
  const { groups } = useSpendData();
  return (
    <ul className="space-y-0.5">
      {LINKS.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            aria-current={isActive(link.href) ? "page" : undefined}
            className={`flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-sm transition-colors ${
              isActive(link.href) ? "bg-teal-50 font-semibold text-teal-900" : "text-slate-800 hover:bg-slate-900/[0.04]"
            }`}
          >
            <span className="text-tint"><Icon name={link.icon} /></span>
            <span className="flex-1">{link.label}</span>
            {link.label === "Review" && groups.length > 0 && (
              <span className="text-[13px] tabular-nums text-slate-500" aria-label={`${groups.length} to review`}>{groups.length}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5">
      <span className="grid h-7 w-7 place-items-center rounded-[7px] bg-gradient-to-br from-[#2dd4bf] to-[#6ee7b7] text-[13px] font-bold text-[#0c3b3a] shadow-sm">₹</span>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">Personal Finance</span>
    </Link>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { demo } = useSpendData();
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden border-r border-separator bg-sidebar backdrop-blur-xl lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:px-3 lg:py-5">
        <div className="px-2.5"><Brand /></div>
        <nav aria-label="Main" className="mt-6 flex-1">
          <NavLinks />
        </nav>
        <p className="px-2.5 text-xs leading-relaxed text-slate-500">Your statements are read in this browser. Nothing is uploaded.</p>
      </aside>

      <div className="min-w-0 flex-1 pt-[env(safe-area-inset-top)] pb-[calc(3.5rem+env(safe-area-inset-bottom))] lg:pt-0 lg:pb-0">
        <CompactTitle />
        {/*
          The top row scrolls away with the page. Phones: the logo, with the demo note on its own line under it.
          Tablets: the logo on the left and the demo note on the right. Desktops have the logo in the sidebar,
          so the row only shows for the demo note, kept on the right.
        */}
        <header className={`flex flex-wrap items-center gap-x-4 px-4 sm:px-6 lg:px-10 ${demo ? "border-b border-separator" : "lg:hidden"}`}>
          <div className="pt-3 pb-2 sm:py-2.5 lg:hidden">
            <Brand />
          </div>
          {demo && <DemoBanner />}
        </header>
        {children}
      </div>

      <TabBar open={open} setOpen={setOpen} />
    </div>
  );
}

/** The page's title, small and centred in a translucent bar, once its large title has scrolled away. */
function CompactTitle() {
  const pathname = usePathname();
  const [title, setTitle] = useState<string | null>(null);
  useEffect(() => {
    const update = () => {
      const heading = document.querySelector("main h1");
      setTitle(heading && heading.getBoundingClientRect().bottom < 4 ? heading.textContent : null);
    };
    const frame = requestAnimationFrame(update);
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, [pathname]);
  return (
    <div
      aria-hidden
      className={`fixed inset-x-0 top-0 z-20 border-b border-separator bg-bar pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 transition-opacity duration-200 lg:hidden ${title ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      <p className="truncate px-12 py-2.5 text-center text-[15px] font-semibold text-slate-900">{title}</p>
    </div>
  );
}

// Shown while everything saved is the made-up demo data, so nobody mistakes it for their own.
function DemoBanner() {
  const pathname = usePathname();
  return (
    <div className="w-full pb-1.5 text-xs leading-5 text-slate-500 sm:ml-auto sm:w-auto sm:pb-0 lg:py-1.5">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-tint" aria-hidden />
          Demo data
        </span>
        {pathname !== "/import/" && (
          <Link href="/import/" className="font-medium text-teal-700 hover:underline">Import your own</Link>
        )}
        <button
          type="button"
          aria-label="Clear demo data"
          onClick={async () => {
            await clearDemoData(getDb());
            setDemoOff(true);
          }}
          className="font-medium text-teal-700 hover:underline"
        >
          Clear
        </button>
      </p>
    </div>
  );
}

// Phones and tablets get a translucent tab bar: the four places you go most, plus More for the rest in a
// sheet. The current tab sits on a small teal pill.
const PRIMARY = ["/", "/trends/", "/review/", "/transactions/"];

function TabBar({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const isActive = useIsActive();
  const { groups } = useSpendData();
  const primary = LINKS.filter((l) => PRIMARY.includes(l.href));
  const more = LINKS.filter((l) => !PRIMARY.includes(l.href));
  const moreActive = more.some((l) => isActive(l.href));

  const item = (active: boolean) =>
    `flex min-w-0 flex-1 flex-col items-center gap-0.5 pt-1.5 pb-1 text-[11px] ${active ? "font-semibold text-tint" : "font-medium text-slate-500"}`;
  const pill = (active: boolean) => `relative grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-teal-50" : ""}`;

  return (
    <>
      {open && (
        <div className="anim-backdrop fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-label="More pages"
            onClick={(e) => e.stopPropagation()}
            className="anim-sheet absolute inset-x-0 bottom-0 rounded-t-3xl bg-background px-4 pt-2 pb-[calc(4.75rem+env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto h-[5px] w-9 rounded-full bg-slate-300" aria-hidden />
            <div className="mt-3 mb-3 flex items-center justify-between">
              <h2 className="text-xl font-bold tracking-tight text-slate-900">More</h2>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-[30px] w-[30px] place-items-center rounded-full bg-slate-900/[0.07] text-slate-500">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </div>
            <nav aria-label="More pages">
              <ul className="grid grid-cols-2 gap-2.5">
                {more.map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive(link.href) ? "page" : undefined}
                      className={`flex flex-col gap-2.5 rounded-2xl p-3.5 shadow-card transition-transform active:scale-[0.98] ${isActive(link.href) ? "bg-teal-50 ring-1 ring-teal-600/30" : "bg-surface"}`}
                    >
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-teal-50 text-tint">
                        <Icon name={link.icon} className="h-[18px] w-[18px]" strokeWidth={2} />
                      </span>
                      <span className={`text-[15px] text-slate-900 ${isActive(link.href) ? "font-semibold" : "font-medium"}`}>{link.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </div>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex border-t border-separator bg-bar pb-[env(safe-area-inset-bottom)] backdrop-blur-xl backdrop-saturate-150 lg:hidden">
        {primary.map((link) => (
          <Link key={link.href} href={link.href} onClick={() => setOpen(false)} aria-current={isActive(link.href) ? "page" : undefined} className={item(isActive(link.href))}>
            <span className={pill(isActive(link.href))}>
              <Icon name={link.icon} className="h-[22px] w-[22px]" strokeWidth={isActive(link.href) ? 2.1 : 1.7} />
              {link.label === "Review" && groups.length > 0 && (
                <span className="absolute -top-1.5 right-0 min-w-[18px] rounded-full bg-[#e11d48] px-1 text-center text-[11px] font-semibold leading-[18px] text-white ring-2 ring-surface" aria-label={`${groups.length} to review`}>
                  {groups.length}
                </span>
              )}
            </span>
            <span className="truncate">{link.label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={item(open || moreActive)}>
          <span className={pill(open || moreActive)}>
            <Icon name="more" className="h-[22px] w-[22px]" strokeWidth={open || moreActive ? 2.1 : 1.7} />
          </span>
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
