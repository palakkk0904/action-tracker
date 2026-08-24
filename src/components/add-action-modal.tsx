"use client";

import { useState } from "react";
import { X, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Portal } from "@/components/ui/portal";
import { STATUSES, PRIORITIES, CATEGORIES, TEAM_MEMBERS, type Action } from "@/lib/types";

interface Props {
  onClose: () => void;
  onCreated: (action: Action) => void;
  /**
   * Owners already present in the tracker. Offered as type-ahead suggestions —
   * never as a closed list, so a new joiner can be assigned work without anyone
   * editing TEAM_MEMBERS first.
   */
  ownerSuggestions?: string[];
}

export function AddActionModal({ onClose, onCreated, ownerSuggestions = [] }: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [owner, setOwner] = useState("");
  const [project, setProject] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<Action["priority"]>("Medium");
  const [status, setStatus] = useState<Action["status"]>("Open");
  const [category, setCategory] = useState<Action["category"]>("General");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function create() {
    if (!title.trim()) { setError("Title is required."); return; }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description,
          owner: owner.trim() || "Unassigned",
          project_name: project,
          due_date: dueDate || null,
          priority,
          status,
          category,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create action.");
      onCreated(data as Action);
    } catch (e: any) {
      setError(e.message);
      setSaving(false);
    }
  }

  // Existing owners first (they reflect who is actually active), then the seed
  // roster, de-duplicated case-insensitively.
  const seen = new Set<string>();
  const ownerOptions = [...ownerSuggestions, ...TEAM_MEMBERS, "Unassigned"].filter((name) => {
    const key = name?.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return (
    <Portal>
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} aria-hidden />

      <div className="relative w-full max-w-md rounded-2xl border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-4">
          <h2 className="font-semibold">Add action item</h2>
          <button onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted">
            <X className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 px-5 py-4">
          <Field label="Title *">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              className="h-9"
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && create()}
            />
          </Field>

          <Field label="Description">
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional details…"
              rows={2}
              className="text-sm"
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Owner">
              <Input
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                list="owner-suggestions"
                placeholder="Type a name…"
                autoComplete="off"
                className="h-8 text-sm"
                onKeyDown={(e) => e.key === "Enter" && create()}
              />
              <datalist id="owner-suggestions">
                {ownerOptions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </Field>
            <Field label="Project">
              <Input
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="Project name"
                className="h-8 text-sm"
              />
            </Field>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Field label="Status">
              <Select
                value={status}
                onChange={(e) => setStatus(e.target.value as Action["status"])}
                options={STATUSES.map((s) => ({ value: s, label: s }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Priority">
              <Select
                value={priority}
                onChange={(e) => setPriority(e.target.value as Action["priority"])}
                options={PRIORITIES.map((p) => ({ value: p, label: p }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Category">
              <Select
                value={category}
                onChange={(e) => setCategory(e.target.value as Action["category"])}
                options={CATEGORIES.map((c) => ({ value: c, label: c }))}
                className="h-8 text-sm"
              />
            </Field>
            <Field label="Due date">
              <Input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-8 text-sm"
              />
            </Field>
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t px-5 py-3">
          <Button variant="outline" onClick={onClose} className="h-8 px-3 text-xs">Cancel</Button>
          <Button onClick={create} disabled={saving || !title.trim()} className="h-8 px-3 text-xs">
            <Plus className="size-3.5" /> {saving ? "Adding…" : "Add action"}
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
