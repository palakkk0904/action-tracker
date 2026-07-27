import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { MeetingsFilter } from "@/components/meetings-filter";
import { DeleteMeetingButton } from "@/components/delete-meeting-button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/lib/utils";
import { MEETING_COLUMNS_NO_TRANSCRIPT, type Meeting } from "@/lib/types";
import { ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  let q = supabaseAdmin
    .from("meetings")
    .select(MEETING_COLUMNS_NO_TRANSCRIPT)
    .order("meeting_date", { ascending: false });
  if (sp.type && sp.type !== "all") q = q.eq("meeting_type", sp.type);
  if (sp.from) q = q.gte("meeting_date", sp.from);
  if (sp.to) q = q.lte("meeting_date", sp.to);
  if (sp.search) q = q.ilike("title", `%${sp.search}%`);
  const { data } = await q;
  const meetings = (data as Meeting[]) ?? [];

  return (
    <div className="animate-fade-up">
      <PageHeader title="Meetings" subtitle={`${meetings.length} meeting${meetings.length === 1 ? "" : "s"} on record.`} />
      <MeetingsFilter />
      {meetings.length === 0 ? (
        <EmptyState title="No meetings match" hint="Adjust the filters or add new meeting notes." />
      ) : (
        <div className="space-y-2.5">
          {meetings.map((m) => {
            return (
              // The link is an overlay rather than a wrapper so the delete
              // button can sit above it — a <button> inside an <a> would both
              // navigate and be invalid markup.
              <Card
                key={m.id}
                className="relative flex items-center justify-between gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md"
              >
                <Link href={`/meetings/${m.id}`} className="absolute inset-0 rounded-xl" aria-label={m.title} />
                <div className="pointer-events-none min-w-0">
                  <p className="truncate font-medium">{m.title}</p>
                  <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{m.summary?.executive_summary}</p>
                </div>
                <div className="pointer-events-none flex shrink-0 items-center gap-3">
                  <div className="text-right">
                    <Badge className="bg-muted text-muted-foreground ring-border">{m.meeting_type}</Badge>
                    <p className="nums mt-1 text-xs text-muted-foreground">{formatDate(m.meeting_date)}</p>
                  </div>
                  <DeleteMeetingButton id={m.id} title={m.title} />
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
