"use client";

// The frame around every page: a sidebar on wide screens, a top bar with a menu button on phones.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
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

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={ICONS[name]} />
    </svg>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { groups } = useSpendData();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, "")));
  return (
    <ul className="space-y-1">
      {LINKS.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            onClick={onNavigate}
            aria-current={isActive(link.href) ? "page" : undefined}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
              isActive(link.href) ? "bg-white/15 font-medium text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Icon name={link.icon} />
            <span className="flex-1">{link.label}</span>
            {link.label === "Review" && groups.length > 0 && (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-xs font-semibold text-slate-950">{groups.length}</span>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-white">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-teal-400 to-emerald-300 text-sm font-bold text-[#0c3b3a]">₹</span>
      <span className="text-[15px] font-semibold leading-tight">Personal Finance</span>
    </Link>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden bg-sidebar lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:px-4 lg:py-6">
        <div className="px-2"><Brand /></div>
        <nav aria-label="Main" className="mt-8 flex-1">
          <NavLinks />
        </nav>
        <p className="px-2 text-xs leading-relaxed text-white/50">Your statements are read in this browser. Nothing is uploaded.</p>
      </aside>

      <div className="min-w-0 flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0">
        <header className="sticky top-0 z-20 bg-sidebar px-4 py-3 lg:hidden">
          <Brand />
        </header>
        {children}
      </div>

      <BottomBar open={open} setOpen={setOpen} />
    </div>
  );
}

// Phones and tablets get a Material 3 style navigation bar: the four places you go most, plus More.
const PRIMARY = ["/", "/trends/", "/review/", "/transactions/"];

function BottomBar({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const pathname = usePathname();
  const { groups } = useSpendData();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href.replace(/\/$/, "")));
  const primary = LINKS.filter((l) => PRIMARY.includes(l.href));
  const more = LINKS.filter((l) => !PRIMARY.includes(l.href));
  const moreActive = more.some((l) => isActive(l.href));

  const item = (active: boolean) =>
    `flex min-w-0 flex-1 flex-col items-center gap-1 pt-2 pb-1.5 text-[11px] ${active ? "font-semibold text-white" : "text-white/70"}`;
  const pill = (active: boolean) => `relative grid h-8 w-14 place-items-center rounded-full transition-colors ${active ? "bg-teal-400/25 text-white" : ""}`;

  return (
    <>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={() => setOpen(false)}>
          <nav
            aria-label="More pages"
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-sidebar px-4 pt-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/30" aria-hidden />
            <ul className="grid grid-cols-2 gap-2">
              {more.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    onClick={() => setOpen(false)}
                    className={`flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm ${isActive(link.href) ? "bg-white/15 font-medium text-white" : "bg-white/5 text-white/85"}`}
                  >
                    <Icon name={link.icon} />
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      )}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 flex bg-sidebar pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.15)] lg:hidden">
        {primary.map((link) => (
          <Link key={link.href} href={link.href} onClick={() => setOpen(false)} aria-current={isActive(link.href) ? "page" : undefined} className={item(isActive(link.href))}>
            <span className={pill(isActive(link.href))}>
              <Icon name={link.icon} />
              {link.label === "Review" && groups.length > 0 && (
                <span className="absolute -top-1 right-1.5 rounded-full bg-amber-400 px-1.5 text-[10px] font-semibold leading-4 text-slate-950">{groups.length}</span>
              )}
            </span>
            <span className="truncate">{link.label}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className={item(open || moreActive)}>
          <span className={pill(open || moreActive)}>
            <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden><circle cx="5" cy="12" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="19" cy="12" r="1.8" /></svg>
          </span>
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
