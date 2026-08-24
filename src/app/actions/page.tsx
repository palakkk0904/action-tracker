import { supabaseAdmin } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { ActionsFilter } from "@/components/actions-filter";
import { ActionsTable } from "@/components/actions-table";
import { isOverdue } from "@/lib/utils";
import { MEETING_COLUMNS_NO_TRANSCRIPT, type Action, type Meeting } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ActionsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;

  // Meetings for the selector + attendees banner.
  const meetingsQuery = supabaseAdmin
    .from("meetings")
    .select(MEETING_COLUMNS_NO_TRANSCRIPT)
    .order("meeting_date", { ascending: false })
    .limit(30);

  // Distinct owners/projects for the filter dropdowns.
  const facetsQuery = supabaseAdmin.from("actions").select("owner,project_name");

  // Build action query
  let q = supabaseAdmin.from("actions").select("*").order("updated_at", { ascending: false });
  if (sp.owner && sp.owner !== "all") q = q.eq("owner", sp.owner);
  if (sp.category && sp.category !== "all") q = q.eq("category", sp.category);
  if (sp.project && sp.project !== "all") q = q.eq("project_name", sp.project);
  if (sp.from) q = q.gte("due_date", sp.from);
  if (sp.to) q = q.lte("due_date", sp.to);
  if (sp.meeting_id) q = q.eq("meeting_id", sp.meeting_id);

  const view = sp.view;
  if (view === "open") q = q.eq("status", "Open");
  else if (view === "in-progress") q = q.eq("status", "In Progress");
  else if (view === "completed") q = q.eq("status", "Completed");
  else if (view === "blocked") q = q.eq("status", "Blocked");
  else if (sp.status && sp.status !== "all") q = q.eq("status", sp.status);

  // The three reads are independent — issue them together rather than in series.
  const [{ data: meetingsRaw }, { data }, { data: all }] = await Promise.all([meetingsQuery, q, facetsQuery]);

  const allMeetings = (meetingsRaw as unknown as Meeting[]) ?? [];
  const typeById = new Map(allMeetings.map((m) => [m.id, m.meeting_type]));

  // Selected meeting for attendees banner
  const selectedMeeting = sp.meeting_id ? (allMeetings.find((m) => m.id === sp.meeting_id) ?? null) : null;

  let rows = (data as Action[]) ?? [];
  if (view === "overdue") rows = rows.filter((a) => isOverdue(a.due_date, a.status));

  // Meeting-type filter (in-memory join since there's no SQL join in the builder)
  if (sp.meeting_type && sp.meeting_type !== "all") {
    rows = rows.filter((a) => a.meeting_id && typeById.get(a.meeting_id) === sp.meeting_type);
  }

  const allRows = (all ?? []) as { owner: string; project_name: string }[];
  const owners = [...new Set(allRows.map((a) => a.owner).filter(Boolean))].sort();
  const projects = [...new Set(allRows.map((a) => a.project_name).filter(Boolean))].sort();

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Action tracker"
        subtitle={`${rows.length} action${rows.length === 1 ? "" : "s"} · change status inline, saves instantly`}
      />
      <ActionsFilter
        owners={owners}
        projects={projects}
        meetings={allMeetings.map((m) => ({
          id: m.id,
          title: m.title,
          meeting_date: m.meeting_date,
          meeting_type: m.meeting_type,
        }))}
        selectedMeeting={
          selectedMeeting
            ? {
                title: selectedMeeting.title,
                meeting_date: selectedMeeting.meeting_date,
                attendees: selectedMeeting.attendees ?? [],
              }
            : null
        }
      />
      <ActionsTable actions={rows} owners={owners} />
    </div>
  );
}
