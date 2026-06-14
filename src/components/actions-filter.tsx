"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/select";
import { DateRangePicker } from "@/components/date-range-picker";
import { cn, formatDate } from "@/lib/utils";
import { STATUSES, CATEGORIES } from "@/lib/types";
import { Users, CalendarDays, X } from "lucide-react";

const STATUS_QUICK = [
  { key: "", label: "All" },
  { key: "open", label: "Open" },
  { key: "in-progress", label: "In Progress" },
  { key: "blocked", label: "Blocked" },
  { key: "completed", label: "Completed" },
  { key: "overdue", label: "Overdue" },
];

const MEETING_TYPE_QUICK = [
  { value: "", label: "All meetings" },
  { value: "All Hands", label: "All Hands  (Mon)" },
  { value: "Delivery Update", label: "Delivery Update  (Tue & Thu)" },
];

interface MeetingOption {
  id: string;
  title: string;
  meeting_date: string;
  meeting_type: string;
}

interface SelectedMeeting {
  title: string;
  meeting_date: string;
  attendees: string[];
}

interface Props {
  owners: string[];
  projects: string[];
  meetings: MeetingOption[];
  selectedMeeting: SelectedMeeting | null;
}

export function ActionsFilter({ owners, projects, meetings, selectedMeeting }: Props) {
  const router = useRouter();
  const params = useSearchParams();
  const view = params.get("view") ?? "";
  const meetingType = params.get("meeting_type") ?? "";
  const meetingId = params.get("meeting_id") ?? "";

  function set(key: string, value: string) {
    const p = new URLSearchParams(params.toString());
    if (value && value !== "all") p.set(key, value);
    else p.delete(key);
    router.push(`/actions?${p.toString()}`);
  }

  function setMany(entries: Record<string, string | null>) {
    const p = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(entries)) {
      if (value) p.set(key, value);
      else p.delete(key);
    }
    router.push(`/actions?${p.toString()}`);
  }

  function clearMeeting() {
    const p = new URLSearchParams(params.toString());
    p.delete("meeting_id");
    router.push(`/actions?${p.toString()}`);
  }

  return (
    <div className="mb-5 space-y-3">
      {/* ── Attendees banner (shown when a specific meeting is selected) ── */}
      {selectedMeeting && (
        <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-sm font-medium text-primary">
              <CalendarDays className="size-4 shrink-0" />
              <span className="truncate">{selectedMeeting.title}</span>
              <span className="text-primary/60">·</span>
              <span className="text-primary/70">{formatDate(selectedMeeting.meeting_date)}</span>
            </div>
            {selectedMeeting.attendees.length > 0 ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Users className="size-3.5 shrink-0 text-muted-foreground" />
                {selectedMeeting.attendees.map((name) => (
                  <span
                    key={name}
                    className="rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
                  >
                    {name}
                  </span>
                ))}
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">No attendees recorded</span>
            )}
          </div>
          <button
            onClick={clearMeeting}
            className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"
            aria-label="Clear meeting filter"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      {/* ── Status quick-filters ── */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_QUICK.map((qv) => (
          <Link
            key={qv.key}
            href={qv.key ? `/actions?view=${qv.key}` : "/actions"}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              view === qv.key
                ? "bg-primary text-primary-foreground"
                : "bg-card ring-1 ring-border hover:bg-muted"
            )}
          >
            {qv.label}
          </Link>
        ))}
      </div>

      {/* ── Meeting type quick-filters ── */}
      <div className="flex flex-wrap gap-1.5">
        {MEETING_TYPE_QUICK.map((mq) => (
          <button
            key={mq.value}
            onClick={() => set("meeting_type", mq.value || "all")}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
              meetingType === mq.value
                ? "bg-accent text-accent-foreground"
                : "bg-card ring-1 ring-border hover:bg-muted"
            )}
          >
            {mq.label}
          </button>
        ))}

      </div>

      {/* ── Detail filters ── */}
      <div className="grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-5">
        <Select
          value={params.get("owner") ?? "all"}
          onChange={(e) => set("owner", e.target.value)}
          options={[{ value: "all", label: "All owners" }, ...owners.map((o) => ({ value: o, label: o }))]}
        />
        <Select
          value={params.get("status") ?? "all"}
          onChange={(e) => set("status", e.target.value)}
          options={[{ value: "all", label: "All statuses" }, ...STATUSES.map((s) => ({ value: s, label: s }))]}
        />
        <Select
          value={params.get("category") ?? "all"}
          onChange={(e) => set("category", e.target.value)}
          options={[{ value: "all", label: "All categories" }, ...CATEGORIES.map((c) => ({ value: c, label: c }))]}
        />
        <Select
          value={params.get("project") ?? "all"}
          onChange={(e) => set("project", e.target.value)}
          options={[{ value: "all", label: "All projects" }, ...projects.map((p) => ({ value: p, label: p }))]}
        />
        <DateRangePicker
          from={params.get("from")}
          to={params.get("to")}
          onChange={(from, to) => setMany({ from, to })}
        />
      </div>
    </div>
  );
}
