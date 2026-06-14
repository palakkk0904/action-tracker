import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase";
import { PageHeader } from "@/components/page-header";
import { MeetingsFilter } from "@/components/meetings-filter";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/lib/utils";
import type { Meeting } from "@/lib/types";
import { ChevronRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function MeetingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  let q = supabaseAdmin.from("meetings").select("*").order("meeting_date", { ascending: false });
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
            const actionCount = Array.isArray((m.summary as any)?.follow_up_items) ? null : null;
            return (
              <Link key={m.id} href={`/meetings/${m.id}`}>
                <Card className="flex items-center justify-between gap-4 p-4 transition-all hover:-translate-y-0.5 hover:shadow-md">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{m.title}</p>
                    <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{m.summary?.executive_summary}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <Badge className="bg-muted text-muted-foreground ring-border">{m.meeting_type}</Badge>
                      <p className="nums mt-1 text-xs text-muted-foreground">{formatDate(m.meeting_date)}</p>
                    </div>
                    <ChevronRight className="size-4 text-muted-foreground" />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
