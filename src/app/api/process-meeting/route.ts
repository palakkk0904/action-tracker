import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { extractMeeting } from "@/lib/extraction";
import { findMatch, buildUpdate } from "@/lib/matching";
import type { Action, Meeting, MeetingType } from "@/lib/types";

export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const { text, meeting_type, meeting_date, attendees: manualAttendees } = await req.json();

    if (!text || typeof text !== "string" || text.trim().length < 20) {
      return NextResponse.json({ error: "Please paste meeting notes (at least a few sentences)." }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OPENAI_API_KEY is not configured on the server." }, { status: 500 });
    }

    // 1) AI extraction
    const ex = await extractMeeting(text);

    // Manual attendees override AI-extracted ones; fall back to AI
    const attendees: string[] =
      Array.isArray(manualAttendees) && manualAttendees.length > 0
        ? manualAttendees
        : ex.attendees;

    // 2) Insert the meeting
    const { data: meeting, error: mErr } = await supabaseAdmin
      .from("meetings")
      .insert({
        title: ex.title,
        meeting_type: (meeting_type as MeetingType) || ex.meeting_type,
        meeting_date: meeting_date || ex.meeting_date || new Date().toISOString().slice(0, 10),
        source_text: text,
        summary: ex.summary,
        attendees,
      })
      .select()
      .single();

    if (mErr || !meeting) {
      return NextResponse.json({ error: `Failed to save meeting: ${mErr?.message}` }, { status: 500 });
    }

    const m = meeting as unknown as Meeting;

    // 3) Persist decisions / risks / blockers
    if (ex.summary.decisions.length) {
      await supabaseAdmin.from("decisions").insert(
        ex.summary.decisions.map((d) => ({ meeting_id: m.id, decision: d.decision, owner: d.owner }))
      );
    }
    if (ex.summary.risks.length) {
      await supabaseAdmin.from("risks").insert(
        ex.summary.risks.map((r) => ({ meeting_id: m.id, risk: r.risk, severity: r.severity, owner: r.owner }))
      );
    }
    if (ex.summary.blockers.length) {
      await supabaseAdmin.from("blockers").insert(
        ex.summary.blockers.map((b) => ({
          meeting_id: m.id,
          blocker: b.blocker,
          project_name: b.project_name,
          owner: b.owner,
          severity: b.severity,
          status: "Open",
        }))
      );
    }

    // 4) Reconcile actions against the persistent tracker
    const { data: existing } = await supabaseAdmin.from("actions").select("*");
    const pool: Action[] = (existing as unknown as Action[]) ?? [];

    let created = 0;
    let updated = 0;

    for (const candidate of ex.actions) {
      const match = findMatch(candidate, pool);
      if (match) {
        const patch = buildUpdate(candidate, match.action);
        const { data: upd } = await supabaseAdmin
          .from("actions")
          .update(patch)
          .eq("id", match.action.id)
          .select()
          .single();
        if (upd) {
          const idx = pool.findIndex((p) => p.id === match.action.id);
          if (idx >= 0) pool[idx] = upd as unknown as Action;
        }
        updated++;
      } else {
        const { data: ins } = await supabaseAdmin
          .from("actions")
          .insert({ ...candidate, meeting_id: m.id })
          .select()
          .single();
        if (ins) pool.push(ins as unknown as Action);
        created++;
      }
    }

    return NextResponse.json({
      meeting_id: m.id,
      title: m.title,
      attendees,
      summary: ex.summary,
      actions_created: created,
      actions_updated: updated,
    });
  } catch (e: any) {
    console.error("[process-meeting]", e);
    return NextResponse.json({ error: e?.message || "Unexpected error processing meeting." }, { status: 500 });
  }
}
