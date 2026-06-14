"use client";

import { useState } from "react";
import { Table, THead, TBody, TR, TH, TD } from "@/components/ui/table";
import { SeverityBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { formatDate } from "@/lib/utils";
import type { Blocker } from "@/lib/types";

export function BlockersTable({ blockers }: { blockers: Blocker[] }) {
  const [rows, setRows] = useState(blockers);

  async function toggle(b: Blocker) {
    const status = b.status === "Open" ? "Resolved" : "Open";
    setRows((r) => r.map((x) => (x.id === b.id ? { ...x, status } : x)));
    await fetch("/api/blockers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: b.id, status }),
    });
  }

  if (!rows.length) return <EmptyState title="No blockers" hint="Blockers raised in meetings will appear here." />;

  return (
    <div className="rounded-xl border bg-card">
      <Table>
        <THead>
          <TR className="hover:bg-transparent">
            <TH>Blocker</TH><TH>Project</TH><TH>Owner</TH><TH>Severity</TH><TH>Raised</TH><TH>Status</TH><TH></TH>
          </TR>
        </THead>
        <TBody>
          {rows.map((b) => (
            <TR key={b.id} className={b.status === "Open" ? "bg-amber-50/40" : ""}>
              <TD className="max-w-[300px] font-medium">{b.blocker}</TD>
              <TD className="text-sm">{b.project_name}</TD>
              <TD className="font-mono text-xs">{b.owner}</TD>
              <TD><SeverityBadge severity={b.severity} /></TD>
              <TD className="nums whitespace-nowrap text-xs text-muted-foreground">{formatDate(b.created_at)}</TD>
              <TD><StatusBadge status={b.status} /></TD>
              <TD>
                <Button size="sm" variant="outline" onClick={() => toggle(b)}>
                  {b.status === "Open" ? "Resolve" : "Reopen"}
                </Button>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
    </div>
  );
}
