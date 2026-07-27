"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { X, ExternalLink, Save, Trash2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Portal } from "@/components/ui/portal";
import { StatusBadge, PriorityBadge, CategoryBadge, OverdueBadge } from "@/components/ui/badge";
import { STATUSES, PRIORITIES, CATEGORIES, type Action } from "@/lib/types";
import { formatDate, isOverdue } from "@/lib/utils";

interface ActionLog {
  id: string;
  action_id: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  changed_at: string;
}

interface Props {
  action: Action;
  onClose: () => void;
  onSaved: (updated: Action) => void;
  onDeleted: (id: string) => void;
}

const EDITABLE: (keyof Action)[] = [
  "title", "description", "owner", "project_name",
  "due_date", "priority", "status", "category", "comments",
];

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 7) return `${d}d ago`;
  return formatDate(iso);
}

export function ActionDetail({ action, onClose, onSaved, onDeleted }: Props) {
  const [form, setForm] = useState<Action>(action);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [logs, setLogs] = useState<ActionLog[]>([]);

  useEffect(() => {
    fetch(`/api/actions/${action.id}/logs`)
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setLogs(data); })
      .catch(() => {});
  }, [action.id]);

  function set<K extends keyof Action>(key: K, value: Action[K]) {
    setForm((f) => ({ ...f, [key]: value }));
    setSavedAt(null);
  }

  function addComment() {
    const text = draft.trim();
    if (!text) return;
    const stamp = new Date().toISOString().slice(0, 10);
    const line = `[${stamp}] ${text}`;
    set("comments", (form.comments ? `${form.comments}\n${line}` : line) as Action["comments"]);
    setDraft("");
  }

  const patch: Partial<Action> = {};
  for (const k of EDITABLE) {
    const next = k === "due_date" ? (form.due_date || null) : form[k];
    if (next !== action[k]) (patch as Record<string, unknown>)[k] = next;
  }
  const dirty = Object.keys(patch).length > 0;

  async function save() {
    if (!dirty) return;
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/actions/${action.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const updated = (await res.json()) as Action;
        onSaved(updated);
        setForm(updated);
        setSavedAt(Date.now());
        // Refresh activity log
        fetch(`/api/actions/${action.id}/logs`)
          .then((r) => r.json())
          .then((data) => { if (Array.isArray(data)) setLogs(data); })
          .catch(() => {});
      } else {
        const body = await res.json().catch(() => ({}));
        setSaveError(body?.error || `Save failed (${res.status})`);
      }
    } catch {
      setSaveError("Network error — try again.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${action.title}"?\n\nThis cannot be undone.`)) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/actions/${action.id}`, { method: "DELETE" });
      if (res.ok) {
        onDeleted(action.id);
      } else {
        const body = await res.json().catch(() => ({}));
        setDeleteError(body?.error || `Delete failed (${res.status}) — try again.`);
      }
    } catch {
      setDeleteError("Network error — could not delete.");
    } finally {
      setDeleting(false);
    }
  }

  const overdue = isOverdue(form.due_date, form.status);
  const comments = (form.comments || "").split("\n").map((l) => l.trim()).filter(Boolean);

  return (
    <Portal>
    <div className="fixed inset-0 z-50 flex items-center justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden />

      {/* Height follows the content and stops at the viewport, so a short
          action doesn't strand "Save changes" below a screen of blank panel. */}
      <div className="relative flex max-h-full w-full max-w-md flex-col overflow-hidden rounded-l-2xl border bg-card shadow-2xl">

        {/* ── Header ── */}
        <div className="flex items-start gap-3 border-b px-5 py-3.5">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Action item</p>
            <h2 className="mt-0.5 line-clamp-2 text-base font-semibold leading-snug">{action.title}</h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <StatusBadge status={form.status} />
              <PriorityBadge priority={form.priority} />
              <CategoryBadge category={form.category} />
              {overdue && <OverdueBadge />}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              onClick={remove}
              disabled={deleting}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              aria-label="Delete action"
              title="Delete"
            >
              <Trash2 className="size-4" />
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1.5 text-muted-foreground hover:bg-muted"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Delete error banner */}
        {deleteError && (
          <div className="flex items-center justify-between bg-red-50 px-5 py-2 text-xs text-red-700 border-b border-red-200">
            <span>{deleteError}</span>
            <button onClick={() => setDeleteError(null)} className="ml-2 text-red-400 hover:text-red-600">✕</button>
          </div>
        )}

        {/* ── Body ── */}
        {/* min-h-0 lets this shrink below its content once the panel hits the
            viewport cap — without it the body would refuse to scroll. */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 pt-4 pb-3">

          <Field label="Title">
            <Input value={form.title} onChange={(e) => set("title", e.target.value)} className="h-8 text-sm" />
          </Field>

          <Field label="Description">
            <Textarea
              value={form.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
              rows={2}
              className="text-sm"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Owner">
              <Input value={form.owner} onChange={(e) => set("owner", e.target.value)} className="h-8 text-sm" />
            </Field>
            <Field label="Project">
              <Input value={form.project_name} onChange={(e) => set("project_name", e.target.value)} className="h-8 text-sm" />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Status">
              <Select
                value={form.status}
                onChange={(e) => set("status", e.target.value as Action["status"])}
                options={STATUSES.map((s) => ({ value: s, label: s }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Priority">
              <Select
                value={form.priority}
                onChange={(e) => set("priority", e.target.value as Action["priority"])}
                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Category">
              <Select
                value={form.category}
                onChange={(e) => set("category", e.target.value as Action["category"])}
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Due date">
              <Input
                type="date"
                value={form.due_date ?? ""}
                onChange={(e) => set("due_date", e.target.value || null)}
                className="h-8 text-sm"
              />
            </Field>
          </div>

          {/* Comments */}
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">Comments</p>
            {comments.length > 0 && (
              <ul className="mb-2 space-y-1 rounded-lg border bg-muted/30 p-2.5">
                {comments.map((line, i) => (
                  <li key={i} className="text-xs leading-snug text-foreground/90">{line}</li>
                ))}
              </ul>
            )}
            <div className="flex items-start gap-2">
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Add a comment…"
                rows={2}
                className="flex-1 text-sm"
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault();
                    addComment();
                  }
                }}
              />
              <Button variant="outline" onClick={addComment} disabled={!draft.trim()} className="h-8 px-3 text-xs">
                Add
              </Button>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">Comments are saved with "Save changes".</p>
          </div>

          {/* Activity log */}
          {logs.length > 0 && (
            <div className="border-t pt-3">
              <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
                <Clock className="size-3" /> History
              </p>
              <ul className="space-y-2">
                {logs.map((log) => (
                  <li key={log.id} className="flex items-start justify-between gap-3 text-xs">
                    <span className="text-foreground/80">
                      <span className="font-medium">{log.field}</span>
                      {log.old_value && log.new_value && (
                        <span className="text-muted-foreground">
                          {" "}· {log.old_value} → {log.new_value}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-muted-foreground">{timeAgo(log.changed_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Meta */}
          <div className="flex gap-6 border-t pt-2 text-xs text-muted-foreground">
            <span>Created <span className="font-medium text-foreground">{formatDate(action.created_at)}</span></span>
            <span>Updated <span className="font-medium text-foreground">{formatDate(form.updated_at)}</span></span>
          </div>

        </div>

        {/* ── Footer ── */}
        <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
          <div className="mr-auto flex flex-col gap-0.5">
            {action.meeting_id && (
              <Link
                href={`/meetings/${action.meeting_id}`}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <ExternalLink className="size-3" /> View source meeting
              </Link>
            )}
            <span className={`text-xs ${saveError ? "text-red-600" : "text-emerald-600"} ${!saveError && !savedAt ? "invisible" : ""}`}>
              {saveError ?? "Changes saved successfully"}
            </span>
          </div>
          <Button variant="outline" onClick={onClose} className="h-8 px-3 text-xs">
            Close
          </Button>
          <Button onClick={save} disabled={!dirty || saving} className="h-8 px-3 text-xs">
            <Save className="size-3.5" /> {saving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
    </div>
    </Portal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
