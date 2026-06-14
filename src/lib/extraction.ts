import OpenAI from "openai";
import {
  MEETING_TYPES,
  TEAM_MEMBERS,
  PRIORITIES,
  STATUSES,
  CATEGORIES,
  SEVERITIES,
  type MeetingExtraction,
  type ExtractedAction,
  type Priority,
  type Status,
  type Category,
  type Severity,
  type MeetingType,
} from "./types";

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
const MODEL = process.env.OPENAI_MODEL || "gpt-4o";

const SYSTEM_PROMPT = `You are an assistant that reads raw meeting notes, summaries, or transcripts and converts them into a single structured JSON object.

LANGUAGE
- Input may be in English, Hindi, or Hinglish (Hindi written in Latin script, mixed with English).
- Understand all three. ALWAYS write every output value in clear English. Translate Hindi/Hinglish into English.

TEAM ROSTER
- The company team members are EXACTLY: ${TEAM_MEMBERS.join(", ")}.
- For every owner field (actions, decisions, risks, blockers), map the person to the EXACT spelling of the matching roster name above — even when the notes misspell it, abbreviate it, use a nickname, or write it phonetically (e.g. "Moumitha"/"Mou" -> "Moumita", "Koushik" -> "Kaushik", "Mirzaa" -> "Mirza").
- Use "Unassigned" only when no owner is stated. Never invent an owner.
- If an owner is clearly an external person (e.g. a client contact), keep their name as written rather than forcing a roster match.

TODAY'S DATE is provided by the user message. Resolve relative dates ("next Friday", "by month end", "agle hafte") into absolute ISO dates (YYYY-MM-DD) using that date. If a date cannot be determined, use null.

You MUST return ONLY a JSON object with EXACTLY this shape (no markdown, no commentary):
{
  "title": string,                         // short descriptive meeting title
  "meeting_type": one of ${JSON.stringify(MEETING_TYPES)},
  "meeting_date": "YYYY-MM-DD" | null,     // the date the meeting happened, if stated
  "attendees": string[],                   // roster names of people who were present or spoke; map to exact roster spelling; [] if none identified
  "summary": {
    "executive_summary": string,           // 2-4 sentences
    "key_discussion_points": string[],
    "decisions": [{ "decision": string, "owner": string }],
    "risks": [{ "risk": string, "severity": one of ${JSON.stringify(SEVERITIES)}, "owner": string }],
    "blockers": [{ "blocker": string, "project_name": string, "owner": string, "severity": one of ${JSON.stringify(SEVERITIES)} }],
    "project_updates": [{ "project_name": string, "update": string }],
    "follow_up_items": string[]
  },
  "actions": [{
    "title": string,                       // concise canonical name of the task (e.g. "API Integration"), NOT a full sentence
    "description": string,                 // one sentence of context
    "owner": string,                       // person responsible; "Unassigned" if unknown
    "due_date": "YYYY-MM-DD" | null,
    "priority": one of ${JSON.stringify(PRIORITIES)},
    "status": one of ${JSON.stringify(STATUSES)},
    "category": one of ${JSON.stringify(CATEGORIES)},
    "project_name": string,                // "General" if none mentioned
    "comments": string                     // any extra notes; "" if none
  }]
}

RULES
- "title" for each action must be the canonical task name so the same task can be recognized across meetings. Strip the owner and verb tense. "Rahul will complete API integration" and "Rahul completed API integration" must BOTH yield title "API Integration".
- Infer status from wording: future/assigned -> "Open"; ongoing/"working on" -> "In Progress"; "done/completed" -> "Completed"; "stuck/blocked/waiting on" -> "Blocked"; "dropped/cancelled" -> "Cancelled".
- Infer priority from urgency cues; default "Medium".
- Pick the single best category.
- Use [] for empty arrays and "" for empty strings. Never omit a key.`;

function clamp<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function asString(v: unknown, fallback = ""): string {
  return typeof v === "string" && v.trim() ? v.trim() : fallback;
}

function asISODate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const m = v.match(/^\d{4}-\d{2}-\d{2}$/);
  if (!m) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : v;
}

// --- owner normalization: snap to the canonical team roster -----------------

function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const curr = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[n];
}

const ROSTER = TEAM_MEMBERS.map((name) => ({ name, key: name.toLowerCase() }));

/**
 * Map a raw owner string to a canonical roster name. Handles misspellings,
 * nicknames, and phonetic variants of the known team. Unknown/external names
 * are returned cleaned but unchanged; empty -> "Unassigned".
 */
