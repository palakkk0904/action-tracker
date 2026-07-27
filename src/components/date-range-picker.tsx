"use client";

import { useState } from "react";
import {
  format,
  parseISO,
  addMonths,
  subMonths,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameDay,
  isSameMonth,
  isWithinInterval,
  isBefore,
} from "date-fns";
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Portal } from "@/components/ui/portal";
import { cn } from "@/lib/utils";

interface Props {
  from: string | null;
  to: string | null;
  /** Both values are "yyyy-MM-dd" or null. */
  onChange: (from: string | null, to: string | null) => void;
}

const ISO = "yyyy-MM-dd";
const parse = (s: string | null) => (s ? parseISO(s) : null);
const pretty = (s: string | null) => (s ? format(parseISO(s), "dd MMM yyyy") : null);

export function DateRangePicker({ from, to, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState<Date>(parse(from) ?? parse(to) ?? new Date());

  const fromD = parse(from);
  const toD = parse(to);

  function pickDay(day: Date) {
    const iso = format(day, ISO);
    // No start yet, or a complete range already exists -> begin a new range.
    if (!fromD || (fromD && toD)) {
      onChange(iso, null);
      return;
    }
    // We have a start but no end.
    if (isBefore(day, fromD)) {
      onChange(iso, from); // clicked earlier than start -> swap
    } else {
      onChange(from, iso);
    }
  }

  const label =
    fromD && toD
      ? `${pretty(from)} – ${pretty(to)}`
      : fromD
      ? `From ${pretty(from)} · pick end`
      : "Due date range";

  // Calendar grid for the visible month (padded to full weeks).
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month)),
    end: endOfWeek(endOfMonth(month)),
  });

  function inRange(day: Date) {
    if (fromD && toD) return isWithinInterval(day, { start: fromD, end: toD });
    return false;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-10 w-full items-center gap-2 rounded-md border border-input bg-card px-3 text-left text-sm",
          "hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          !fromD && "text-muted-foreground"
        )}
      >
        <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex-1 truncate">{label}</span>
        {(fromD || toD) && (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null, null);
            }}
            className="rounded p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"
            aria-label="Clear dates"
          >
            <X className="size-3.5" />
          </span>
        )}
      </button>

      {open && (
        <>
          {/* click-away backdrop — portalled so it covers the window, not just
              the (transformed) page wrapper it would otherwise be sized to */}
          <Portal>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden />
          </Portal>
          <div className="absolute z-50 mt-2 w-72 rounded-xl border bg-card p-3 shadow-xl">
            {/* month header */}
            <div className="mb-2 flex items-center justify-between">
              <button type="button" onClick={() => setMonth((m) => subMonths(m, 1))} className="rounded-md p-1.5 hover:bg-muted" aria-label="Previous month">
                <ChevronLeft className="size-4" />
              </button>
              <span className="text-sm font-semibold">{format(month, "MMMM yyyy")}</span>
              <button type="button" onClick={() => setMonth((m) => addMonths(m, 1))} className="rounded-md p-1.5 hover:bg-muted" aria-label="Next month">
                <ChevronRight className="size-4" />
              </button>
            </div>

            {/* weekday row */}
            <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-medium text-muted-foreground">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
                <span key={d} className="py-1">{d}</span>
              ))}
            </div>

            {/* day grid */}
            <div className="grid grid-cols-7 gap-y-0.5">
              {days.map((day) => {
                const isStart = fromD && isSameDay(day, fromD);
                const isEnd = toD && isSameDay(day, toD);
                const selected = isStart || isEnd;
                const between = inRange(day) && !selected;
                const muted = !isSameMonth(day, month);
                return (
                  <button
                    key={day.toISOString()}
                    type="button"
                    onClick={() => pickDay(day)}
                    className={cn(
                      "mx-auto flex h-8 w-8 items-center justify-center rounded-md text-sm transition-colors",
                      muted && "text-muted-foreground/40",
                      between && "bg-accent/40",
                      selected ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted"
                    )}
                  >
                    {format(day, "d")}
                  </button>
                );
              })}
            </div>

            {/* footer */}
            <div className="mt-3 flex items-center justify-between border-t pt-2">
              <button
                type="button"
                onClick={() => onChange(null, null)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                Done
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
