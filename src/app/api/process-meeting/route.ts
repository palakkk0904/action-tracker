import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase";
import { extractMeeting } from "@/lib/extraction";
import { findMatch, buildUpdate, type MatchableAction } from "@/lib/matching";
import { mergeAttendees, mergeSourceText, mergeSummaries, textKey } from "@/lib/merge";
import type { Meeting, MeetingType } from "@/lib/types";

export const maxDuration = 60;

// Only the columns findMatch/buildUpdate read — no need to haul whole rows.
const MATCH_COLUMNS = "id,title,description,owner,project_name,priority,comments";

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

    const meetingType: MeetingType = (meeting_type as MeetingType) || ex.meeting_type;
    const meetingDate: string = meeting_date || ex.meeting_date || new Date().toISOString().slice(0, 10);

    // 2) One meeting per date + type. A second transcript for a slot we already
    //    have is the same meeting seen again (e.g. pasted notes, then the .vtt
    //    recording), so fold it into that row rather than inserting a duplicate.
    const { data: sameSlot } = await supabaseAdmin
      .from("meetings")
      .select("*")
      .eq("meeting_date", meetingDate)
      .eq("meeting_type", meetingType)
      .order("created_at", { ascending: false })
      .limit(1);

    const prior = ((sameSlot as unknown as Meeting[]) ?? [])[0] ?? null;
    const merged = prior !== null;

    const { data: saved, error: mErr } = merged
      ? await supabaseAdmin
          .from("meetings")
          .update({
            // Keep the established title unless it was never really set.
            title: prior.title && prior.title !== "Untitled Meeting" ? prior.title : ex.title,
            source_text: mergeSourceText(prior.source_text, text),
            summary: mergeSummaries(prior.summary, ex.summary),
            attendees: mergeAttendees(prior.attendees ?? [], attendees),
          })
          .eq("id", prior.id)
          .select()
          .single()
      : await supabaseAdmin
          .from("meetings")
          .insert({
            title: ex.title,
            meeting_type: meetingType,
            meeting_date: meetingDate,
            source_text: text,
            summary: ex.summary,
            attendees,
          })
          .select()
          .single();

    if (mErr || !saved) {
      return NextResponse.json({ error: `Failed to save meeting: ${mErr?.message}` }, { status: 500 });
    }

    const m = saved as unknown as Meeting;

    // 3) The action pool to reconcile against, plus — when merging — what this
    //    meeting already recorded, so we don't re-add the same notes.
    const [{ data: pooled }, { data: priorDecisions }, { data: priorRisks }, { data: priorBlockers }] =
      await Promise.all([
        supabaseAdmin.from("actions").select(MATCH_COLUMNS),
        merged ? supabaseAdmin.from("decisions").select("decision").eq("meeting_id", m.id) : { data: [] },
        merged ? supabaseAdmin.from("risks").select("risk").eq("meeting_id", m.id) : { data: [] },
        merged ? supabaseAdmin.from("blockers").select("blocker").eq("meeting_id", m.id) : { data: [] },
      ]);

    const seenOf = <T>(rows: T[] | null, field: (row: T) => string) =>
      new Set((rows ?? []).map((r) => textKey(field(r))));

    const seenDecisions = seenOf(priorDecisions as { decision: string }[], (r) => r.decision);
    const seenRisks = seenOf(priorRisks as { risk: string }[], (r) => r.risk);
    const seenBlockers = seenOf(priorBlockers as { blocker: string }[], (r) => r.blocker);

    const newDecisions = ex.summary.decisions.filter((d) => !seenDecisions.has(textKey(d.decision)));
    const newRisks = ex.summary.risks.filter((r) => !seenRisks.has(textKey(r.risk)));
    const newBlockers = ex.summary.blockers.filter((b) => !seenBlockers.has(textKey(b.blocker)));

    // 4) Reconcile actions against the persistent tracker. Matching stays
    //    sequential — a later item can refer to one an earlier item just
    //    created — but the writes are collected and flushed together.
    const pool: MatchableAction[] = (pooled as unknown as MatchableAction[]) ?? [];
    const patches = new Map<string, Record<string, unknown>>();
    const inserts: Record<string, unknown>[] = [];

    let created = 0;
    let updated = 0;

    for (const candidate of ex.actions) {
      const match = findMatch(candidate, pool);
      if (match) {
        const patch = buildUpdate(candidate, match.action);
        // Repeat mentions of one action collapse into a single write: each
        // patch is built against the already-patched row, so merging them in
        // order lands exactly where applying them one by one would have.
        patches.set(match.action.id, { ...patches.get(match.action.id), ...patch });
        Object.assign(match.action, patch); // keep the pool current for later candidates
        updated++;
      } else {
        const row = { ...candidate, id: randomUUID(), meeting_id: m.id };
        inserts.push(row);
        pool.push(row as unknown as MatchableAction);
        created++;
      }
    }

    // 5) Flush every write concurrently — each targets a distinct row.
    const writes: PromiseLike<{ error: { message: string } | null }>[] = [];
    if (newDecisions.length) {
      writes.push(
        supabaseAdmin
          .from("decisions")
          .insert(newDecisions.map((d) => ({ meeting_id: m.id, decision: d.decision, owner: d.owner })))
      );
    }
    if (newRisks.length) {
      writes.push(
        supabaseAdmin
          .from("risks")
          .insert(newRisks.map((r) => ({ meeting_id: m.id, risk: r.risk, severity: r.severity, owner: r.owner })))
      );
    }
    if (newBlockers.length) {
      writes.push(
        supabaseAdmin.from("blockers").insert(
          newBlockers.map((b) => ({
            meeting_id: m.id,
            blocker: b.blocker,
            project_name: b.project_name,
            owner: b.owner,
            severity: b.severity,
            status: "Open",
          }))
        )
      );
    }
    if (inserts.length) writes.push(supabaseAdmin.from("actions").insert(inserts));
    for (const [id, patch] of patches) {
      writes.push(supabaseAdmin.from("actions").update(patch).eq("id", id));
    }

    for (const r of await Promise.all(writes)) {
      if (r?.error) console.error("[process-meeting] write failed:", r.error.message);
    }

    return NextResponse.json({
      meeting_id: m.id,
      title: m.title,
      merged,
      attendees: m.attendees ?? attendees,
      summary: m.summary ?? ex.summary,
      actions_created: created,
      actions_updated: updated,
    });
  } catch (e: any) {
    console.error("[process-meeting]", e);
    return NextResponse.json({ error: e?.message || "Unexpected error processing meeting." }, { status: 500 });
  }
}
