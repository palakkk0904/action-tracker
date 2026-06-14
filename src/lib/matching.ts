import type { Action, ExtractedAction } from "./types";

// ---------------------------------------------------------------------------
// Fuzzy action matching.
//
// Goal (from spec): when a new meeting references a task that already exists,
// UPDATE the existing action rather than create a duplicate. We match on a
// blend of title similarity, owner, and project — title carries the most
// weight, owner/project act as confirmation.
// ---------------------------------------------------------------------------

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|of|for|to|and|with|on|in|will|completed|complete|integration)\b/g, (m) =>
      // keep meaningful nouns; only strip pure stopwords (not "integration")
      ["the", "a", "an", "of", "for", "to", "and", "with", "on", "in", "will"].includes(m) ? " " : m
    )
    .replace(/\s+/g, " ")
    .trim();
}

function tokenSet(s: string): Set<string> {
  return new Set(normalize(s).split(" ").filter(Boolean));
}

/** Jaccard similarity over word tokens (0..1). */
function jaccard(a: string, b: string): number {
  const sa = tokenSet(a);
  const sb = tokenSet(b);
  if (sa.size === 0 || sb.size === 0) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter++;
  const union = sa.size + sb.size - inter;
  return inter / union;
}

/** Normalized Levenshtein similarity (0..1), good for short titles/typos. */
function levenshteinRatio(a: string, b: string): number {
  const s = normalize(a);
  const t = normalize(b);
  if (!s.length && !t.length) return 1;
  const m = s.length;
  const n = t.length;
  if (!m || !n) return 0;
  const dp = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return 1 - dp[m][n] / Math.max(m, n);
}

function sameish(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (!x || !y || x === "unassigned" || y === "unassigned" || x === "general" || y === "general") {
    return true; // unknown values don't count against a match
  }
  return x === y || x.includes(y) || y.includes(x);
}

export interface MatchResult {
  action: Action;
  score: number;
}

const MATCH_THRESHOLD = 0.62;

/**
 * Find the best existing action that the candidate likely refers to.
 * Returns null when nothing clears the threshold (=> create new).
 */
export function findMatch(candidate: ExtractedAction, existing: Action[]): MatchResult | null {
  let best: MatchResult | null = null;

  for (const a of existing) {
    const titleSim = Math.max(jaccard(candidate.title, a.title), levenshteinRatio(candidate.title, a.title));
    if (titleSim < 0.4) continue; // cheap reject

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
export function buildUpdate(candidate: ExtractedAction, current: Action) {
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
