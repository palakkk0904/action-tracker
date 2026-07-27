// ---------------------------------------------------------------------------
// Merging a second transcript into a meeting that already exists.
//
// The same meeting often gets uploaded more than once — someone pastes the
// Teams notes, then later drops in the .vtt recording. Those are one meeting,
// not two, so /api/process-meeting keys on (meeting_date, meeting_type) and
// folds the new extraction into the existing row instead of inserting a
// second one. Everything unioned here is de-duplicated on a loose text key,
// so re-processing the *same* transcript is a no-op rather than a doubling.
// ---------------------------------------------------------------------------

import type { MeetingSummary } from "./types";

/**
 * Loose comparison key for free text: case, punctuation, and whitespace are
 * ignored so "Ship v2 next sprint." and "ship v2 next sprint" are one item.
 */
export function textKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Append items from `incoming` that `existing` doesn't already contain. */
export function unionBy<T>(existing: T[], incoming: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  for (const item of existing) seen.add(key(item));

  const out = existing.slice();
  for (const item of incoming) {
    const k = key(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

const uniqueStrings = (a: string[], b: string[]) => unionBy(a ?? [], b ?? [], textKey);

/** Combine two executive summaries, skipping one that adds nothing. */
function mergeExecutiveSummary(existing: string, incoming: string): string {
  const a = (existing ?? "").trim();
  const b = (incoming ?? "").trim();
  if (!b) return a;
  if (!a) return b;
  const ka = textKey(a);
  const kb = textKey(b);
  if (!kb || ka.includes(kb)) return a;
  return `${a}\n\n${b}`;
}

/**
 * Union two extractions of the same meeting. Existing content always wins on
 * ordering and is never dropped; only genuinely new items are appended.
 */
export function mergeSummaries(existing: MeetingSummary, incoming: MeetingSummary): MeetingSummary {
  const a = existing ?? ({} as MeetingSummary);
  const b = incoming ?? ({} as MeetingSummary);
  return {
    executive_summary: mergeExecutiveSummary(a.executive_summary, b.executive_summary),
    key_discussion_points: uniqueStrings(a.key_discussion_points, b.key_discussion_points),
    follow_up_items: uniqueStrings(a.follow_up_items, b.follow_up_items),
    decisions: unionBy(a.decisions ?? [], b.decisions ?? [], (d) => textKey(d.decision)),
    risks: unionBy(a.risks ?? [], b.risks ?? [], (r) => textKey(r.risk)),
    blockers: unionBy(a.blockers ?? [], b.blockers ?? [], (x) => textKey(x.blocker)),
    project_updates: unionBy(
      a.project_updates ?? [],
      b.project_updates ?? [],
      (p) => `${textKey(p.project_name)}|${textKey(p.update)}`
    ),
  };
}

/** Roster names present in either upload, in first-seen order. */
export function mergeAttendees(existing: string[], incoming: string[]): string[] {
  return unionBy(existing ?? [], incoming ?? [], (name) => textKey(name));
}

/**
 * Keep both raw transcripts under one meeting. Re-uploading text that is
 * already on file leaves the record untouched.
 */
export function mergeSourceText(existing: string, incoming: string): string {
  const a = (existing ?? "").trim();
  const b = (incoming ?? "").trim();
  if (!b) return a;
  if (!a) return b;
  if (textKey(a).includes(textKey(b))) return a;
  return `${a}\n\n--- additional transcript ---\n\n${b}`;
}