function canonicalOwner(raw: unknown): string {
  const s = asString(raw, "Unassigned");
  if (!s || /^unassigned$/i.test(s)) return "Unassigned";

  // Consider the whole string and each word token as match candidates.
  const candidates = [s, ...s.split(/[\s,/&]+/)].map((c) => c.toLowerCase().replace(/[^a-z]/g, "")).filter(Boolean);

  // Exact match wins.
  for (const c of candidates) {
    const hit = ROSTER.find((r) => r.key === c);
    if (hit) return hit.name;
  }
  // Otherwise nearest roster name within a small edit distance.
  let best: { name: string; d: number } | null = null;
  for (const c of candidates) {
    if (c.length < 3) continue;
    for (const r of ROSTER) {
      const d = levenshtein(c, r.key);
      const threshold = r.key.length <= 5 ? 1 : 2;
      if (d <= threshold && (!best || d < best.d)) best = { name: r.name, d };
    }
  }
  return best ? best.name : s;
}

/** Normalize whatever the model returns into a strongly-typed, safe object. */
function normalize(raw: any): MeetingExtraction {
  const s = raw?.summary ?? {};
  const actions: ExtractedAction[] = Array.isArray(raw?.actions)
    ? raw.actions
        .filter((a: any) => asString(a?.title))
        .map((a: any) => ({
          title: asString(a.title),
          description: asString(a.description),
          owner: canonicalOwner(a.owner),
          due_date: asISODate(a.due_date),
          priority: clamp<Priority>(a.priority, PRIORITIES, "Medium"),
          status: clamp<Status>(a.status, STATUSES, "Open"),
          category: clamp<Category>(a.category, CATEGORIES, "General"),
          project_name: asString(a.project_name, "General"),
          comments: asString(a.comments),
        }))
    : [];

  const attendees: string[] = Array.isArray(raw?.attendees)
    ? raw.attendees.map((a: any) => canonicalOwner(a)).filter((a: string) => a && a !== "Unassigned")
    : [];

  return {
    title: asString(raw?.title, "Untitled Meeting"),
    meeting_type: clamp<MeetingType>(raw?.meeting_type, MEETING_TYPES, "All Hands"),
    meeting_date: asISODate(raw?.meeting_date),
    attendees,
    summary: {
      executive_summary: asString(s.executive_summary),
      key_discussion_points: Array.isArray(s.key_discussion_points)
        ? s.key_discussion_points.map((x: any) => asString(x)).filter(Boolean)
        : [],
      decisions: Array.isArray(s.decisions)
        ? s.decisions.map((d: any) => ({ decision: asString(d?.decision), owner: canonicalOwner(d?.owner) })).filter((d: any) => d.decision)
        : [],
      risks: Array.isArray(s.risks)
        ? s.risks.map((r: any) => ({ risk: asString(r?.risk), severity: clamp<Severity>(r?.severity, SEVERITIES, "Medium"), owner: canonicalOwner(r?.owner) })).filter((r: any) => r.risk)
        : [],
      blockers: Array.isArray(s.blockers)
        ? s.blockers.map((b: any) => ({ blocker: asString(b?.blocker), project_name: asString(b?.project_name, "General"), owner: canonicalOwner(b?.owner), severity: clamp<Severity>(b?.severity, SEVERITIES, "Medium") })).filter((b: any) => b.blocker)
        : [],
      project_updates: Array.isArray(s.project_updates)
        ? s.project_updates.map((p: any) => ({ project_name: asString(p?.project_name, "General"), update: asString(p?.update) })).filter((p: any) => p.update)
        : [],
      follow_up_items: Array.isArray(s.follow_up_items)
        ? s.follow_up_items.map((x: any) => asString(x)).filter(Boolean)
        : [],
    },
    actions,
  };
}

/**
 * Send raw meeting text to OpenAI and return a normalized extraction.
 * @param text  Raw notes / summary / transcript (any of EN / HI / Hinglish).
 */
export async function extractMeeting(text: string): Promise<MeetingExtraction> {
  const today = new Date().toISOString().slice(0, 10);
  const completion = await openai.chat.completions.create({
    model: MODEL,
    temperature: 0.1,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `TODAY'S DATE: ${today}\n\nMEETING CONTENT:\n"""\n${text}\n"""`,
      },
    ],
  });

  const content = completion.choices[0]?.message?.content ?? "{}";
  let parsed: any;
  try {
    parsed = JSON.parse(content);
  } catch {
    throw new Error("AI returned malformed JSON. Please try again.");
  }
  return normalize(parsed);
}
