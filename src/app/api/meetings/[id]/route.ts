import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ data: meeting }, { data: actions }, { data: decisions }, { data: risks }, { data: blockers }] =
    await Promise.all([
      supabaseAdmin.from("meetings").select("*").eq("id", id).single(),
      supabaseAdmin.from("actions").select("*").eq("meeting_id", id).order("created_at"),
      supabaseAdmin.from("decisions").select("*").eq("meeting_id", id),
      supabaseAdmin.from("risks").select("*").eq("meeting_id", id),
      supabaseAdmin.from("blockers").select("*").eq("meeting_id", id),
    ]);

  if (!meeting) return NextResponse.json({ error: "Meeting not found" }, { status: 404 });
  return NextResponse.json({ meeting, actions, decisions, risks, blockers });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Clean up children explicitly — foreign-key cascade isn't guaranteed over
  // libSQL/Turso's per-request connections, so don't rely on it. These four
  // touch different tables, so they go out together rather than in series.
  // Action items are kept and merely unlinked: the tracker outlives the meeting.
  await Promise.all([
    supabaseAdmin.from("decisions").delete().eq("meeting_id", id),
    supabaseAdmin.from("risks").delete().eq("meeting_id", id),
    supabaseAdmin.from("blockers").delete().eq("meeting_id", id),
    supabaseAdmin.from("actions").update({ meeting_id: null }).eq("meeting_id", id),
  ]);
  const { error } = await supabaseAdmin.from("meetings").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
