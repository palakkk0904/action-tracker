import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { PRIORITIES, STATUSES, CATEGORIES } from "@/lib/types";

const allowed = ["title", "description", "owner", "due_date", "priority", "status", "category", "project_name", "comments"];

const FIELD_LABEL: Record<string, string> = {
  title: "Title", description: "Description", owner: "Owner",
  due_date: "Due date", priority: "Priority", status: "Status",
  category: "Category", project_name: "Project", comments: "Comments",
};

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const patch: Record<string, unknown> = {};
  for (const k of allowed) if (k in body) patch[k] = body[k];

  if (patch.priority && !PRIORITIES.includes(patch.priority as any))
    return NextResponse.json({ error: "Invalid priority" }, { status: 400 });
  if (patch.status && !STATUSES.includes(patch.status as any))
    return NextResponse.json({ error: "Invalid status" }, { status: 400 });
  if (patch.category && !CATEGORIES.includes(patch.category as any))
    return NextResponse.json({ error: "Invalid category" }, { status: 400 });

  // Fetch current values before update so we can diff them for the activity log
  const { data: before } = await supabaseAdmin.from("actions").select("*").eq("id", id).single();

  const { data, error } = await supabaseAdmin.from("actions").update(patch).eq("id", id).select().single();
  if (error) {
    console.error("[PATCH /api/actions]", id, error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Action not found" }, { status: 404 });
  }

  // Write activity log entries for each changed field
  if (before) {
    const prev = before as Record<string, unknown>;
    for (const [key, newVal] of Object.entries(patch)) {
      const oldVal = prev[key];
      const newStr = newVal == null ? "" : String(newVal);
      const oldStr = oldVal == null ? "" : String(oldVal);
      if (oldStr === newStr) continue;

      const label = FIELD_LABEL[key] ?? key;
      const logField = key === "comments" ? "Comment added" : `${label} changed`;
      const logOld   = key === "comments" ? null : oldStr || "—";
      const logNew   = key === "comments" ? null : newStr || "—";

      await supabaseAdmin.from("action_logs").insert({
        action_id: id,
        field: logField,
        old_value: logOld,
        new_value: logNew,
      });
    }
  }

  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { error } = await supabaseAdmin.from("actions").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Clean up logs for the deleted action
  await supabaseAdmin.from("action_logs").delete().eq("action_id", id);
  return NextResponse.json({ ok: true });
}
