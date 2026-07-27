// Shared domain types + the canonical value lists used across UI and API.

// Every meetings column except `source_text`. Raw transcripts run to tens or
// hundreds of KB each — and grow further when a second transcript is merged in
// — so any view that doesn't display them should ask for this instead of "*".
export const MEETING_COLUMNS_NO_TRANSCRIPT =
  "id,title,meeting_type,meeting_date,summary,attendees,created_at";

export const MEETING_TYPES = [
  "All Hands",
  "Delivery Update",
] as const;

// Canonical team roster. AI-extracted owners are snapped to these exact
// spellings so the same person never shows up under several variants.
export const TEAM_MEMBERS = [
  "Palak",
  "Mirza",
  "Moumita",
  "Manish",
  "Ayesha",
  "Kaushik",
  "Shamita",
] as const;

export const PRIORITIES = ["High", "Medium", "Low"] as const;

export const STATUSES = [
  "Open",
  "In Progress",
  "Blocked",
  "Completed",
  "Cancelled",
] as const;

export const CATEGORIES = [
  "Delivery",
  "Project",
  "Business",
  "Marketing",
  "Admin",
  "Operations",
  "General",
] as const;

export const SEVERITIES = ["High", "Medium", "Low"] as const;

export type MeetingType = (typeof MEETING_TYPES)[number];
export type Priority = (typeof PRIORITIES)[number];
export type Status = (typeof STATUSES)[number];
export type Category = (typeof CATEGORIES)[number];
export type Severity = (typeof SEVERITIES)[number];

export interface MeetingSummary {
  executive_summary: string;
  key_discussion_points: string[];
  decisions: { decision: string; owner: string }[];
  risks: { risk: string; severity: Severity; owner: string }[];
  blockers: { blocker: string; project_name: string; owner: string; severity: Severity }[];
  project_updates: { project_name: string; update: string }[];
  follow_up_items: string[];
}

export interface ExtractedAction {
  title: string;
  description: string;
  owner: string;
  due_date: string | null; // ISO yyyy-mm-dd
  priority: Priority;
  status: Status;
  category: Category;
  project_name: string;
  comments: string;
}

export interface Meeting {
  id: string;
  title: string;
  meeting_type: MeetingType;
  meeting_date: string;
  source_text: string;
  summary: MeetingSummary;
  attendees: string[];
  created_at: string;
}

export interface Action extends ExtractedAction {
  id: string;
  meeting_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Decision {
  id: string;
  meeting_id: string;
  decision: string;
  owner: string;
  created_at: string;
}

export interface Risk {
  id: string;
  meeting_id: string;
  risk: string;
  severity: Severity;
  owner: string;
  created_at: string;
}

export interface Blocker {
  id: string;
  meeting_id: string;
  blocker: string;
  project_name: string;
  owner: string;
  severity: Severity;
  status: "Open" | "Resolved";
  created_at: string;
}

export interface DashboardStats {
  totalMeetings: number;
  totalActions: number;
  openActions: number;
  inProgressActions: number;
  completedActions: number;
  overdueActions: number;
  activeBlockers: number;
}

// The full structured payload the AI returns for a single meeting.
export interface MeetingExtraction {
  title: string;
  meeting_type: MeetingType;
  meeting_date: string | null;
  attendees: string[];
  summary: MeetingSummary;
  actions: ExtractedAction[];
}
