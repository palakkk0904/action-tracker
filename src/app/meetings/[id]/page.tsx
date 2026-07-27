import { notFound } from "next/navigation";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { DeleteMeetingButton } from "@/components/delete-meeting-button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge, StatusBadge, PriorityBadge, SeverityBadge } from "@/components/ui/badge";
import { formatDate, isOverdue } from "@/lib/utils";
import { MEETING_COLUMNS_NO_TRANSCRIPT, type Meeting, type Action, type Decision, type Risk, type Blocker } from "@/lib/types";
import { ArrowLeft, Lightbulb, AlertTriangle, Ban, TrendingUp, ListChecks, ClipboardList, ChevronRight, Users } from "lucide-react";

export const dynamic = "force-dynamic";

function Section({ icon: Icon, title, count, children }: { icon: any; title: string; count?: number; children: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="mb-3 flex items-center gap-2">
          <Icon className="size-4 text-accent" />
          <h2 className="font-display text-lg font-semibold">{title}</h2>
          {count !== undefined && <span className="nums text-sm text-muted-foreground">({count})</span>}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

export default async function MeetingDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ data: meeting }, { data: actions }, { data: decisions }, { data: risks }, { data: blockers }] =
    await Promise.all([
      supabaseAdmin.from("meetings").select(MEETING_COLUMNS_NO_TRANSCRIPT).eq("id", id).single(),
      supabaseAdmin.from("actions").select("*").eq("meeting_id", id).order("created_at"),
      supabaseAdmin.from("decisions").select("*").eq("meeting_id", id),
      supabaseAdmin.from("risks").select("*").eq("meeting_id", id),
      supabaseAdmin.from("blockers").select("*").eq("meeting_id", id),
    ]);

  if (!meeting) notFound();
  const m = meeting as Meeting;
  const s = m.summary;

  return (
    <div className="animate-fade-up space-y-6">
      <Link href="/meetings" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> All meetings
      </Link>

      <PageHeader
        title={m.title}
        subtitle={`${m.meeting_type} · ${formatDate(m.meeting_date)}`}
        action={
          <div className="flex items-center gap-3">
            <Badge className="bg-accent/10 text-accent ring-accent/20">{m.meeting_type}</Badge>
            <DeleteMeetingButton id={m.id} title={m.title} variant="button" redirectTo="/meetings" />
          </div>
        }
      />

      {!!m.attendees?.length && (
        <Section icon={Users} title="Attendees" count={m.attendees.length}>
          <div className="flex flex-wrap gap-2">
            {m.attendees.map((name) => (
              <span key={name} className="rounded-full border bg-muted/40 px-3 py-1 text-sm font-medium">
                {name}
              </span>
            ))}
          </div>
        </Section>
      )}

      {s?.executive_summary && (
        <Section icon={ClipboardList} title="Executive summary">
          <p className="leading-relaxed text-foreground/90">{s.executive_summary}</p>
        </Section>
      )}

      {!!s?.key_discussion_points?.length && (
        <Section icon={Lightbulb} title="Key discussion points" count={s.key_discussion_points.length}>
          <ul className="space-y-1.5">
            {s.key_discussion_points.map((p, i) => (
              <li key={i} className="flex gap-2 text-sm"><span className="text-accent">·</span><span>{p}</span></li>
            ))}
          </ul>
        </Section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        {!!decisions?.length && (
          <Section icon={ListChecks} title="Decisions" count={decisions.length}>
            <ul className="space-y-2">
              {(decisions as Decision[]).map((d) => (
                <li key={d.id} className="rounded-lg bg-muted/40 p-3 text-sm">
                  {d.decision}
                  {d.owner && d.owner !== "Unassigned" && <span className="ml-1 font-mono text-xs text-muted-foreground">— {d.owner}</span>}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!!s?.project_updates?.length && (
          <Section icon={TrendingUp} title="Project updates" count={s.project_updates.length}>
            <ul className="space-y-2">
              {s.project_updates.map((p, i) => (
                <li key={i} className="rounded-lg bg-muted/40 p-3 text-sm">
                  <span className="font-medium">{p.project_name}:</span> {p.update}
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!!risks?.length && (
          <Section icon={AlertTriangle} title="Risks" count={risks.length}>
            <ul className="space-y-2">
              {(risks as Risk[]).map((r) => (
                <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg bg-muted/40 p-3 text-sm">
                  <span>{r.risk}</span><SeverityBadge severity={r.severity} />
                </li>
              ))}
            </ul>
          </Section>
        )}

        {!!blockers?.length && (
          <Section icon={Ban} title="Blockers" count={blockers.length}>
            <ul className="space-y-2">
              {(blockers as Blocker[]).map((b) => (
                <li key={b.id} className="flex items-start justify-between gap-2 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
                  <span>{b.blocker} <span className="font-mono text-xs text-muted-foreground">· {b.owner}</span></span>
                  <SeverityBadge severity={b.severity} />
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      <Section icon={ListChecks} title="Action items from this meeting" count={actions?.length ?? 0}>
        {!actions?.length ? (
          <p className="text-sm text-muted-foreground">No actions were extracted from this meeting.</p>
        ) : (
          <div className="space-y-2">
            {(actions as Action[]).map((a) => (
              <Link key={a.id} href="/actions">
                <div className="flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors hover:bg-muted/40">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">{a.owner}</span> · {a.project_name} · due {formatDate(a.due_date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {isOverdue(a.due_date, a.status) ? <Badge className="bg-red-600 text-white ring-red-600">Overdue</Badge> : <StatusBadge status={a.status} />}
                    <PriorityBadge priority={a.priority} />
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Section>

      {!!s?.follow_up_items?.length && (
        <Section icon={ClipboardList} title="Follow-up items" count={s.follow_up_items.length}>
          <ul className="space-y-1.5">
            {s.follow_up_items.map((f, i) => (
              <li key={i} className="flex gap-2 text-sm"><span className="text-accent">·</span><span>{f}</span></li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
