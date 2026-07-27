import type { Action, ExtractedAction } from "./types";

// ---------------------------------------------------------------------------
// Fuzzy action matching.
//
// Goal (from spec): when a new meeting references a task that already exists,
// UPDATE the existing action rather than create a duplicate. We match on a
// blend of title similarity, owner, and project — title carries the most
// weight, owner/project act as confirmation.
//
// findMatch runs over every tracked action for every extracted candidate, so
// the hot path is kept cheap: titles are normalized once and cached, and the
// edit distance abandons a comparison the moment it can no longer beat the
// score we already have.
// ---------------------------------------------------------------------------

const STOPWORDS = ["the", "a", "an", "of", "for", "to", "and", "with", "on", "in", "will"];

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|of|for|to|and|with|on|in|will|completed|complete|integration)\b/g, (m) =>
      // keep meaningful nouns; only strip pure stopwords (not "integration")
      STOPWORDS.includes(m) ? " " : m
    )
    .replace(/\s+/g, " ")
    .trim();
}

interface Normalized {
  text: string;
  tokens: Set<string>;
}

// Titles repeat constantly across candidates × tracked actions, so normalizing
// is memoized. Bounded so a long-lived server can't grow it without limit.
const NORM_CACHE = new Map<string, Normalized>();
const NORM_CACHE_MAX = 4096;

function normalized(s: string): Normalized {
  const hit = NORM_CACHE.get(s);
  if (hit) return hit;
  const text = normalize(s);
  const entry: Normalized = { text, tokens: new Set(text.split(" ").filter(Boolean)) };
  if (NORM_CACHE.size >= NORM_CACHE_MAX) NORM_CACHE.clear();
  NORM_CACHE.set(s, entry);
  return entry;
}

/** Jaccard similarity over word tokens (0..1). */
function jaccard(a: Normalized, b: Normalized): number {
  const sa = a.tokens;
  const sb = b.tokens;
  if (sa.size === 0 || sb.size === 0) return 0;
  // Iterate the smaller set — membership tests are what cost us.
  const [small, large] = sa.size <= sb.size ? [sa, sb] : [sb, sa];
  let inter = 0;
  for (const t of small) if (large.has(t)) inter++;
  return inter / (sa.size + sb.size - inter);
}

/**
 * Normalized Levenshtein similarity (0..1), good for short titles/typos.
 * Inputs must already be normalized.
 *
 * Gives up early once the result is provably below `cut` and returns 0 in that
 * case — callers only ever care about the value when it clears `cut`, so the
 * abandoned comparisons cost a few rows instead of a full matrix.
 */
function levenshteinRatio(s: string, t: string, cut: number): number {
  const m = s.length;
  const n = t.length;
  if (!m && !n) return 1;
  if (!m || !n) return 0;

  const maxLen = m > n ? m : n;
  // ratio >= cut  <=>  distance <= (1 - cut) * maxLen
  const maxDist = (1 - cut) * maxLen;
  if (Math.abs(m - n) > maxDist) return 0; // distance is at least the length gap

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    let rowMin = i;
    const si = s.charCodeAt(i - 1);
    for (let j = 1; j <= n; j++) {
      const cost = si === t.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      const v = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;
      curr[j] = v;
      if (v < rowMin) rowMin = v;
    }
    // No cell below this row can drop under the current row's minimum.
    if (rowMin > maxDist) return 0;
    const swap = prev;
    prev = curr;
    curr = swap;
  }
  return 1 - prev[n] / maxLen;
}

function sameish(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (!x || !y || x === "unassigned" || y === "unassigned" || x === "general" || y === "general") {
    return true; // unknown values don't count against a match
  }
  return x === y || x.includes(y) || y.includes(x);
}

/**
 * The subset of an action that matching and patch-building actually read.
 * Callers can therefore fetch just these columns instead of whole rows.
 */
export type MatchableAction = Pick<
  Action,
  "id" | "title" | "description" | "owner" | "project_name" | "priority" | "comments"
>;

export interface MatchResult {
  action: MatchableAction;
  score: number;
}

const MATCH_THRESHOLD = 0.62;
const TITLE_FLOOR = 0.4;

/**
 * Find the best existing action that the candidate likely refers to.
 * Returns null when nothing clears the threshold (=> create new).
 */
export function findMatch(candidate: ExtractedAction, existing: MatchableAction[]): MatchResult | null {
  let best: MatchResult | null = null;
  const cand = normalized(candidate.title);

  for (const a of existing) {
    const other = normalized(a.title);
    const tokenSim = jaccard(cand, other);
    // Title similarity is the better of the two measures, and anything under
    // the floor is rejected — so the edit distance only has to prove whether
    // it beats max(tokenSim, floor).
    const editSim = levenshteinRatio(cand.text, other.text, tokenSim > TITLE_FLOOR ? tokenSim : TITLE_FLOOR);
    const titleSim = editSim > tokenSim ? editSim : tokenSim;
    if (titleSim < TITLE_FLOOR) continue; // cheap reject

    const ownerBonus = sameish(candidate.owner, a.owner) ? 0.18 : -0.1;
    const projectBonus = sameish(candidate.project_name, a.project_name) ? 0.12 : -0.05;

    const score = Math.min(1, titleSim * 0.8 + ownerBonus + projectBonus);
    if (!best || score > best.score) best = { action: a, score };
  }

  return best && best.score >= MATCH_THRESHOLD ? best : null;
}

/**
 * Decide the fields to write when updating a matched action.
 * Status always advances to the new meeting's reading. Other fields only
 * fill in when they add information (so we never wipe an existing value).
 */
export function buildUpdate(candidate: ExtractedAction, current: MatchableAction) {
  const patch: Partial<Action> = { status: candidate.status };

  if (candidate.due_date) patch.due_date = candidate.due_date;
  if (candidate.priority && candidate.priority !== current.priority) patch.priority = candidate.priority;
  if (candidate.description && candidate.description.length > (current.description?.length ?? 0))
    patch.description = candidate.description;
  if (current.owner === "Unassigned" && candidate.owner !== "Unassigned") patch.owner = candidate.owner;
  if (current.project_name === "General" && candidate.project_name !== "General")
    patch.project_name = candidate.project_name;

  // Append a dated trail to comments so history is preserved.
  const stamp = new Date().toISOString().slice(0, 10);
  const note = `[${stamp}] status → ${candidate.status}${candidate.comments ? `: ${candidate.comments}` : ""}`;
  patch.comments = current.comments ? `${current.comments}\n${note}` : note;

  return patch;
}
