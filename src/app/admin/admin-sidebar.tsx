"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

function IconDashboard() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="2.5" y="2.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="11" y="2.5" width="6.5" height="6.5" rx="1.5" />
      <rect x="2.5" y="11" width="6.5" height="6.5" rx="1.5" />
      <rect x="11" y="11" width="6.5" height="6.5" rx="1.5" />
    </svg>
  );
}
function IconUsers() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="7.5" cy="6" r="3" />
      <path d="M1.5 17c0-3.3 2.7-6 6-6s6 2.7 6 6" strokeLinecap="round" />
      <path d="M13.5 4.5c1.7 0 3 1.3 3 3s-1.3 3-3 3" strokeLinecap="round" />
      <path d="M17.5 17c0-2.8-1.8-5.1-4.5-5.7" strokeLinecap="round" />
    </svg>
  );
}
function IconMenu() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M3 5h14M3 10h14M3 15h14" strokeLinecap="round" />
    </svg>
  );
}
function IconClose() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 5l10 10M15 5L5 15" strokeLinecap="round" />
    </svg>
  );
}
function IconArrowLeft() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M12 4L6 10l6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconLeads() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
      <path d="M3 5.5l7 5.5 7-5.5" strokeLinecap="round" />
    </svg>
  );
}

function IconPartners() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3 8.5h14v8.5H3z" />
      <path d="M2 5.5h16v3H2zM10 5.5V17M10 5.5C8 2.5 5 3.5 6.5 5.5M10 5.5c2-3 5-2 3.5 0" strokeLinecap="round" />
    </svg>
  );
}
function IconShop() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M3.5 7h13l-1 10h-11z" />
      <path d="M7 7V5.5a3 3 0 0 1 6 0V7" strokeLinecap="round" />
    </svg>
  );
}
function IconSupport() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
      <circle cx="10" cy="10" r="7.5" />
      <path d="M10 6v4.5M10 13.5h.01" />
    </svg>
  );
}

const NAV = [
  { href: "/admin", label: "Dashboard", icon: <IconDashboard /> },
  { href: "/admin/users", label: "Users", icon: <IconUsers /> },
  { href: "/admin/support", label: "Support", icon: <IconSupport /> },
  { href: "/admin/leads", label: "Leads", icon: <IconLeads /> },
  { href: "/admin/partners", label: "Partners", icon: <IconPartners /> },
  { href: "/admin/shop", label: "Shop", icon: <IconShop /> },
];

/** Strip a leading /en or /bs so route matching works regardless of locale prefix. */
function stripLocale(pathname: string): string {
  const m = pathname.match(/^\/(en|bs)(\/.*)?$/);
  return m ? m[2] ?? "/" : pathname;
}

/** Detect the active locale from the pathname (defaults to "en"). */
function detectLocale(pathname: string): string {
  const m = pathname.match(/^\/(en|bs)(\/|$)/);
  return m ? m[1] : "en";
}

function NavLinks({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const cleanPath = stripLocale(pathname);
  const locale = detectLocale(pathname);
  const lp = (href: string) => `/${locale}${href}`;

  return (
    <>
      <nav className="flex-1 space-y-0.5 p-2.5 pt-3">
        {NAV.map((item) => {
          const active =
            item.href === "/admin"
              ? cleanPath === "/admin"
              : cleanPath.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={lp(item.href)}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-10 items-center gap-2.5 rounded-[var(--radius-inner)] px-3 text-sm font-medium transition-colors duration-[var(--dur-micro)] ${
                active
                  ? "bg-paper-2 font-semibold text-ink shadow-[inset_3px_0_0_var(--color-accent)]"
                  : "text-ink-2 hover:bg-paper-2 hover:text-ink"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-rule p-2.5">
        <Link
          href={lp("/dashboard")}
          onClick={onNavigate}
          className="flex items-center gap-2.5 rounded-[var(--radius-inner)] px-3 py-2.5 text-sm text-muted transition-colors hover:bg-paper-2 hover:text-ink"
        >
          <IconArrowLeft />
          Back to dashboard
        </Link>
      </div>
    </>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="font-display text-xl font-semibold text-ink">Confetti</span>
      <span className="chip chip-accent">
        Admin
      </span>
    </div>
  );
}

export function AdminSidebar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-56 shrink-0 flex-col border-r border-rule bg-paper">
        <div className="border-b border-rule px-5 py-4">
          <Brand />
        </div>
        <NavLinks pathname={pathname} />
      </aside>

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 flex items-center justify-between border-b border-rule bg-card px-4 py-3 lg:hidden">
        <Brand />
        <button
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-inner)] p-1.5 text-muted hover:bg-paper-2 hover:text-ink"
          aria-label="Open menu"
        >
          <IconMenu />
        </button>
      </div>

      {/* Mobile drawer overlay */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-[var(--backdrop)]"
            onClick={() => setOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 flex w-64 flex-col border-r border-rule bg-paper">
            <div className="flex items-center justify-between border-b border-rule px-5 py-4">
              <Brand />
              <button
                onClick={() => setOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-inner)] p-1.5 text-muted hover:bg-paper-2"
                aria-label="Close menu"
              >
                <IconClose />
              </button>
            </div>
            <NavLinks pathname={pathname} onNavigate={() => setOpen(false)} />
          </aside>
        </div>
      )}
    </>
  );
}
