import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import { supabaseAdmin } from "@/lib/supabase";
import { isOverdue } from "@/lib/utils";
import { STATUSES, CATEGORIES, MEETING_COLUMNS_NO_TRANSCRIPT, type Action, type Blocker } from "@/lib/types";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.OPENAI_MODEL || "gpt-4o";

export const maxDuration = 30;

interface ParsedQuery {
  entity: "actions" | "blockers" | "meetings";
  owner?: string;
  status?: string;
  category?: string;
  project?: string;
  overdue?: boolean;
  date_from?: string;
  date_to?: string;
}

const PARSE_PROMPT = `Convert the user's natural-language request about a meeting/action tracker into a JSON filter. Today's date is provided.

Return ONLY JSON:
{
  "entity": "actions" | "blockers" | "meetings",
  "owner": string (optional, a person's name),
  "status": one of ${JSON.stringify(STATUSES)} (optional),
  "category": one of ${JSON.stringify(CATEGORIES)} (optional),
  "project": string (optional),
  "overdue": boolean (optional),
  "date_from": "YYYY-MM-DD" (optional),
  "date_to": "YYYY-MM-DD" (optional)
}

Resolve relative ranges using today's date: "this month", "last week", "in May", etc.
Examples:
- "show overdue actions" -> {"entity":"actions","overdue":true}
- "actions assigned to Rahul" -> {"entity":"actions","owner":"Rahul"}
- "delivery actions" -> {"entity":"actions","category":"Delivery"}
- "blockers discussed this month" -> {"entity":"blockers","date_from":...,"date_to":...}
- "completed actions in May" -> {"entity":"actions","status":"Completed","date_from":...,"date_to":...}
Omit any field you cannot infer.`;

export async function POST(req: NextRequest) {
  try {
    const { query } = await req.json();
    if (!query || typeof query !== "string") {
      return NextResponse.json({ error: "Empty query" }, { status: 400 });
    }
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OPENAI_API_KEY is not configured." }, { status: 500 });
    }

    const today = new Date().toISOString().slice(0, 10);
    const completion = await openai.chat.completions.create({
      model: MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: PARSE_PROMPT },
        { role: "user", content: `TODAY: ${today}\nREQUEST: ${query}` },
      ],
    });

    const f: ParsedQuery = JSON.parse(completion.choices[0]?.message?.content ?? "{}");
    const entity = f.entity ?? "actions";

    if (entity === "blockers") {
      let q = supabaseAdmin.from("blockers").select("*").order("created_at", { ascending: false });
      if (f.owner) q = q.ilike("owner", `%${f.owner}%`);
      if (f.project) q = q.ilike("project_name", `%${f.project}%`);
      if (f.date_from) q = q.gte("created_at", f.date_from);
      if (f.date_to) q = q.lte("created_at", `${f.date_to}T23:59:59`);
      const { data } = await q;
      return NextResponse.json({ entity, filters: f, results: (data as Blocker[]) ?? [] });
    }

    if (entity === "meetings") {
      let q = supabaseAdmin
        .from("meetings")
        .select(MEETING_COLUMNS_NO_TRANSCRIPT)
        .order("meeting_date", { ascending: false });
      if (f.date_from) q = q.gte("meeting_date", f.date_from);
      if (f.date_to) q = q.lte("meeting_date", f.date_to);
      const { data } = await q;
      return NextResponse.json({ entity, filters: f, results: data ?? [] });
    }

    // actions
    let q = supabaseAdmin.from("actions").select("*").order("updated_at", { ascending: false });
    if (f.owner) q = q.ilike("owner", `%${f.owner}%`);
    if (f.status) q = q.eq("status", f.status);
    if (f.category) q = q.eq("category", f.category);
    if (f.project) q = q.ilike("project_name", `%${f.project}%`);
    if (f.date_from) q = q.gte("due_date", f.date_from);
    if (f.date_to) q = q.lte("due_date", f.date_to);
    const { data } = await q;
    let rows = (data as Action[]) ?? [];
    if (f.overdue) rows = rows.filter((a) => isOverdue(a.due_date, a.status));

    return NextResponse.json({ entity, filters: f, results: rows });
  } catch (e: any) {
    console.error("[search]", e);
    return NextResponse.json({ error: e?.message || "Search failed" }, { status: 500 });
  }
}
