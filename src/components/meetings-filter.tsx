"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { MEETING_TYPES } from "@/lib/types";
import { Search } from "lucide-react";

export function MeetingsFilter() {
  const router = useRouter();
  const params = useSearchParams();

  function set(key: string, value: string) {
    const p = new URLSearchParams(params.toString());
    if (value && value !== "all") p.set(key, value);
    else p.delete(key);
    router.push(`/meetings?${p.toString()}`);
  }

  return (
    <div className="mb-5 grid gap-3 rounded-xl border bg-card p-3 sm:grid-cols-2 lg:grid-cols-4">
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          defaultValue={params.get("search") ?? ""}
          onChange={(e) => set("search", e.target.value)}
          placeholder="Search title…"
          className="pl-9"
        />
      </div>
      <Select
        defaultValue={params.get("type") ?? "all"}
        onChange={(e) => set("type", e.target.value)}
        options={[{ value: "all", label: "All types" }, ...MEETING_TYPES.map((t) => ({ value: t, label: t }))]}
      />
      <Input type="date" defaultValue={params.get("from") ?? ""} onChange={(e) => set("from", e.target.value)} title="From date" />
      <Input type="date" defaultValue={params.get("to") ?? ""} onChange={(e) => set("to", e.target.value)} title="To date" />
    </div>
  );
}
