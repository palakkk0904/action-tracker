import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase";
import { isOverdue, formatDate } from "@/lib/utils";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { StatusBadge, PriorityBadge, OverdueBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { MEETING_COLUMNS_NO_TRANSCRIPT, type Action, type Meeting } from "@/lib/types";
import { CalendarDays, ListChecks, CircleDot, Loader, CheckCircle2, AlertOctagon, Ban, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

async function getData() {
  const [{ count: totalMeetings }, { data: actions }, { count: activeBlockers }, { data: recentMeetings }] =
    await Promise.all([
      supabaseAdmin.from("meetings").select("*", { count: "exact", head: true }),
      // Only the fields the tiles count on and the attention list renders.
      supabaseAdmin.from("actions").select("id,title,owner,project_name,due_date,status,priority"),
      supabaseAdmin.from("blockers").select("*", { count: "exact", head: true }).eq("status", "Open"),
      supabaseAdmin
        .from("meetings")
        .select(MEETING_COLUMNS_NO_TRANSCRIPT)
        .order("meeting_date", { ascending: false })
        .limit(5),
    ]);

  const list = (actions as Action[]) ?? [];
  return {
    stats: {
      totalMeetings: totalMeetings ?? 0,
      totalActions: list.length,
      openActions: list.filter((a) => a.status === "Open").length,
      inProgressActions: list.filter((a) => a.status === "In Progress").length,
      completedActions: list.filter((a) => a.status === "Completed").length,
      overdueActions: list.filter((a) => isOverdue(a.due_date, a.status)).length,
      activeBlockers: activeBlockers ?? 0,
    },
    recentMeetings: (recentMeetings as Meeting[]) ?? [],
    attention: list
      .filter((a) => isOverdue(a.due_date, a.status) || a.status === "Blocked")
      .sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
      .slice(0, 6),
  };
}

type Tile = { key: keyof Awaited<ReturnType<typeof getData>>["stats"]; label: string; icon: any; href: string; danger?: boolean; warn?: boolean };
const TILES: Tile[] = [
  { key: "totalMeetings", label: "Meetings", icon: CalendarDays, href: "/meetings" },
  { key: "totalActions", label: "Total actions", icon: ListChecks, href: "/actions" },
  { key: "openActions", label: "Open", icon: CircleDot, href: "/actions?view=open" },
  { key: "inProgressActions", label: "In progress", icon: Loader, href: "/actions?view=in-progress" },
  { key: "completedActions", label: "Completed", icon: CheckCircle2, href: "/actions?view=completed" },
  { key: "overdueActions", label: "Overdue", icon: AlertOctagon, href: "/actions?view=overdue", danger: true },
  { key: "activeBlockers", label: "Active blockers", icon: Ban, href: "/blockers", warn: true },
];

export default async function DashboardPage() {
  const { stats, recentMeetings, attention } = await getData();

  return (
    <div className="animate-fade-up">
      <PageHeader title="Dashboard" subtitle="Live picture of everything the team committed to." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {TILES.map(({ key, label, icon: Icon, href, danger, warn }) => {
          const value = stats[key as keyof typeof stats];
          return (
            <Link key={key} href={href}>
              <Card className="group h-full p-4 transition-all hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</span>
                  <Icon className={`size-4 ${danger ? "text-red-500" : warn ? "text-amber-500" : "text-muted-foreground/60"}`} />
                </div>
                <p className={`nums mt-2 font-display text-4xl font-semibold ${danger && value > 0 ? "text-red-600" : warn && value > 0 ? "text-amber-600" : ""}`}>
                  {value}
                </p>
              </Card>
            </Link>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Needs attention</h2>
            <Link href="/actions?view=overdue" className="flex items-center gap-1 text-sm text-accent hover:underline">
              View all <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {attention.length === 0 ? (
            <EmptyState title="Nothing on fire" hint="No overdue or blocked actions right now." />
          ) : (
            <div className="space-y-2">
              {attention.map((a) => (
                <Card key={a.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{a.owner}</span> · {a.project_name} · due {formatDate(a.due_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isOverdue(a.due_date, a.status) ? <OverdueBadge /> : <StatusBadge status={a.status} />}
                    <PriorityBadge priority={a.priority} />
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Recent meetings</h2>
            <Link href="/meetings" className="flex items-center gap-1 text-sm text-accent hover:underline">
              All <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {recentMeetings.length === 0 ? (
            <EmptyState title="No meetings yet" hint="Add your first Read.ai notes to get started." />
          ) : (
            <div className="space-y-2">
              {recentMeetings.map((m) => (
                <Link key={m.id} href={`/meetings/${m.id}`}>
                  <Card className="p-3.5 transition-colors hover:bg-muted/40">
                    <p className="truncate font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{m.meeting_type} · {formatDate(m.meeting_date)}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
