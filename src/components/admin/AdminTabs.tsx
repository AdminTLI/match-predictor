"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  { href: "/admin/ops", label: "Ops" },
  { href: "/admin/performance", label: "Performance" },
  { href: "/admin/availability", label: "Availability" },
] as const;

export function AdminTabs() {
  const pathname = usePathname();

  return (
    <nav
      className="flex flex-wrap gap-x-5 gap-y-2 border-b border-glass-border/70 pb-3"
      aria-label="Admin sections"
    >
      {TABS.map((tab) => {
        const active =
          pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={
              active
                ? "text-sm font-semibold text-foreground"
                : "text-sm font-semibold text-slate-500 transition hover:text-foreground dark:text-slate-400"
            }
            aria-current={active ? "page" : undefined}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
