"use client";

import { useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ActionsTable } from "@/components/actions-table";
import { BlockersTable } from "@/components/blockers-table";
import { Badge } from "@/components/ui/badge";
import { EmptyState, LoadingState, ErrorState } from "@/components/ui/states";
import { formatDate } from "@/lib/utils";
import { Search, Sparkles } from "lucide-react";

const SUGGESTIONS = [
  "Show overdue actions",
  "All actions assigned to Rahul",
  "Show delivery actions",
  "Blockers discussed this month",
  "Completed actions in May",
  "Project updates from last week",
];

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [data, setData] = useState<any>(null);

  async function run(q: string) {
    if (!q.trim()) return;
    setQuery(q);
    setLoading(true);
    setError("");
    setData(null);
    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Search failed");
      setData(json);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="animate-fade-up">
      <PageHeader title="Search" subtitle="Ask in plain English, हिंदी, or Hinglish — the AI turns it into a filter." />

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && run(query)}
          placeholder="e.g. show overdue delivery actions for Priya"
          className="h-14 pl-12 pr-28 text-base"
        />
        <Button variant="accent" onClick={() => run(query)} className="absolute right-2 top-1/2 -translate-y-1/2" disabled={loading}>
          <Sparkles /> Search
        </Button>
      </div>

      <div className="mb-7 flex flex-wrap gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button key={s} onClick={() => run(s)} className="rounded-full bg-card px-3 py-1.5 text-xs font-medium ring-1 ring-border transition-colors hover:bg-muted">
            {s}
          </button>
        ))}
      </div>

      {loading && <LoadingState label="Interpreting your query…" />}
      {error && <ErrorState message={error} />}

      {data && !loading && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span>Showing</span>
            <Badge className="bg-accent/10 text-accent ring-accent/20">{data.entity}</Badge>
            <span className="nums">· {data.results.length} result{data.results.length === 1 ? "" : "s"}</span>
            {Object.entries(data.filters || {})
              .filter(([k]) => k !== "entity")
              .map(([k, v]) => (
                <Badge key={k} className="bg-muted text-muted-foreground ring-border">{k}: {String(v)}</Badge>
              ))}
          </div>

          {data.results.length === 0 ? (
            <EmptyState title="No matches" hint="Try rephrasing or broadening your query." />
          ) : data.entity === "actions" ? (
            <ActionsTable actions={data.results} />
          ) : data.entity === "blockers" ? (
            <BlockersTable blockers={data.results} />
          ) : (
            <div className="space-y-2">
              {data.results.map((m: any) => (
                <Link key={m.id} href={`/meetings/${m.id}`}>
                  <Card className="p-4 transition-colors hover:bg-muted/40">
                    <p className="font-medium">{m.title}</p>
                    <p className="text-xs text-muted-foreground">{m.meeting_type} · {formatDate(m.meeting_date)}</p>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
