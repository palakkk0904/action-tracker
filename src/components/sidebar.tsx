"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  LayoutDashboard,
  CalendarDays,
  ListChecks,
  Ban,
  PlusCircle,
} from "lucide-react";

const NAV = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/meetings", label: "Meetings", icon: CalendarDays },
  { href: "/actions", label: "Action Tracker", icon: ListChecks },
  { href: "/blockers", label: "Blockers", icon: Ban },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col bg-ink text-ink-foreground md:flex">
      <div className="flex items-center gap-2.5 px-6 py-6">
        <div className="grid size-9 place-items-center rounded-lg bg-accent font-display text-lg font-semibold text-accent-foreground">
          A
        </div>
        <div className="leading-tight">
          <p className="font-display text-base font-semibold text-white">ActionTrace</p>
          <p className="text-[11px] text-ink-foreground/60">Meeting → Action tracker</p>
        </div>
      </div>

      <Link
        href="/add-meeting"
        className="mx-4 mb-4 flex items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-medium text-accent-foreground transition-colors hover:bg-accent/90"
      >
        <PlusCircle className="size-4" /> Add meeting notes
      </Link>

      <nav className="flex flex-1 flex-col gap-1 px-3">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active
                  ? "bg-white/10 text-white"
                  : "text-ink-foreground/70 hover:bg-white/5 hover:text-white"
              )}
            >
              <Icon className="size-4" />
              {label}
            </Link>
          );
        })}
      </nav>

      <p className="px-6 py-5 text-[11px] text-ink-foreground/40">
        Shared workspace · EN / हिंदी / Hinglish
      </p>
    </aside>
  );
}

// Mobile top bar with quick nav
export function MobileNav() {
  const pathname = usePathname();
  return (
    <div className="sticky top-0 z-20 flex items-center gap-1 overflow-x-auto border-b bg-ink px-3 py-2 text-ink-foreground scrollbar-thin md:hidden">
      {NAV.concat([{ href: "/add-meeting", label: "Add", icon: PlusCircle }]).map(({ href, label, icon: Icon }) => {
        const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium",
              active ? "bg-white/15 text-white" : "text-ink-foreground/70"
            )}
          >
            <Icon className="size-3.5" /> {label}
          </Link>
        );
      })}
    </div>
  );
}
