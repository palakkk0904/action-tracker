"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  id: string;
  title: string;
  /** Where to go once it's gone. Omit to stay put and just refresh the list. */
  redirectTo?: string;
  /** "icon" for a bare trash button in a list row, "button" for a labelled one. */
  variant?: "icon" | "button";
  className?: string;
}

export function DeleteMeetingButton({ id, title, redirectTo, variant = "icon", className }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove(e: React.MouseEvent) {
    // List rows are covered by a link overlay — don't navigate on the way out.
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;

    // Spell out what survives: the API keeps action items and only unlinks them.
    const confirmed = confirm(
      `Delete "${title}"?\n\n` +
        `• Its summary, decisions, risks and blockers are deleted.\n` +
        `• Action items from it stay in the tracker, but lose their link to this meeting.\n\n` +
        `This cannot be undone.`
    );
    if (!confirmed) return;

    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/meetings/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Delete failed (${res.status})`);
      }
      if (redirectTo) router.push(redirectTo);
      router.refresh();
      // Deliberately stays busy on success — the row/page is on its way out.
    } catch (err) {
      setError((err as Error)?.message || "Could not delete — please try again.");
      setBusy(false);
    }
  }

  const Icon = busy ? Loader2 : Trash2;

  return (
    <span className={cn("pointer-events-auto relative z-10 inline-flex flex-col items-end gap-0.5", className)}>
      <button
        type="button"
        onClick={remove}
        disabled={busy}
        aria-label={`Delete meeting ${title}`}
        title="Delete meeting"
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md text-muted-foreground transition-colors",
          "hover:bg-red-50 hover:text-red-600 disabled:opacity-50",
          variant === "icon" ? "p-1.5" : "border px-3 py-1.5 text-xs font-medium"
        )}
      >
        <Icon className={cn("size-4", busy && "animate-spin")} />
        {variant === "button" && (busy ? "Deleting…" : "Delete meeting")}
      </button>
      {error && <span className="max-w-[14rem] text-right text-[11px] leading-tight text-red-600">{error}</span>}
    </span>
  );
}
