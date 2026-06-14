import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isOverdue } from "@/lib/utils";
import type { Action } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.title?.trim()) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }
    const { data, error } = await supabaseAdmin
      .from("actions")
      .insert({
        title: body.title.trim(),
        description: body.description ?? "",
        owner: body.owner ?? "Unassigned",
        project_name: body.project_name ?? "",
        due_date: body.due_date || null,
        priority: body.priority ?? "Medium",
        status: body.status ?? "Open",
        category: body.category ?? "General",
        comments: body.comments ?? "",
        meeting_id: null,
      })
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data as unknown as Action, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message ?? "Unexpected error." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  let q = supabaseAdmin.from("actions").select("*").order("updated_at", { ascending: false });

  const owner = p.get("owner");
  const status = p.get("status");
  const category = p.get("category");
  const project = p.get("project");
  const from = p.get("from");
  const to = p.get("to");
  const view = p.get("view"); // quick views

  if (owner && owner !== "all") q = q.ilike("owner", owner);
  if (category && category !== "all") q = q.eq("category", category);
  if (project && project !== "all") q = q.ilike("project_name", project);
  if (from) q = q.gte("due_date", from);
  if (to) q = q.lte("due_date", to);

  if (view === "open") q = q.eq("status", "Open");
  else if (view === "in-progress") q = q.eq("status", "In Progress");
  else if (view === "completed") q = q.eq("status", "Completed");
  else if (view === "blocked") q = q.eq("status", "Blocked");
  else if (status && status !== "all") q = q.eq("status", status);

  const { data, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let rows = (data as unknown as Action[]) ?? [];
  if (view === "overdue") rows = rows.filter((a) => isOverdue(a.due_date, a.status));

  return NextResponse.json(rows);
}
