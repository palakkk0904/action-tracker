"use client";

import { useEffect, useState } from "react";
import { Download, Pencil, Plus, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";
import { exportActionsToExcel } from "@/lib/export";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { PriorityBadge, CategoryBadge, OverdueBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/states";
import { ActionDetail } from "@/components/action-detail";
import { AddActionModal } from "@/components/add-action-modal";
import { STATUSES, type Action } from "@/lib/types";
import { formatDate, isOverdue, cn } from "@/lib/utils";

type SortKey = "title" | "owner" | "project_name" | "category" | "due_date" | "priority" | "status" | "updated_at";
type SortDir = "asc" | "desc";

const PRIORITY_RANK: Record<string, number> = { High: 0, Medium: 1, Low: 2 };
const STATUS_RANK: Record<string, number>   = { Open: 0, "In Progress": 1, Blocked: 2, Completed: 3, Cancelled: 4 };

function sortRows(rows: Action[], key: SortKey, dir: SortDir): Action[] {
  return [...rows].sort((a, b) => {
    let cmp = 0;
    if (key === "priority") {
      cmp = (PRIORITY_RANK[a.priority] ?? 9) - (PRIORITY_RANK[b.priority] ?? 9);
    } else if (key === "status") {
      cmp = (STATUS_RANK[a.status] ?? 9) - (STATUS_RANK[b.status] ?? 9);
    } else {
      const av = (a[key] ?? "") as string;
      const bv = (b[key] ?? "") as string;
      cmp = av.localeCompare(bv);
    }
    return dir === "asc" ? cmp : -cmp;
  });
}

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ArrowUpDown className="ml-1 inline size-3 opacity-30" />;
  return sortDir === "asc"
    ? <ArrowUp className="ml-1 inline size-3 text-primary" />
    : <ArrowDown className="ml-1 inline size-3 text-primary" />;
}

export function ActionsTable({ actions, owners = [] }: { actions: Action[]; owners?: string[] }) {
  const [rows, setRows] = useState(actions);
  const [openId, setOpenId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>("updated_at");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  useEffect(() => { setRows(actions); }, [actions]);

  // Type-ahead suggestions for the Add-action owner field. Falls back to the
  // owners visible in this table when the page did not supply the full list.
  const ownerSuggestions = owners.length
    ? owners
    : [...new Set(rows.map((a) => a.owner).filter(Boolean))].sort();

  function handleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  async function updateStatus(id: string, status: string) {
    const prev = rows.find((a) => a.id === id)?.status;
    setRows((r) => r.map((a) => (a.id === id ? { ...a, status: status as Action["status"] } : a)));
    setSaveError(null);
    try {
      const res = await fetch(`/api/actions/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.error || `Server error ${res.status}`);
      }
      const updated = (await res.json()) as Action;
      setRows((r) => r.map((a) => (a.id === id ? updated : a)));
    } catch (e: any) {
      if (prev) setRows((r) => r.map((a) => (a.id === id ? { ...a, status: prev } : a)));
      setSaveError(e?.message || "Failed to save — please try again.");
    }
  }

  function applyUpdate(updated: Action) {
    setRows((r) => r.map((a) => (a.id === updated.id ? updated : a)));
  }

  function applyDelete(id: string) {
    setRows((r) => r.filter((a) => a.id !== id));
    setOpenId(null);
  }

  const sorted = sortRows(rows, sortKey, sortDir);
  const selected = rows.find((a) => a.id === openId) ?? null;
  const filename = `action-tracker-${new Date().toISOString().slice(0, 10)}.xlsx`;

  function Col({ col, label, className }: { col: SortKey; label: string; className?: string }) {
    return (
      <TH className={cn("cursor-pointer select-none hover:text-foreground", className)} onClick={() => handleSort(col)}>
        {label}<SortIcon col={col} sortKey={sortKey} sortDir={sortDir} />
      </TH>
    );
  }

  if (!rows.length) return (
    <>
      <EmptyState title="No actions found" hint="Try adjusting your filters or add a meeting." />
      <div className="mt-3 flex justify-center">
        <button
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center gap-1.5 rounded-md border bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
        >
          <Plus className="size-3.5" /> Add action
        </button>
      </div>
      {showAdd && (
        <AddActionModal
          ownerSuggestions={ownerSuggestions}
          onClose={() => setShowAdd(false)}
          onCreated={(a) => { setRows([a]); setShowAdd(false); }}
        />
      )}
    </>
  );

  return (
    <div>
      {saveError && (
        <div className="mb-3 flex items-center justify-between rounded-md border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
          <span>{saveError}</span>
          <button onClick={() => setSaveError(null)} className="ml-4 text-red-400 hover:text-red-600">✕</button>
        </div>
      )}
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs text-muted-foreground">{rows.length} action{rows.length === 1 ? "" : "s"} shown</p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 rounded-md border bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground shadow-sm hover:bg-primary/90"
          >
            <Plus className="size-3.5" /> Add action
          </button>
          <button
            onClick={() =>
              exportActionsToExcel(sorted, filename).catch((e) =>
                setSaveError(e?.message || "Export failed — please try again.")
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border bg-white px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm hover:bg-muted hover:text-foreground"
          >
            <Download className="size-3.5" /> Export
          </button>
        </div>
      </div>

      <div className="rounded-xl border bg-card">
        <Table>
          <THead>
            <TR className="hover:bg-transparent">
              <Col col="title"      label="Action"   className="min-w-[200px]" />
              <Col col="owner"      label="Owner" />
              <Col col="project_name" label="Project" />
              <Col col="category"   label="Category" />
              <Col col="due_date"   label="Due" />
              <Col col="priority"   label="Priority" />
              <TH className="min-w-[140px]">Status</TH>
              <Col col="updated_at" label="Updated" />
              <TH className="text-right">Edit</TH>
            </TR>
          </THead>
          <TBody>
            {sorted.map((a) => {
              const overdue = isOverdue(a.due_date, a.status);
              return (
                <TR key={a.id} className={cn(overdue && "bg-red-50/40")}>
                  <TD className="max-w-[260px]">
                    <button
                      onClick={() => setOpenId(a.id)}
                      className="text-left font-medium leading-tight hover:text-primary hover:underline"
                    >
                      {a.title}
                    </button>
                    {a.description && <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{a.description}</p>}
                  </TD>
                  <TD className="whitespace-nowrap font-mono text-xs">{a.owner}</TD>
                  <TD className="whitespace-nowrap text-sm">{a.project_name}</TD>
                  <TD><CategoryBadge category={a.category} /></TD>
                  <TD className="nums whitespace-nowrap text-sm">
                    <span className="flex items-center gap-2">
                      {a.due_date ? formatDate(a.due_date) : <span className="text-muted-foreground">No date</span>}
                      {overdue && <OverdueBadge />}
                    </span>
                  </TD>
                  <TD><PriorityBadge priority={a.priority} /></TD>
                  <TD>
                    <Select
                      value={a.status}
                      onChange={(e) => updateStatus(a.id, e.target.value)}
                      className="h-8 text-xs"
                      options={STATUSES.map((s) => ({ value: s, label: s }))}
                    />
                  </TD>
                  <TD className="nums whitespace-nowrap text-xs text-muted-foreground">{formatDate(a.updated_at)}</TD>
                  <TD className="text-right">
                    <button
                      onClick={() => setOpenId(a.id)}
                      className="inline-flex items-center justify-center rounded-md border p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Edit action"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>

        {selected && (
          <ActionDetail
            key={selected.id}
            action={selected}
            onClose={() => setOpenId(null)}
            onSaved={applyUpdate}
            onDeleted={applyDelete}
          />
        )}
      </div>

      {showAdd && (
        <AddActionModal
          ownerSuggestions={ownerSuggestions}
          onClose={() => setShowAdd(false)}
          onCreated={(a) => { setRows((r) => [a, ...r]); setShowAdd(false); }}
        />
      )}
    </div>
  );
}
