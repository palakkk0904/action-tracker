import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { isOverdue } from "@/lib/utils";
import type { Action } from "@/lib/types";

export async function GET() {
  const [{ count: totalMeetings }, { data: actions }, { count: activeBlockers }] = await Promise.all([
    supabaseAdmin.from("meetings").select("*", { count: "exact", head: true }),
    supabaseAdmin.from("actions").select("status,due_date"),
    supabaseAdmin.from("blockers").select("*", { count: "exact", head: true }).eq("status", "Open"),
  ]);

  const list = (actions as Pick<Action, "status" | "due_date">[]) ?? [];
  const stats = {
    totalMeetings: totalMeetings ?? 0,
    totalActions: list.length,
    openActions: list.filter((a) => a.status === "Open").length,
    inProgressActions: list.filter((a) => a.status === "In Progress").length,
    completedActions: list.filter((a) => a.status === "Completed").length,
    overdueActions: list.filter((a) => isOverdue(a.due_date, a.status)).length,
    activeBlockers: activeBlockers ?? 0,
  };
  return NextResponse.json(stats);
}
